import { FieldValue } from "../firebase/firestore";
import { TimeAtModel } from "./TimeAtModel";

export interface CartModel {
  id: string;
  fieldId: string;
  /** @deprecated pre-v2 bank only. */
  level?: number | string;
  levelString?: string;
  name: string;
  targetId: string
  
  content: string;
  intervention: string;
  note?: string;
  childId: string;
  teacherIds: string[]
  author: string

  createAt: TimeAtModel | FieldValue;
  updateAt: TimeAtModel | FieldValue;
}
