import { FormEvent, useEffect, useState } from "react";
import { nextOrder, skillsOfField } from "../../../constants/bankOrder";
import { createSkill, updateBankDocs } from "../../../constants/bankWrites";
import { handleToastError, handleToastSuccess } from "../../../constants/handleToast";
import { SkillModel } from "../../../models";
import { useFieldStore, useSkillStore, useUserStore } from "../../../zustand";
import "../addTarget/AddTargetModal.css";

type Props = {
  show: boolean;
  onClose: () => void;
  fieldId: string;
  /** When set: rename this skill. */
  skill?: SkillModel | null;
};

/** Add a skill (kỹ năng) to a field, or rename one. Admin + teachers. */
export default function SkillModal({ show, onClose, fieldId, skill }: Props) {
  const user = useUserStore((s) => s.user);
  const field = useFieldStore((s) => s.fields.find((f) => f.id === fieldId));
  const skills = useSkillStore((s) => s.skills);
  const [name, setName] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!show) return;
    setName(skill?.name || "");
    setSubmitted(false);
  }, [show, skill]);

  if (!show) return null;

  const trimmed = name.trim();
  const duplicate = skillsOfField(skills, fieldId).some(
    (s) => s.id !== skill?.id && s.name.trim().toLowerCase() === trimmed.toLowerCase(),
  );
  const error = !trimmed
    ? "Vui lòng nhập tên kỹ năng."
    : duplicate
      ? "Lĩnh vực này đã có kỹ năng cùng tên."
      : "";

  const close = () => {
    if (!saving) onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (error || saving || !user) return;
    setSaving(true);
    try {
      if (skill) {
        await updateBankDocs(user.id, "skills", [{ id: skill.id, values: { name: trimmed } }]);
        handleToastSuccess("Đã đổi tên kỹ năng.");
      } else {
        await createSkill(user.id, {
          fieldId,
          name: trimmed,
          order: nextOrder(skillsOfField(skills, fieldId, true)),
        });
        handleToastSuccess("Đã thêm kỹ năng mới.");
      }
      onClose();
    } catch (err) {
      console.error(err);
      handleToastError(skill ? "Đổi tên kỹ năng thất bại!" : "Thêm kỹ năng thất bại!");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ak-child-modal-overlay" role="presentation" onMouseDown={close}>
      <section
        className="ak-child-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ak-skill-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
        style={{ maxWidth: 560 }}
      >
        <header className="ak-child-modal-header">
          <button className="ak-child-back" type="button" onClick={close} aria-label="Quay lại" disabled={saving}>
            <i className="bi bi-chevron-left" />
          </button>
          <div className="ak-child-heading">
            <h2 id="ak-skill-modal-title">{skill ? "Đổi tên kỹ năng" : "Thêm kỹ năng"}</h2>
            <p>
              Lĩnh vực: {field?.order ? `${field.order}. ` : ""}
              {field?.name}
            </p>
          </div>
          <button className="ak-child-close" type="button" onClick={close} aria-label="Đóng" disabled={saving}>
            <i className="bi bi-x-lg" />
          </button>
        </header>

        <form id="ak-skill-form" className="ak-child-form" onSubmit={handleSubmit}>
          <div className="ak-child-section">
            <div className="ak-child-form-grid">
              <div className="ak-child-field ak-child-field-full">
                <label htmlFor="sk-name">
                  Tên kỹ năng <strong>*</strong>
                </label>
                <div className={`ak-child-input ${submitted && error ? "error" : ""}`}>
                  <i className="bi bi-diagram-3" />
                  <input
                    id="sk-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ví dụ: Viết"
                    maxLength={300}
                    disabled={saving}
                    autoFocus
                  />
                </div>
                {submitted && error && <span className="ak-child-error">{error}</span>}
              </div>
            </div>
          </div>
        </form>

        <footer className="ak-child-footer">
          <button type="button" className="ak-child-cancel" onClick={close} disabled={saving}>
            Đóng
          </button>
          <button type="submit" form="ak-skill-form" className="ak-child-submit" disabled={saving}>
            {saving ? (
              <>
                <span className="ak-child-spinner" />
                Đang lưu...
              </>
            ) : (
              <>
                <i className={`bi ${skill ? "bi-floppy2" : "bi-plus-lg"}`} />
                {skill ? "Lưu" : "Thêm"}
              </>
            )}
          </button>
        </footer>
      </section>
    </div>
  );
}
