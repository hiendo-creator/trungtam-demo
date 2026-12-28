import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  nextOrder,
  ORDER_STEP,
  skillsOfField,
  targetsOfSkill,
  visibleFields,
} from "../../../constants/bankOrder";
import { createSkill, createTarget, updateBankDocs } from "../../../constants/bankWrites";
import { handleToastError, handleToastSuccess } from "../../../constants/handleToast";
import { TargetModel } from "../../../models";
import {
  useFieldStore,
  useSkillStore,
  useTargetStore,
  useUserStore,
} from "../../../zustand";
import "./AddTargetModal.css";

const NEW_SKILL = "__new__";

type Props = {
  show: boolean;
  onClose: () => void;
  /** Field / skill preselected when adding. */
  fieldId?: string;
  skillId?: string;
  /** When set: edit this target. */
  target?: TargetModel | null;
};

/**
 * Add / edit a target of the bank v2: field -> skill (or a new skill) -> name,
 * how-to and position inside the skill. Admin + teachers (rules: isBankWrite).
 */
export default function AddTargetModal({ show, onClose, fieldId, skillId, target }: Props) {
  const user = useUserStore((s) => s.user);
  const fields = useFieldStore((s) => s.fields);
  const skills = useSkillStore((s) => s.skills);
  const targets = useTargetStore((s) => s.targets);
  const isEdit = Boolean(target);

  const [form, setForm] = useState({
    fieldId: "",
    skillId: "",
    newSkillName: "",
    name: "",
    content: "",
    position: 0, // 1-based position in the skill; 0 = keep current / last
  });
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!show) return;
    setSubmitted(false);
    setForm({
      fieldId: target?.fieldId || fieldId || "",
      skillId: target?.skillId || skillId || "",
      newSkillName: "",
      name: target?.name || "",
      content: target?.content || "",
      position: 0,
    });
  }, [show, target, fieldId, skillId]);

  const fieldOptions = useMemo(() => visibleFields(fields), [fields]);
  const skillOptions = useMemo(
    () => (form.fieldId ? skillsOfField(skills, form.fieldId) : []),
    [skills, form.fieldId],
  );
  // The other targets of the chosen skill, in order (for the position picker).
  const siblings = useMemo(
    () =>
      form.skillId && form.skillId !== NEW_SKILL
        ? targetsOfSkill(targets, form.skillId).filter((t) => t.id !== target?.id)
        : [],
    [targets, form.skillId, target?.id],
  );
  // 1-based position of the edited target in its own skill (0 when moving skill).
  const currentPosition = useMemo(() => {
    if (!target || target.skillId !== form.skillId) return 0;
    return targetsOfSkill(targets, form.skillId).findIndex((t) => t.id === target.id) + 1;
  }, [target, targets, form.skillId]);

  const isNewSkill = form.skillId === NEW_SKILL;
  const errors = {
    fieldId: !form.fieldId ? "Vui lòng chọn lĩnh vực." : "",
    skillId: !form.skillId
      ? "Vui lòng chọn kỹ năng."
      : isNewSkill && !form.newSkillName.trim()
        ? "Vui lòng nhập tên kỹ năng mới."
        : "",
    name: !form.name.trim() ? "Vui lòng nhập tên mục tiêu." : "",
  };
  const isValid = !errors.fieldId && !errors.skillId && !errors.name;

  if (!show) return null;

  const update = (key: keyof typeof form, value: any) =>
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "fieldId") next.skillId = "";
      if (key === "fieldId" || key === "skillId") next.position = 0;
      return next;
    });

  const positionCount = siblings.length + 1;
  const chosenPosition = form.position || currentPosition || positionCount;

  /** Order value for `chosenPosition` among `siblings`; -1 when there is no gap left. */
  const orderForPosition = (): number => {
    if (chosenPosition >= positionCount) return nextOrder(siblings);
    const next = siblings[chosenPosition - 1];
    const prev = siblings[chosenPosition - 2];
    const nextOrd = next.order ?? 0;
    const lo = prev ? prev.order ?? 0 : nextOrd - ORDER_STEP;
    const mid = Math.floor((lo + nextOrd) / 2);
    return mid > lo && mid < nextOrd && mid >= 0 ? mid : -1;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (!isValid || saving || !user) return;
    setSaving(true);
    try {
      let skillIdToUse = form.skillId;
      if (isNewSkill) {
        const skill = await createSkill(user.id, {
          fieldId: form.fieldId,
          name: form.newSkillName,
          order: nextOrder(skillOptions),
        });
        skillIdToUse = skill.id;
      }

      const samePlace = isEdit && !isNewSkill && target?.skillId === skillIdToUse &&
        (!form.position || form.position === currentPosition);
      let order = isNewSkill ? ORDER_STEP : samePlace ? target!.order : orderForPosition();
      if (order < 0) {
        // No room between the neighbours: renumber the skill leaving a slot.
        const slot = chosenPosition - 1;
        const renumbered = siblings.map((t, i) => ({
          id: t.id,
          values: { order: (i + (i >= slot ? 2 : 1)) * ORDER_STEP },
        }));
        await updateBankDocs(user.id, "targets", renumbered);
        order = (slot + 1) * ORDER_STEP;
      }

      if (isEdit && target) {
        await updateBankDocs(user.id, "targets", [
          {
            id: target.id,
            values: {
              fieldId: form.fieldId,
              skillId: skillIdToUse,
              name: form.name.trim(),
              content: form.content.trim(),
              order,
            },
          },
        ]);
        handleToastSuccess("Đã cập nhật mục tiêu.");
      } else {
        await createTarget(user.id, {
          fieldId: form.fieldId,
          skillId: skillIdToUse,
          name: form.name,
          content: form.content,
          order,
        });
        handleToastSuccess("Đã thêm mục tiêu mới.");
      }
      onClose();
    } catch (err) {
      console.error(err);
      handleToastError(isEdit ? "Cập nhật mục tiêu thất bại!" : "Thêm mục tiêu thất bại!");
    } finally {
      setSaving(false);
    }
  };

  const close = () => {
    if (!saving) onClose();
  };

  return (
    <div className="ak-child-modal-overlay" role="presentation" onMouseDown={close}>
      <section
        className="ak-child-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ak-target-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="ak-child-modal-header">
          <button className="ak-child-back" type="button" onClick={close} aria-label="Quay lại" disabled={saving}>
            <i className="bi bi-chevron-left" />
          </button>
          <div className="ak-child-heading">
            <h2 id="ak-target-modal-title">{isEdit ? "Sửa mục tiêu" : "Thêm mục tiêu mới"}</h2>
            <p>Chọn lĩnh vực → kỹ năng, rồi nhập mục tiêu và cách thực hiện.</p>
          </div>
          <button className="ak-child-close" type="button" onClick={close} aria-label="Đóng" disabled={saving}>
            <i className="bi bi-x-lg" />
          </button>
        </header>

        <form id="ak-target-form" className="ak-child-form" onSubmit={handleSubmit}>
          <div className="ak-child-section">
          <div className="ak-child-form-grid">
            <div className="ak-child-field ak-child-field-full">
              <label htmlFor="tg-field">
                Lĩnh vực <strong>*</strong>
              </label>
              <div className={`ak-child-input ${submitted && errors.fieldId ? "error" : ""}`}>
                <i className="bi bi-grid" />
                <select
                  id="tg-field"
                  value={form.fieldId}
                  onChange={(e) => update("fieldId", e.target.value)}
                  disabled={saving}
                >
                  <option value="">-- Chọn lĩnh vực --</option>
                  {fieldOptions.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.order ? `${f.order}. ` : ""}
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              {submitted && errors.fieldId && <span className="ak-child-error">{errors.fieldId}</span>}
            </div>

            <div className="ak-child-field ak-child-field-full">
              <label htmlFor="tg-skill">
                Kỹ năng <strong>*</strong>
              </label>
              <div className={`ak-child-input ${submitted && errors.skillId ? "error" : ""}`}>
                <i className="bi bi-diagram-3" />
                <select
                  id="tg-skill"
                  value={form.skillId}
                  onChange={(e) => update("skillId", e.target.value)}
                  disabled={saving || !form.fieldId}
                >
                  <option value="">-- Chọn kỹ năng --</option>
                  {skillOptions.map((s, i) => (
                    <option key={s.id} value={s.id}>
                      {i + 1}. {s.name}
                    </option>
                  ))}
                  <option value={NEW_SKILL}>+ Tạo kỹ năng mới…</option>
                </select>
              </div>
              {isNewSkill && (
                <div
                  className={`ak-child-input ${submitted && errors.skillId ? "error" : ""}`}
                  style={{ marginTop: 8 }}
                >
                  <i className="bi bi-plus-lg" />
                  <input
                    type="text"
                    value={form.newSkillName}
                    onChange={(e) => update("newSkillName", e.target.value)}
                    placeholder="Tên kỹ năng mới (vd: Viết)"
                    maxLength={300}
                    disabled={saving}
                    autoFocus
                  />
                </div>
              )}
              {submitted && errors.skillId && <span className="ak-child-error">{errors.skillId}</span>}
            </div>

            <div className="ak-child-field ak-child-field-full">
              <label htmlFor="tg-name">
                Mục tiêu <strong>*</strong>
              </label>
              <div className="ak-child-textarea">
                <textarea
                  id="tg-name"
                  rows={3}
                  style={{ minHeight: 80, borderColor: submitted && errors.name ? "#e5484d" : undefined }}
                  value={form.name}
                  onChange={(e) => update("name", e.target.value)}
                  placeholder="Ví dụ: Tập viết các nét cơ bản"
                  maxLength={1000}
                  disabled={saving}
                />
              </div>
              {submitted && errors.name && <span className="ak-child-error">{errors.name}</span>}
            </div>

            <div className="ak-child-field ak-child-field-full">
              <label htmlFor="tg-content">Cách thực hiện</label>
              <div className="ak-child-textarea">
                <textarea
                  id="tg-content"
                  rows={5}
                  value={form.content}
                  onChange={(e) => update("content", e.target.value)}
                  placeholder="Cô làm mẫu… Bé thực hiện…"
                  maxLength={10000}
                  disabled={saving}
                />
              </div>
            </div>

            {!isNewSkill && form.skillId && (
              <div className="ak-child-field ak-child-field-full">
                <label htmlFor="tg-position">Vị trí trong kỹ năng</label>
                <div className="ak-child-input">
                  <i className="bi bi-sort-numeric-down" />
                  <select
                    id="tg-position"
                    value={chosenPosition}
                    onChange={(e) => update("position", Number(e.target.value))}
                    disabled={saving}
                  >
                    {Array.from({ length: positionCount }, (_, i) => i + 1).map((pos) => (
                      <option key={pos} value={pos}>
                        {pos === positionCount
                          ? `${pos} (cuối danh sách)`
                          : `${pos} — trước "${(siblings[pos - 1]?.name || "").slice(0, 50)}"`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>
          </div>
        </form>

        <footer className="ak-child-footer">
          <button type="button" className="ak-child-cancel" onClick={close} disabled={saving}>
            Đóng
          </button>
          <button type="submit" form="ak-target-form" className="ak-child-submit" disabled={saving}>
            {saving ? (
              <>
                <span className="ak-child-spinner" />
                Đang lưu...
              </>
            ) : (
              <>
                <i className={`bi ${isEdit ? "bi-floppy2" : "bi-plus-lg"}`} />
                {isEdit ? "Cập nhật" : "Thêm mới"}
              </>
            )}
          </button>
        </footer>
      </section>
    </div>
  );
}
