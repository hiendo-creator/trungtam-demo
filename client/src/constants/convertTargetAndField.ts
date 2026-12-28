import { FieldModel, TargetModel } from "../models";

// O(1) lookups: the id->item index is built once per array instance (the store
// replaces the array on change), instead of a linear scan of ~954 targets per call.
const indexCache = new WeakMap<object, Map<string, any>>();
const indexById = <T extends { id: string }>(arr: T[]): Map<string, T> => {
  let idx = indexCache.get(arr);
  if (!idx) {
    idx = new Map(arr.map((item) => [item.id, item]));
    indexCache.set(arr, idx);
  }
  return idx as Map<string, T>;
};

export const convertTargetField = (
  targetId: string,
  targets: TargetModel[],
  fields: FieldModel[],
) => {
  let nameTarget: string = "";
  let fieldId: string = "";
  let nameField: string = "";
  let levelTarget: number | string = 0;

  const target = targetId ? indexById(targets || []).get(targetId) : undefined;
  if (target) {
    nameTarget = target.name;
    fieldId = target.fieldId;
    levelTarget = target.level ?? 0;
    nameField = indexById(fields || []).get(fieldId)?.name || "";
  }

  return { nameTarget, nameField, fieldId, levelTarget };
};
