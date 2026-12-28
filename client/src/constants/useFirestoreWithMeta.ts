import { getDocs, Query } from "../firebase/firestore";
import { useMetaQuery } from "./useMetaQuery";

/**
 * Cached whole-collection (or fixed query) read, invalidated by
 * `Meta/{metaDoc}.lastUpdated`. See `metaCache.ts` for the caching strategy.
 */
export function useFirestoreWithMeta<T>({
  key,
  query,
  metaDoc,
}: {
  key: string;
  query: Query;
  metaDoc: string; // ví dụ: "fields" | "targets" | "users" ...
}) {
  return useMetaQuery<T>({
    key,
    metaDoc,
    fetcher: async () => {
      const snapshot = await getDocs(query);
      return snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as T[];
    },
  });
}
