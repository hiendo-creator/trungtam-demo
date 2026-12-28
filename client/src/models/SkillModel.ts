import { FieldValue } from "../firebase/firestore";
import { TimeAtModel } from "./TimeAtModel";

/** A skill (kỹ năng) groups the targets of one field, in teaching order. */
export interface SkillModel {
  id: string;
  fieldId: string;
  name: string;
  /** Position inside the field (spaced by 1000, see constants/bankOrder.ts). */
  order: number;
  /** Soft delete: hidden from the bank, kept so old plans/reports resolve. */
  archived?: boolean;
  createdById?: string;
  updateById?: string;
  importBatch?: string;

  createAt: TimeAtModel | FieldValue | number;
  updateAt: TimeAtModel | FieldValue | number;
}
