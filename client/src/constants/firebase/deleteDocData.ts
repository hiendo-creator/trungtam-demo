import { deleteDoc, doc } from "../../firebase/firestore";
import { db } from "../../firebase.config";
import { touchMeta } from "./touchMeta";

export const deleteDocData = async ({
  nameCollect,
  id,
  metaDoc,
}: {
  nameCollect: string;
  id: string;
  metaDoc: string;
}) => {
  await deleteDoc(doc(db, nameCollect, id));
  await touchMeta(metaDoc);
};
