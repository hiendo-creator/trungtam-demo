import { useEffect, useRef, useState } from "react";
import {
  peekMemory,
  readPersisted,
  revalidate,
  revalidateDelta,
  subscribeMeta,
} from "./metaCache";

const EMPTY: any[] = [];

type State<T> = { key: string; on: boolean; data: T[]; loading: boolean };

const initialState = <T,>(key: string, enabled: boolean): State<T> => {
  if (!enabled) return { key, on: false, data: EMPTY, loading: false };
  const mem = peekMemory<T>(key);
  return mem
    ? { key, on: true, data: mem.data, loading: false }
    : { key, on: true, data: EMPTY, loading: true };
};

/**
 * Stale-while-revalidate query hook keyed by a cache `key` and invalidated by
 * `Meta/{metaDoc}.lastUpdated` (see `metaCache.ts`).
 *
 * - Returns cached data immediately (memory, then IndexedDB) with `loading=false`.
 * - Revalidates against Meta on mount and whenever Meta changes (live).
 * - `loading` is only `true` when there is nothing cached to show yet.
 * - `delta` (optional): incremental mode, see `revalidateDelta` in metaCache.ts.
 *   `fetcher` is then the full read and `delta(syncedAt)` reads the changes.
 */
export function useMetaQuery<T>({
  key,
  metaDoc,
  enabled = true,
  fetcher,
  delta,
}: {
  key: string;
  metaDoc: string;
  enabled?: boolean;
  fetcher: () => Promise<T[]>;
  delta?: (syncedAt: number) => Promise<T[]>;
}) {
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const deltaRef = useRef(delta);
  deltaRef.current = delta;
  const isDelta = Boolean(delta);

  const [state, setState] = useState<State<T>>(() => initialState<T>(key, enabled));
  // When the key changes, show the new key's cached data during this render.
  let view: State<T>;
  if (!enabled) view = initialState<T>(key, false);
  else if (state.key !== key || !state.on) view = initialState<T>(key, true);
  else view = state;

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    setState((prev) =>
      prev.key === key && prev.on ? prev : initialState<T>(key, true),
    );

    const apply = (data: T[]) => {
      if (cancelled) return;
      setState((prev) =>
        prev.key === key && prev.on && prev.data === data && !prev.loading
          ? prev
          : { key, on: true, data, loading: false },
      );
    };

    const refresh = async () => {
      try {
        const entry = isDelta
          ? await revalidateDelta<any>(
              key,
              metaDoc,
              () => fetcherRef.current() as Promise<any[]>,
              (syncedAt) => deltaRef.current!(syncedAt) as Promise<any[]>,
            )
          : await revalidate<T>(key, metaDoc, () => fetcherRef.current());
        apply(entry.data);
      } catch (err) {
        console.error(`[useMetaQuery:${metaDoc}] ${key}`, err);
        if (cancelled) return;
        // Keep whatever is cached; only stop the spinner.
        setState((prev) =>
          prev.key === key && prev.on ? { ...prev, loading: false } : prev,
        );
      }
    };

    (async () => {
      const persisted = await readPersisted<T>(key);
      if (persisted) apply(persisted.data);
      await refresh();
    })();

    const unsubscribe = subscribeMeta(metaDoc, () => {
      refresh();
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [key, metaDoc, enabled, isDelta]);

  return { data: view.data, loading: view.loading };
}
