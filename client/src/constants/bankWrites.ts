/**
 * Writes for the target bank v2 (`skills`, `targets`).
 *
 * Every write stamps `updateAt: serverTimestamp()` and `updateById` (required by
 * firestore.rules `isBankWrite()` and by the incremental sync), never deletes
 * (hiding = `archived: true`) and touches `Meta/{skills|targets}` once.
 */
import {
  collection,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "../firebase/firestore";
import { db } from "../firebase.config";
import { SkillModel, TargetModel } from "../models";
import { useSkillStore, useTargetStore } from "../zustand";
import { touchMeta } from "./firebase/touchMeta";

type BankCollection = "skills" | "targets";

const stamp = (uid: string) => ({ updateById: uid, updateAt: serverTimestamp() });

const nowLocal = () => ({ seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 });

export async function createSkill(
  uid: string,
  data: { fieldId: string; name: string; order: number },
): Promise<SkillModel> {
  const ref = doc(collection(db, "skills"));
  const value = {
    fieldId: data.fieldId,
    name: data.name.trim(),
    order: data.order,
    archived: false,
    createdById: uid,
    createAt: serverTimestamp(),
    ...stamp(uid),
  };
  await setDoc(ref, value);
  await touchMeta("skills");
  const skill = { ...value, id: ref.id, createAt: nowLocal(), updateAt: nowLocal() } as any;
  useSkillStore.getState().upsertSkill(skill);
  return skill;
}

export async function createTarget(
  uid: string,
  data: { fieldId: string; skillId: string; name: string; content: string; order: number },
): Promise<TargetModel> {
  const ref = doc(collection(db, "targets"));
  const value = {
    fieldId: data.fieldId,
    skillId: data.skillId,
    name: data.name.trim(),
    content: data.content.trim(),
    order: data.order,
    archived: false,
    createdById: uid,
    createAt: serverTimestamp(),
    ...stamp(uid),
  };
  await setDoc(ref, value);
  await touchMeta("targets");
  const target = { ...value, id: ref.id, createAt: nowLocal(), updateAt: nowLocal() } as any;
  useTargetStore.getState().addTarget(target);
  return target;
}

/** Update one or many docs of one bank collection, then touch Meta once. */
export async function updateBankDocs(
  uid: string,
  nameCollect: BankCollection,
  changes: { id: string; values: Record<string, any> }[],
) {
  if (!changes.length) return;
  for (const { id, values } of changes) {
    await updateDoc(doc(db, nameCollect, id), { ...values, ...stamp(uid) });
  }
  await touchMeta(nameCollect);
  // Optimistic store update (the delta sync confirms it right after).
  for (const { id, values } of changes) {
    if (nameCollect === "skills") useSkillStore.getState().editSkill(id, values);
    else useTargetStore.getState().editTarget(id, values);
  }
}
