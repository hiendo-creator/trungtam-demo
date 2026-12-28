import { create } from "zustand";
import { SkillModel } from "../models/SkillModel";

interface SkillState {
  skills: SkillModel[];
  setSkills: (skills: SkillModel[]) => void;
  /** Insert or replace by id (optimistic update after a successful write). */
  upsertSkill: (skill: SkillModel) => void;
  editSkill: (id: string, updates: Partial<Omit<SkillModel, "id">>) => void;
  clearSkills: () => void;
}

const useSkillStore = create<SkillState>((set) => ({
  skills: [],
  setSkills: (skills) => set({ skills }),
  upsertSkill: (skill) =>
    set((state) => {
      const exists = state.skills.some((s) => s.id === skill.id);
      return {
        skills: exists
          ? state.skills.map((s) => (s.id === skill.id ? { ...s, ...skill } : s))
          : [...state.skills, skill],
      };
    }),
  editSkill: (id, updates) =>
    set((state) => ({
      skills: state.skills.map((s) => (s.id === id ? { ...s, ...updates, id } : s)),
    })),
  clearSkills: () => set({ skills: [] }),
}));

export default useSkillStore;
