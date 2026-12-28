import { collection, getDocs } from "../firebase/firestore";
import { db } from "../firebase.config";

// 👉 Hàm lấy dữ liệu của 1 collection
export const fetchCollection = async (collectionName: string) => {
  const querySnapshot = await getDocs(collection(db, collectionName));
  return querySnapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
};

// 👉 Hàm export ra file .js
export const downloadJS = (data: any, filename = "firestoreData.js") => {
  const jsContent = `export const firestoreData = ${JSON.stringify(
    data,
    null,
    2
  )};`;
  const blob = new Blob([jsContent], { type: "application/javascript" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();

  URL.revokeObjectURL(url);
};
