import { FieldValue } from "../firebase/firestore";
import { TimeAtModel } from "./TimeAtModel";

export interface PlanTaskModel {
  id: string;
  content: string;
  intervention: string;
  note?: string;
  targetId: string;
  /** Snapshot taken when the plan was saved (bank v2), so later renames or
   * hiding a target never change an existing plan/report. Older rows lack them. */
  targetName?: string;
  skillId?: string;
  skillName?: string;
  fieldId?: string;
  planId: string;
  childId: string;
  teacherIds: string[]
  authorId: string

  createAt: TimeAtModel | FieldValue;
  updateAt: TimeAtModel | FieldValue;
}
