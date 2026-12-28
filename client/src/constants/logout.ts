import { signOut } from "../firebase/auth";
import { ref, remove, set } from "../firebase/database";
import { auth, rtdb } from "../firebase.config";
import localforage from "../localforage";
import { clearMemoryCache } from "./metaCache";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sign out and clear cached data. Presence cleanup (RTDB) is best-effort and
 * capped at 1.5s: RTDB write promises only resolve once the server confirms,
 * so awaiting them offline used to hang the logout button forever.
 */
export async function performLogout(viewingChildId?: string) {
  const uid = auth.currentUser?.uid;
  if (uid) {
    const writes: Promise<unknown>[] = [
      set(ref(rtdb, `status/${uid}`), { online: false, lastSeen: Date.now() }),
    ];
    if (viewingChildId) {
      writes.push(remove(ref(rtdb, `viewingChildren/${viewingChildId}/${uid}`)));
    }
    await Promise.race([Promise.allSettled(writes), wait(1500)]);
  }

  await signOut(auth);

  clearMemoryCache();
  try {
    await localforage.clear();
  } catch (e) {
    console.warn("Clear cache warning:", e);
  }
}
