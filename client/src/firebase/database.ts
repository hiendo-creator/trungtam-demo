import { firebaseApp, IS_LOCAL_MODE } from "../firebase.config";
import {
  localRtdbOnValue,
  localRtdbRemove,
  localRtdbSet,
} from "./localStore";

// The Realtime Database SDK is only used for presence ("who is online / who
// is viewing a child"), always after sign-in. It is loaded on first use so
// the public website and the login screen do not download it (~60 KB gzip).
// Refs are plain { path } objects; every call resolves the real ref once the
// SDK is loaded. Calls made before that run in the order they were made.

type RtdbModule = typeof import("firebase/database");
type LazyRef = { __rtdbRef: true; path: string };

let sdk: Promise<{ m: RtdbModule; db: import("firebase/database").Database }> | null = null;

const hasRtdbUrl = Boolean(process.env.REACT_APP_FIREBASE_DATABASE_URL);

const loadRtdb = () => {
  if (!hasRtdbUrl) return Promise.reject(new Error("RTDB not configured"));
  if (!sdk) {
    sdk = import("firebase/database").then((m) => ({
      m,
      db: m.getDatabase(firebaseApp!),
    }));
  }
  return sdk;
};

const realRef = (m: RtdbModule, db: import("firebase/database").Database, r: LazyRef) =>
  m.ref(db, r.path || undefined);

export const ref = (_dbObj: any, path?: string): any => {
  if (IS_LOCAL_MODE) {
    return { __localRtdbRef: true, path: path || "" };
  }
  return { __rtdbRef: true, path: path || "" } as LazyRef;
};

/** Listens to a path. Returns the unsubscribe function at once. */
export const onValue = (refObj: any, cb: (snap: any) => void) => {
  if (IS_LOCAL_MODE) {
    return localRtdbOnValue(refObj.path, (val) => {
      cb({ val: () => val });
    });
  }
  let cancelled = false;
  let unsub: (() => void) | null = null;
  loadRtdb()
    .then(({ m, db }) => {
      if (cancelled) return;
      unsub = m.onValue(realRef(m, db, refObj), cb);
    })
    .catch((err) => console.warn("[rtdb] onValue", err));
  return () => {
    cancelled = true;
    if (unsub) unsub();
  };
};

export const set = async (refObj: any, value: any) => {
  if (IS_LOCAL_MODE) {
    return localRtdbSet(refObj.path, value);
  }
  const { m, db } = await loadRtdb();
  return m.set(realRef(m, db, refObj), value);
};

export const remove = async (refObj: any) => {
  if (IS_LOCAL_MODE) {
    return localRtdbRemove(refObj.path);
  }
  const { m, db } = await loadRtdb();
  return m.remove(realRef(m, db, refObj));
};

export const onDisconnect = (refObj: any): any => {
  if (IS_LOCAL_MODE) {
    return {
      set: async () => undefined,
      remove: async () => undefined,
    };
  }
  return {
    set: async (value: any) => {
      const { m, db } = await loadRtdb();
      return m.onDisconnect(realRef(m, db, refObj)).set(value);
    },
    remove: async () => {
      const { m, db } = await loadRtdb();
      return m.onDisconnect(realRef(m, db, refObj)).remove();
    },
  };
};

/** RTDB server-time placeholder (the same value the SDK's serverTimestamp() returns). */
export const serverTimestamp = (): any => {
  if (IS_LOCAL_MODE) {
    return Date.now();
  }
  return { ".sv": "timestamp" };
};
