import { TimeAtModel } from "./TimeAtModel";

export interface ReportTaskModel {
  id: string;
  content: string;
  isEdit: boolean
  planId: string
  planTaskId: string;
  targetId?: string;
  /** Snapshot taken when the plan was saved (bank v2), so later renames or
   * hiding a target never change an existing plan/report. Older rows lack them. */
  targetName?: string;
  skillId?: string;
  skillName?: string;
  fieldId?: string;
  /** Progress report: support level the child reached (1..4 = interventions.level; score = level × 25%). */
  resultLevel?: number;
  managerIds?: string[];
  reportId: string
  childId: string
  teacherIds: string[]
  authorId: string
  intervention: string[]

  createAt: TimeAtModel;
  updateAt: TimeAtModel;
}
