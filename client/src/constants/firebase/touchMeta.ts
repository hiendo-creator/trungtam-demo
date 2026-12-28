import { doc, serverTimestamp, setDoc } from "../../firebase/firestore";
import { db } from "../../firebase.config";
import { notifyMetaChanged } from "../metaCache";

/**
 * Bump `Meta/{metaDoc}.lastUpdated` after a client-side write so every client's
 * cached hooks refetch. Uses `setDoc(merge)` so a missing Meta doc does not throw.
 */
export const touchMeta = async (metaDoc: string) => {
  await setDoc(
    doc(db, "Meta", metaDoc),
    { lastUpdated: serverTimestamp() },
    { merge: true },
  );
  notifyMetaChanged(metaDoc);
};
