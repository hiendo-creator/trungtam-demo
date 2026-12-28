/**
 * Target bank v2 helpers: field -> skill -> target ordering, lookups, snapshots.
 *
 * - Fields are ordered by `field.order` (fallback: `fieldOrder` in info.ts).
 * - Skills by `skill.order` inside a field, targets by `target.order` inside a skill.
 *   Orders are spaced by ORDER_STEP so moving/inserting writes 1-2 docs.
 * - Plan/report rows carry a snapshot (`targetName`, `skillId`, `skillName`,
 *   `fieldId`) taken when the plan was saved; `describeRow` prefers it and falls
 *   back to the bank for older rows.
 */
import { useMemo } from "react";
import { FieldModel, SkillModel, TargetModel } from "../models";
import { useFieldStore, useSkillStore, useTargetStore } from "../zustand";
import { fieldOrder } from "./info";

export const ORDER_STEP = 1000;

export type BankIndex = {
  fieldById: Map<string, FieldModel>;
  skillById: Map<string, SkillModel>;
  targetById: Map<string, TargetModel>;
};

export const buildBankIndex = (
  fields: FieldModel[],
  skills: SkillModel[],
  targets: TargetModel[],
): BankIndex => ({
  fieldById: new Map(fields.map((f) => [f.id, f])),
  skillById: new Map(skills.map((s) => [s.id, s])),
  targetById: new Map(targets.map((t) => [t.id, t])),
});

/** Bank index from the zustand stores (memoised on the store arrays). */
export const useBankIndex = (): BankIndex => {
  const fields = useFieldStore((s) => s.fields);
  const skills = useSkillStore((s) => s.skills);
  const targets = useTargetStore((s) => s.targets);
  return useMemo(() => buildBankIndex(fields, skills, targets), [fields, skills, targets]);
};

export const fieldRank = (field?: FieldModel, fieldId?: string): number => {
  if (field && typeof field.order === "number") return field.order;
  const legacy = fieldOrder.indexOf(field?.id || fieldId || "");
  return legacy === -1 ? 9999 : 1000 + legacy;
};

export const byFieldOrder = (a: FieldModel, b: FieldModel) =>
  fieldRank(a) - fieldRank(b) || (a.name || "").localeCompare(b.name || "", "vi");

export const byOrder = <T extends { order?: number; name?: string }>(a: T, b: T) =>
  (a.order ?? 0) - (b.order ?? 0) || (a.name || "").localeCompare(b.name || "", "vi");

/** Fields shown in the bank (not archived), in display order. */
export const visibleFields = (fields: FieldModel[]) =>
  fields.filter((f) => !f.archived).sort(byFieldOrder);

export const skillsOfField = (skills: SkillModel[], fieldId: string, includeArchived = false) =>
  skills
    .filter((s) => s.fieldId === fieldId && (includeArchived || !s.archived))
    .sort(byOrder);

export const targetsOfSkill = (targets: TargetModel[], skillId: string, includeArchived = false) =>
  targets
    .filter((t) => t.skillId === skillId && (includeArchived || !t.archived))
    .sort(byOrder);

/** A target is selectable when it and its skill are visible. */
export const isTargetActive = (target: TargetModel | undefined, index: BankIndex) => {
  if (!target || target.archived) return false;
  if (!target.skillId) return false; // pre-v2 bank
  const skill = index.skillById.get(target.skillId);
  return Boolean(skill && !skill.archived);
};

export type RowLike = {
  targetId?: string;
  targetName?: string;
  skillId?: string;
  skillName?: string;
  fieldId?: string;
};

export type RowInfo = {
  targetName: string;
  skillId: string;
  skillName: string;
  fieldId: string;
  fieldName: string;
  /** true when the bank no longer offers this target (hidden or pre-v2). */
  isOld: boolean;
  rank: [number, number, number];
};

/** Names + sort rank of a plan/report/cart row; prefers the saved snapshot. */
export const describeRow = (row: RowLike, index: BankIndex): RowInfo => {
  const target = row.targetId ? index.targetById.get(row.targetId) : undefined;
  const skillId = row.skillId || target?.skillId || "";
  const skill = skillId ? index.skillById.get(skillId) : undefined;
  const fieldId = row.fieldId || target?.fieldId || skill?.fieldId || "";
  const field = fieldId ? index.fieldById.get(fieldId) : undefined;
  return {
    targetName: row.targetName || target?.name || "",
    skillId,
    skillName: row.skillName || skill?.name || "",
    fieldId,
    fieldName: field?.name || "",
    isOld: !isTargetActive(target, index),
    rank: [
      fieldRank(field, fieldId),
      skill ? skill.order ?? 0 : Number.MAX_SAFE_INTEGER,
      target ? target.order ?? 0 : Number.MAX_SAFE_INTEGER,
    ],
  };
};

/** Sort rows by field -> skill -> target order (stable for ties). */
export const sortRowsByBank = <T extends RowLike>(rows: T[], index: BankIndex): T[] => {
  const ranked = rows.map((row, i) => ({ row, i, r: describeRow(row, index).rank }));
  ranked.sort(
    (a, b) => a.r[0] - b.r[0] || a.r[1] - b.r[1] || a.r[2] - b.r[2] || a.i - b.i,
  );
  return ranked.map((x) => x.row);
};

/** Order value for a new last item. */
export const nextOrder = (items: { order?: number }[]) =>
  items.reduce((max, it) => Math.max(max, it.order ?? 0), 0) + ORDER_STEP;

/**
 * Orders to write when moving `items[from]` to position `to` (both indexes in
 * the sorted list). Returns 1 change normally, or a full renumbering when the
 * gap between neighbours is exhausted.
 */
export const reorderChanges = <T extends { id: string; order?: number }>(
  items: T[],
  from: number,
  to: number,
): { id: string; order: number }[] => {
  if (from === to || to < 0 || to >= items.length) return [];
  const rest = items.filter((_, i) => i !== from);
  const prev = rest[to - 1];
  const next = rest[to];
  let order: number | null;
  if (!prev) order = (next?.order ?? ORDER_STEP) - ORDER_STEP;
  else if (!next) order = (prev.order ?? 0) + ORDER_STEP;
  else {
    const mid = ((prev.order ?? 0) + (next.order ?? 0)) / 2;
    order = Number.isInteger(mid) && mid > (prev.order ?? 0) && mid < (next.order ?? 0) ? mid : null;
  }
  if (order !== null && order >= 0) return [{ id: items[from].id, order }];
  // Gap exhausted (or below 0): renumber the whole list.
  const moved = [...rest.slice(0, to), items[from], ...rest.slice(to)];
  return moved
    .map((it, i) => ({ id: it.id, order: (i + 1) * ORDER_STEP }))
    .filter((c, i) => moved[i].order !== c.order);
};
