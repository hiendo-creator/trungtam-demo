import {
  collection,
  getDocs,
  query,
  QueryConstraint,
} from "../firebase/firestore";
import { db } from "../firebase.config";
import { useMetaQuery } from "./useMetaQuery";

/**
 * Cached filtered read of `nameCollect`, invalidated by `Meta/{metaDoc}.lastUpdated`.
 * Disabled (returns `[]`, `loading=false`) while `id` is empty.
 *
 * IMPORTANT: `key` must uniquely identify the query (include user id / child id /
 * role), because results are shared between every hook using the same key.
 */
export function useFirestoreWithMetaCondition<T>({
  key,
  metaDoc,
  id,
  nameCollect,
  condition,
}: {
  key: string;
  metaDoc: string; // ví dụ: "plans" | "reports" | "children" ...
  id: string | undefined;
  nameCollect: string;
  condition: QueryConstraint[];
}) {
  return useMetaQuery<T>({
    key,
    metaDoc,
    enabled: Boolean(id),
    fetcher: async () => {
      const snapshot = await getDocs(
        query(collection(db, nameCollect), ...condition.filter(Boolean)),
      );
      return snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as T[];
    },
  });
}
