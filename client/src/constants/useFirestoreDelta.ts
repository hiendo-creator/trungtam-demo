import {
  collection,
  getDocs,
  query,
  timestampFromMillis,
  where,
} from "../firebase/firestore";
import { db } from "../firebase.config";
import { useMetaQuery } from "./useMetaQuery";

/**
 * Cached whole-collection read that syncs INCREMENTALLY: after the first load
 * only docs whose `updateAt >= last sync` are read (see `revalidateDelta`).
 * Use it for large, often edited collections (target bank: `targets`, `skills`).
 * Rules for writers: always set `updateAt: serverTimestamp()`, never hard-delete
 * (set `archived: true`), and touch `Meta/{metaDoc}`.
 */
export function useFirestoreDelta<T extends { id: string }>({
  key,
  nameCollect,
  metaDoc,
}: {
  key: string;
  nameCollect: string;
  metaDoc: string;
}) {
  return useMetaQuery<T>({
    key,
    metaDoc,
    fetcher: async () => {
      const snapshot = await getDocs(collection(db, nameCollect));
      return snapshot.docs.map((d: any) => ({ id: d.id, ...d.data() })) as T[];
    },
    delta: async (syncedAt: number) => {
      const snapshot = await getDocs(
        query(
          collection(db, nameCollect),
          where("updateAt", ">=", timestampFromMillis(syncedAt)),
        ),
      );
      return snapshot.docs.map((d: any) => ({ id: d.id, ...d.data() })) as T[];
    },
  });
}
