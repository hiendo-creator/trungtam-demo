import { Link } from "react-router-dom";
import { getUIForBank, icon512 } from "../../constants/info";
import { useCartStore, useSkillStore, useTargetStore, useTitleNavbarStore } from "../../zustand";
import { useMemo } from "react";
import { FieldModel } from "../../models";

export default function BankCard({ item }: { item: FieldModel }) {
  const setTitleNavbar = useTitleNavbarStore((s) => s.setTitleNavbar);
  const targets = useTargetStore((s) => s.targets);
  const skills = useSkillStore((s) => s.skills);
  const carts = useCartStore((s) => s.carts);

  // Bank v2 counts: visible skills of the field and their visible targets.
  const { skillCount, targetCount } = useMemo(() => {
    const visibleSkillIds = new Set(
      skills.filter((s) => s.fieldId === item.id && !s.archived).map((s) => s.id),
    );
    const targetCount = targets.filter(
      (t) => t.fieldId === item.id && !t.archived && t.skillId && visibleSkillIds.has(t.skillId),
    ).length;
    return { skillCount: visibleSkillIds.size, targetCount };
  }, [skills, targets, item.id]);

  const selectedCount = useMemo(() => {
    return carts.filter((cart: any) => cart.fieldId === item.id).length;
  }, [carts, item.id]);

  const ui = getUIForBank(item.name, item.id);
  const title = `${item.order ? `${item.order}. ` : ""}${item.name}`;

  return (
    <Link
      to={`./${item.id}`}
      onClick={() =>
        setTitleNavbar({
          title,
          subTitle: ui.desc,
          icon: ui.icon,
        })
      }
      className={`bank-card card-${ui.color} ${selectedCount > 0 ? "has-selected" : ""}`}
    >
      <div className={`bank-illus illus-${ui.color}`}>
        <img src={ui.icon || icon512} alt="bank-icon" />
      </div>

      <div className="bank-card-main">
        <div className="bank-card-top">
          <h3>{title}</h3>
          {selectedCount > 0 && (
            <span className="bank-selected-pill">
              <i className="bi bi-check-circle-fill" /> {selectedCount}
            </span>
          )}
        </div>
        <p>{item.desc}</p>
        <div className="bank-card-footer">
          <span>
            {skillCount} kỹ năng · {targetCount} mục tiêu
          </span>
          <span className="bank-arrow">
            Chọn <i className="bi bi-chevron-right" />
          </span>
        </div>
      </div>
    </Link>
  );
}
