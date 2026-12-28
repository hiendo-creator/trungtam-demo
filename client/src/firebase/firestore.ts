import {
  addDoc as fbAddDoc,
  collection as fbCollection,
  deleteDoc as fbDeleteDoc,
  doc as fbDoc,
  FieldValue,
  getDoc as fbGetDoc,
  getDocs as fbGetDocs,
  limit as fbLimit,
  onSnapshot as fbOnSnapshot,
  orderBy as fbOrderBy,
  Query,
  query as fbQuery,
  QueryConstraint,
  serverTimestamp as fbServerTimestamp,
  setDoc as fbSetDoc,
  Timestamp as FbTimestamp,
  updateDoc as fbUpdateDoc,
  where as fbWhere,
} from "firebase/firestore";
import { IS_LOCAL_MODE } from "../firebase.config";
import {
  localAddDoc,
  LocalConstraint,
  localDeleteDoc,
  localGetDoc,
  localGetDocs,
  localNewDocId,
  localSetDoc,
  localUpdateDoc,
  SERVER_TIMESTAMP_SENTINEL,
} from "./localStore";

export type { FieldValue, Query, QueryConstraint };

/** A query value for timestamp fields (local mode compares plain millis). */
export const timestampFromMillis = (ms: number): any =>
  IS_LOCAL_MODE ? ms : FbTimestamp.fromMillis(ms);

export const collection = (dbObj: any, path: string, ...segments: string[]): any => {
  if (IS_LOCAL_MODE) {
    return { __localCollection: true, name: [path, ...segments].join("/") };
  }
  return fbCollection(dbObj, path, ...segments);
};

export const doc = (parent: any, ...segments: string[]): any => {
  if (IS_LOCAL_MODE) {
    if (parent && parent.__localCollection) {
      return {
        __localDoc: true,
        col: parent.name,
        id: segments[0] || localNewDocId(),
      };
    }
    return {
      __localDoc: true,
      col: segments[0],
      id: segments[1] || localNewDocId(),
    };
  }
  return (fbDoc as any)(parent, ...segments);
};

export const where = (field: string, op: any, value: any): any => {
  if (IS_LOCAL_MODE) {
    return { type: "where", field, op, value } as LocalConstraint;
  }
  return fbWhere(field, op, value);
};

export const orderBy = (field: string, dir: "asc" | "desc" = "asc"): any => {
  if (IS_LOCAL_MODE) {
    return { type: "orderBy", field, dir } as LocalConstraint;
  }
  return fbOrderBy(field, dir);
};

export const limit = (n: number): any => {
  if (IS_LOCAL_MODE) {
    return { type: "limit", n } as LocalConstraint;
  }
  return fbLimit(n);
};

export const query = (colRef: any, ...constraints: any[]): any => {
  if (IS_LOCAL_MODE) {
    const colName = colRef.__localCollection ? colRef.name : colRef.colName;
    const prev = colRef.constraints || [];
    return {
      __localQuery: true,
      colName,
      constraints: [...prev, ...constraints.filter(Boolean)],
    };
  }
  return fbQuery(colRef, ...constraints);
};

export const getDoc = async (docRef: any): Promise<any> => {
  if (IS_LOCAL_MODE) {
    return localGetDoc(docRef.col, docRef.id);
  }
  return fbGetDoc(docRef);
};

export const getDocs = async (
  q: any,
): Promise<{
  empty: boolean;
  size: number;
  docs: Array<{ id: string; exists: () => boolean; data: () => any }>;
}> => {
  if (IS_LOCAL_MODE) {
    if (q.__localQuery) {
      return localGetDocs(q.colName, q.constraints);
    }
    if (q.__localCollection) {
      return localGetDocs(q.name, []);
    }
    return { empty: true, size: 0, docs: [] };
  }
  return fbGetDocs(q) as any;
};

export const addDoc = async (colRef: any, data: any): Promise<any> => {
  if (IS_LOCAL_MODE) {
    return localAddDoc(colRef.name, data);
  }
  return fbAddDoc(colRef, data);
};

export const setDoc = async (docRef: any, data: any, options?: any): Promise<any> => {
  if (IS_LOCAL_MODE) {
    return localSetDoc(docRef.col, docRef.id, data, options);
  }
  return options ? fbSetDoc(docRef, data, options) : fbSetDoc(docRef, data);
};

export const updateDoc = async (docRef: any, data: any, _opts?: any): Promise<any> => {
  if (IS_LOCAL_MODE) {
    return localUpdateDoc(docRef.col, docRef.id, data);
  }
  return fbUpdateDoc(docRef, data);
};

export const deleteDoc = async (docRef: any): Promise<any> => {
  if (IS_LOCAL_MODE) {
    return localDeleteDoc(docRef.col, docRef.id);
  }
  return fbDeleteDoc(docRef);
};

export const serverTimestamp = (): any => {
  if (IS_LOCAL_MODE) {
    return SERVER_TIMESTAMP_SENTINEL;
  }
  return fbServerTimestamp();
};

/**
 * Realtime listener (production only). In local mode there is no realtime
 * channel, so this returns `null` and callers must fall back to one-shot reads.
 */
export const onSnapshot = (
  ref: any,
  onNext: (snap: any) => void,
  onError?: (err: any) => void,
): (() => void) | null => {
  if (IS_LOCAL_MODE) return null;
  return fbOnSnapshot(ref, { includeMetadataChanges: false }, onNext, onError);
};
