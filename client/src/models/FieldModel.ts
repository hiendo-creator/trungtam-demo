import { TimeAtModel } from "./TimeAtModel";

export interface FieldModel {
  id: string;
  name: string;
  desc?: string;
  /** Display order (1..n). Falls back to `fieldOrder` in constants/info.ts. */
  order?: number;
  /** Hidden from the bank (kept so old plans/reports still show the name). */
  archived?: boolean;

  createAt: TimeAtModel | number;
  updateAt: TimeAtModel | number;
}
