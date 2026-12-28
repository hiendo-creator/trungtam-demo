import { FieldValue } from "../firebase/firestore";
import { TimeAtModel } from "./TimeAtModel";

export interface TargetModel {
  id: string;
  fieldId: string;
  /** Skill (kỹ năng) this target belongs to. Missing on the pre-v2 bank. */
  skillId?: string;
  name: string;
  /** "Cách thực hiện". */
  content?: string;
  /** Position inside the skill (spaced by 1000). */
  order: number;
  /** Soft delete: hidden from the bank, kept so old plans/reports resolve. */
  archived?: boolean;
  createdById?: string;
  updateById?: string;
  importBatch?: string;

  /** @deprecated pre-v2 bank only (replaced by skill + order). */
  level?: number | string;
  /** @deprecated pre-v2 bank only. */
  levelString?: string;
  /** @deprecated pre-v2 bank only (sub-heading, replaced by skills). */
  title?: string;

  createAt: TimeAtModel | FieldValue | number;
  updateAt: TimeAtModel | FieldValue | number;
}
