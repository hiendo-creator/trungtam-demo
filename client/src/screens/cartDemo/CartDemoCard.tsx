import { useMemo, useState } from "react";
import { getToneTheme, getUIForBank } from "../../constants/info";
import { DEFAULT_INTERVENTIONS } from "../../constants/progress";
import { useInterventionStore } from "../../zustand";

const LEVEL_ICON: Record<number, string> = {
  1: "🟥",
  2: "🟧",
  3: "🟨",
  4: "🟦",
  5: "🟩",
};

export default function CartDemoCard({
  item,
  fieldMap,
  info,
  handleDeleteCart,
  handleSelectIntervention,
}: any) {
  const themes = getToneTheme(item?.id);
  const { interventions } = useInterventionStore();
  const [noteExpanded, setNoteExpanded] = useState(false);

  const filteredInterventions = useMemo(() => {
    const src = interventions.length >= 5 ? interventions : [...DEFAULT_INTERVENTIONS];
    return [...src].sort((a, b) => a.level - b.level);
  }, [interventions]);

  const noteVal = item.note || "";

  return (
    <article className={`cart-demo-card tone-${themes.name}`}>
      <button
        className="cart-demo-remove"
        type="button"
        aria-label="Xóa mục tiêu"
        onClick={() => handleDeleteCart(item.id)}
      >
        <i className="bi bi-trash3"></i>
      </button>

      <div className="cart-demo-card-head">
        <div className="cart-demo-avatar">
          <img
            src={getUIForBank(fieldMap[item.fieldId]?.name, item.fieldId)?.icon}
            alt="cart-demo-avatar-img"
          />
        </div>
        <h3>{fieldMap[item.fieldId]?.name}</h3>
      </div>

      <div className="cart-demo-section">
        <div className="cart-demo-label">
          {info?.skillName ? `Kỹ năng: ${info.skillName}` : "Mục tiêu"}
          {info?.isOld && (
            <span
              title="Mục tiêu này đã bị ẩn khỏi ngân hàng: kế hoạch đang có vẫn giữ được, nhưng không thêm được vào kế hoạch mới."
              style={{ marginLeft: 8, padding: "1px 8px", borderRadius: 999, background: "#fdecec", color: "#b42318", fontSize: 11, fontWeight: 700 }}
            >
              Mục tiêu cũ
            </span>
          )}
        </div>
        <p style={{ textAlign: "justify", whiteSpace: "pre-line" }}>{item.name}</p>
        {item.example && <small>{item.example}</small>}
      </div>

      <div className="cart-demo-section support-wrap">
        <div className="cart-demo-label">Mức độ hỗ trợ</div>
        <select
          value={item.intervention}
          onChange={(e) =>
            handleSelectIntervention(item.id, {
              ...item,
              intervention: e.target.value,
            })
          }
          className="support-select"
        >
          <option value="">Chọn mức độ</option>
          {filteredInterventions.map((_) => (
            <option value={_.name} key={_.id || _.level}>
              {LEVEL_ICON[_.level] || "🟩"} {_.name}
            </option>
          ))}
        </select>
      </div>

      <div className="cart-demo-section cart-card-note">
        <div className="cart-card-note-head">
          <span className="cart-demo-label" style={{ marginBottom: 0 }}>Nhận xét</span>
          <button
            type="button"
            className="cart-card-note-expand"
            onClick={() => setNoteExpanded((v) => !v)}
          >
            {noteExpanded ? "Thu gọn" : "Mở rộng"}
          </button>
        </div>
        <textarea
          className={`cart-card-note-input ${noteExpanded ? "is-expanded" : ""}`}
          rows={noteExpanded ? 4 : 2}
          maxLength={2000}
          value={noteVal}
          onChange={(e) =>
            handleSelectIntervention(item.id, {
              ...item,
              note: e.target.value,
            })
          }
          placeholder="Nhận xét ngắn (~100 ký tự)..."
        />
      </div>
    </article>
  );
}
