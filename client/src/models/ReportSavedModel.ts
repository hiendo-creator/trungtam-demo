import { FieldValue } from "../firebase/firestore";
import { TimeAtModel } from "./TimeAtModel";

export interface ReportSavedModel {
  id: string;
  authorId: string
  childId: string;
  content: string;
  intervention: string;
  total: string
  /** Progress report: support level the child reached (1..4 = interventions.level; score = level × 25%). */
  resultLevel?: number;

  planId: string;
  targetId: string;
  teacherIds: string[]
  
  createAt: TimeAtModel | FieldValue;
  updateAt: TimeAtModel | FieldValue;
}
