/**
 * Shared cache layer behind `useFirestoreWithMeta` / `useFirestoreWithMetaCondition`.
 *
 * How it works:
 * 1. `startMetaSync()` (called once from App after login) opens ONE realtime
 *    listener on the whole `Meta` collection (~10 tiny docs). Every time any
 *    `Meta/{collection}.lastUpdated` changes, subscribed hooks revalidate.
 *    -> No more 1 `getDoc(Meta/x)` per hook mount, and other users' changes
 *       (approve, comment, new plan...) show up live without reloading.
 * 2. Query results are kept in an in-memory Map (instant on re-mount) and in
 *    IndexedDB via localforage (instant after a full page reload).
 * 3. Identical in-flight fetches (same cache key) are de-duplicated.
 *
 * 4. Incremental ("delta") mode for big, often-edited collections (the target
 *    bank: `targets`, `skills`): after the first full read only docs with
 *    `updateAt >= syncedAt` are fetched and merged by id. Deletions must be soft
 *    (`archived: true`). An admin script can force one full reload for everybody
 *    by writing `Meta/{name}.resetAt`.
 *
 * In local mode (`REACT_APP_LOCAL_MODE=true`) there is no realtime channel, so
 * versions are read with a de-duplicated `getDoc(Meta/x)` instead.
 */
import { collection, doc, getDoc, onSnapshot } from "../firebase/firestore";
import { db } from "../firebase.config";
import localforage from "../localforage";

export type CacheEntry<T = any> = {
  data: T[];
  lastUpdated: number | null;
  /** Delta mode: highest `updateAt` (server millis) contained in `data`. */
  syncedAt?: number | null;
  /** Delta mode: `Meta.resetAt` seen at the last full read. */
  resetAt?: number | null;
};

type Listener = () => void;

export const toMillis = (v: any): number | null => {
  if (!v) return null;
  if (typeof v.toMillis === "function") return v.toMillis();
  if (typeof v.seconds === "number") {
    return v.seconds * 1000 + Math.floor((v.nanoseconds || 0) / 1e6);
  }
  if (typeof v === "number") return v;
  return null;
};

// ---------------------------------------------------------------------------
// Meta versions (live)
// ---------------------------------------------------------------------------
const versions = new Map<string, number | null>();
const resets = new Map<string, number | null>();
const listeners = new Map<string, Set<Listener>>();
let liveReady = false;
let unsubscribeLive: (() => void) | null = null;

function emit(name: string) {
  listeners.get(name)?.forEach((fn) => {
    try {
      fn();
    } catch (err) {
      console.error("[metaCache] listener error", err);
    }
  });
}

export function startMetaSync() {
  if (unsubscribeLive) return;
  const unsub = onSnapshot(
    collection(db, "Meta"),
    (snap: any) => {
      snap.docs.forEach((d: any) => {
        // Skip local optimistic writes: serverTimestamp() is still null there,
        // the confirmed snapshot will follow right after.
        if (d.metadata?.hasPendingWrites) return;
        const next = toMillis(d.data()?.lastUpdated);
        resets.set(d.id, toMillis(d.data()?.resetAt));
        const known = versions.has(d.id);
        const prev = versions.get(d.id);
        versions.set(d.id, next);
        if (known && prev !== next) emit(d.id);
        if (!known && liveReady) emit(d.id);
      });
      liveReady = true;
    },
    (err: any) => {
      console.warn("[metaCache] live Meta listener failed, falling back to getDoc", err);
      liveReady = false;
      unsubscribeLive?.();
      unsubscribeLive = null;
    },
  );
  unsubscribeLive = unsub;
}

export function stopMetaSync() {
  unsubscribeLive?.();
  unsubscribeLive = null;
  liveReady = false;
  versions.clear();
  resets.clear();
}

export function subscribeMeta(name: string, fn: Listener): () => void {
  if (!listeners.has(name)) listeners.set(name, new Set());
  listeners.get(name)!.add(fn);
  return () => {
    listeners.get(name)?.delete(fn);
  };
}

/** Called after a write made by this client (e.g. `addDocData`) so hooks refresh immediately. */
export function notifyMetaChanged(name: string) {
  if (!liveReady) {
    // No realtime channel: drop the remembered version so the next read refetches.
    versions.delete(name);
    metaReads.delete(name);
  }
  emit(name);
}

const metaReads = new Map<string, { at: number; promise: Promise<number | null> }>();
const META_READ_TTL = 1500;

export async function getMetaVersion(name: string): Promise<number | null> {
  // The live listener sees the whole Meta collection: a missing doc means "no version".
  if (liveReady) return versions.get(name) ?? null;

  const cached = metaReads.get(name);
  if (cached && Date.now() - cached.at < META_READ_TTL) return cached.promise;

  const promise = getDoc(doc(db, "Meta", name))
    .then((snap: any) => {
      const v = snap.exists() ? toMillis(snap.data()?.lastUpdated) : null;
      if (!liveReady) {
        versions.set(name, v);
        resets.set(name, snap.exists() ? toMillis(snap.data()?.resetAt) : null);
      }
      return v;
    })
    .catch((err: any) => {
      metaReads.delete(name);
      throw err;
    });
  metaReads.set(name, { at: Date.now(), promise });
  return promise;
}

// ---------------------------------------------------------------------------
// Data cache (memory + IndexedDB) and in-flight de-duplication
// ---------------------------------------------------------------------------
const memory = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<CacheEntry>>();

export const peekMemory = <T,>(key: string): CacheEntry<T> | undefined =>
  memory.get(key) as CacheEntry<T> | undefined;

export async function readPersisted<T>(key: string): Promise<CacheEntry<T> | undefined> {
  const mem = memory.get(key);
  if (mem) return mem as CacheEntry<T>;
  try {
    const stored = await localforage.getItem<CacheEntry<T>>(key);
    if (stored && Array.isArray(stored.data)) {
      const entry: CacheEntry<T> = {
        data: stored.data,
        lastUpdated: stored.lastUpdated ?? null,
        syncedAt: stored.syncedAt ?? null,
        resetAt: stored.resetAt ?? null,
      };
      // A newer fetch may have landed while IndexedDB was reading.
      if (!memory.has(key)) memory.set(key, entry);
      return memory.get(key) as CacheEntry<T>;
    }
  } catch (err) {
    console.warn("[metaCache] IndexedDB read failed", key, err);
  }
  return undefined;
}

/**
 * Returns a fresh entry for `key`: reuses the cached one if its version matches
 * `Meta/{metaDoc}`, otherwise runs `fetcher` (de-duplicated per key).
 */
export async function revalidate<T>(
  key: string,
  metaDoc: string,
  fetcher: () => Promise<T[]>,
): Promise<CacheEntry<T>> {
  const version = await getMetaVersion(metaDoc);
  const current = memory.get(key);
  if (current && version !== null && current.lastUpdated === version) {
    return current as CacheEntry<T>;
  }

  const running = inflight.get(key);
  if (running) return running as Promise<CacheEntry<T>>;

  const promise = (async () => {
    const data = await fetcher();
    const entry: CacheEntry<T> = { data, lastUpdated: version };
    persist(key, entry);
    return entry;
  })().finally(() => {
    inflight.delete(key);
  });

  inflight.set(key, promise);
  return promise;
}

function persist(key: string, entry: CacheEntry) {
  memory.set(key, entry);
  localforage.setItem(key, entry).catch((err) => {
    console.warn("[metaCache] IndexedDB write failed", key, err);
  });
}

const maxUpdateAt = (rows: any[], start: number | null = null): number | null =>
  rows.reduce<number | null>((max, row) => {
    const t = toMillis(row?.updateAt);
    return t !== null && (max === null || t > max) ? t : max;
  }, start);

/**
 * Delta variant of `revalidate`: the first read (or a `Meta.resetAt` newer than
 * the cache) runs `full`; later Meta changes only run `since(syncedAt)` and merge
 * the changed docs by id. Requires every write to stamp `updateAt` with the
 * server time and never hard-delete (use `archived: true`).
 */
export async function revalidateDelta<T extends { id: string }>(
  key: string,
  metaDoc: string,
  full: () => Promise<T[]>,
  since: (syncedAt: number) => Promise<T[]>,
): Promise<CacheEntry<T>> {
  const version = await getMetaVersion(metaDoc);
  const resetAt = resets.get(metaDoc) ?? null;
  const current = memory.get(key) as CacheEntry<T> | undefined;
  const needsFull =
    !current ||
    current.syncedAt == null ||
    (resetAt !== null && (current.resetAt ?? 0) < resetAt);
  if (!needsFull && version !== null && current!.lastUpdated === version) {
    return current!;
  }

  const running = inflight.get(key);
  if (running) return running as Promise<CacheEntry<T>>;

  const promise = (async () => {
    let entry: CacheEntry<T>;
    if (needsFull) {
      const data = await full();
      entry = { data, lastUpdated: version, syncedAt: maxUpdateAt(data) ?? 0, resetAt };
    } else {
      const changed = await since(current!.syncedAt as number);
      const byId = new Map(current!.data.map((row) => [row.id, row]));
      changed.forEach((row) => byId.set(row.id, row));
      entry = {
        data: Array.from(byId.values()),
        lastUpdated: version,
        syncedAt: maxUpdateAt(changed, current!.syncedAt ?? null),
        resetAt: current!.resetAt ?? resetAt,
      };
    }
    persist(key, entry);
    return entry;
  })().finally(() => {
    inflight.delete(key);
  });

  inflight.set(key, promise);
  return promise;
}

/** Clear the in-memory layer (IndexedDB is kept, it is keyed per user/role). */
export function clearMemoryCache() {
  memory.clear();
  inflight.clear();
  metaReads.clear();
}
