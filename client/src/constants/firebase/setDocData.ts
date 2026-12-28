import { doc, setDoc } from "../../firebase/firestore";
import { db } from "../../firebase.config";
import { touchMeta } from "./touchMeta";

export const setDocData = async ({
  nameCollect,
  id,
  valueUpdate,
  metaDoc,
}: {
  nameCollect: string;
  id: string;
  valueUpdate: any;
  metaDoc?: string;
}) => {
  await setDoc(doc(db, nameCollect, id), valueUpdate, { merge: true });
  if (metaDoc) {
    await touchMeta(metaDoc);
  }
};
