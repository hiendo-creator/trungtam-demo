/**
 * Progress report (Tiến bộ): per-field % reached, per month, from BC rows.
 *
 * Score of a BC row = resultLevel × 25 % (resultLevel = support level the child
 * reached, 1..4 = interventions.level: 1 Cô hỗ trợ thể chất … 4 Trẻ thực hiện
 * độc lập). Field % for a month = mean of its scored rows. Month = the report
 * title ("MM/YYYY", copied from the plan). Rows without resultLevel (older
 * reports) are counted as "chưa chấm" and left out of the %.
 */
import { PlanTaskModel, ReportModel, ReportTaskModel } from "../models";
import { BankIndex, describeRow, fieldRank } from "./bankOrder";

export const DEFAULT_INTERVENTIONS = [
  { id: "lv1", level: 1, name: "Hỗ trợ thể chất toàn phần" },
  { id: "lv2", level: 2, name: "Hỗ trợ thể chất 1 phần" },
  { id: "lv3", level: 3, name: "Hỗ trợ bằng cử chỉ kèm lời nói" },
  { id: "lv4", level: 4, name: "Hỗ trợ gợi nhắc bằng lời" },
  { id: "lv5", level: 5, name: "Trẻ thực hiện độc lập" },
] as const;

export const RESULT_LEVELS = [1, 2, 3, 4, 5] as const;
export const levelScore = (level: number) => level * 20;

export const normResultLevel = (v: unknown): number | undefined => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : undefined;
};

/** "04/2026", "4-2026", "Tháng 4/2026" -> { key: 2026*12+3, label: "04/2026" }. */
export const parseMonth = (title?: string, fallbackMs?: number) => {
  const m = String(title || "").match(/(\d{1,2})\s*[/\-.]\s*(\d{4})/);
  if (m) {
    const month = Number(m[1]);
    const year = Number(m[2]);
    if (month >= 1 && month <= 12) {
      return { key: year * 12 + (month - 1), label: `${String(month).padStart(2, "0")}/${year}` };
    }
  }
  if (fallbackMs) {
    const d = new Date(fallbackMs);
    return {
      key: d.getFullYear() * 12 + d.getMonth(),
      label: `${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`,
    };
  }
  return null;
};

const toMs = (t: any): number | undefined => {
  if (!t) return undefined;
  if (typeof t === "number") return t;
  if (typeof t.toMillis === "function") return t.toMillis();
  if (typeof t.seconds === "number") return t.seconds * 1000;
  return undefined;
};

export type ProgressTarget = {
  id: string;
  targetName: string;
  skillName: string;
  level?: number;
};

export type FieldProgress = {
  fieldId: string;
  fieldName: string;
  rank: number;
  /** mean score 0..100 of scored rows, undefined when none is scored */
  score?: number;
  scored: number;
  total: number;
  targets: ProgressTarget[];
};

export type MonthProgress = {
  key: number;
  label: string;
  /** every counted report is approved */
  approved: boolean;
  reportIds: string[];
  fields: FieldProgress[];
  /** mean of the field scores (each field weighs the same) */
  overall?: number;
  scored: number;
  total: number;
};

export function buildProgress(
  reports: ReportModel[],
  reportTasks: ReportTaskModel[],
  planTasks: PlanTaskModel[],
  index: BankIndex,
): MonthProgress[] {
  const planTaskById = new Map(planTasks.map((pt) => [pt.id, pt]));
  const tasksByReport = new Map<string, ReportTaskModel[]>();
  reportTasks.forEach((rt) => {
    const list = tasksByReport.get(rt.reportId) || [];
    list.push(rt);
    tasksByReport.set(rt.reportId, list);
  });

  const months = new Map<number, MonthProgress & { byField: Map<string, FieldProgress> }>();
  reports.forEach((report) => {
    const rows = tasksByReport.get(report.id) || [];
    if (!rows.length) return;
    const month = parseMonth(report.title, toMs((report as any).createAt));
    if (!month) return;
    let m = months.get(month.key);
    if (!m) {
      m = { ...month, approved: true, reportIds: [], fields: [], scored: 0, total: 0, byField: new Map() };
      months.set(month.key, m);
    }
    m.reportIds.push(report.id);
    if (report.status !== "approved") m.approved = false;

    rows.forEach((rt) => {
      const pt: any = planTaskById.get(rt.planTaskId) || {};
      const info = describeRow(
        {
          targetId: rt.targetId || pt.targetId,
          targetName: rt.targetName || pt.targetName,
          skillId: rt.skillId || pt.skillId,
          skillName: rt.skillName || pt.skillName,
          fieldId: rt.fieldId || pt.fieldId,
        },
        index,
      );
      const fieldId = info.fieldId || "unknown";
      let f = m!.byField.get(fieldId);
      if (!f) {
        f = {
          fieldId,
          fieldName: info.fieldName || "Lĩnh vực khác",
          rank: fieldRank(index.fieldById.get(fieldId), fieldId),
          scored: 0,
          total: 0,
          targets: [],
        };
        m!.byField.set(fieldId, f);
      }
      const level = normResultLevel(rt.resultLevel);
      f.total += 1;
      m!.total += 1;
      if (level) {
        f.scored += 1;
        m!.scored += 1;
        f.score = (f.score || 0) + levelScore(level); // summed here, averaged below
      }
      f.targets.push({ id: rt.id, targetName: info.targetName, skillName: info.skillName, level });
    });
  });

  return Array.from(months.values())
    .map(({ byField, ...m }) => {
      const fields = Array.from(byField.values())
        .map((f) => ({ ...f, score: f.scored ? Math.round((f.score || 0) / f.scored) : undefined }))
        .sort((a, b) => a.rank - b.rank || a.fieldName.localeCompare(b.fieldName, "vi"));
      const scoredFields = fields.filter((f) => f.score !== undefined);
      const overall = scoredFields.length
        ? Math.round(scoredFields.reduce((sum, f) => sum + (f.score || 0), 0) / scoredFields.length)
        : undefined;
      return { ...m, fields, overall };
    })
    .sort((a, b) => a.key - b.key);
}
