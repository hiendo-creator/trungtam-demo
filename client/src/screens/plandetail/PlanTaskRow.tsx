import { useState } from "react";
import { getRandomItem } from "./planDetailData";

export default function PlanTaskRow({
  item,
  index,
  info,
  targetMap,
  fieldMap,
  noteValue,
  canEditNote,
  onChangeNote,
}: any) {
  // `info` = describeRow(): snapshot names first, bank as fallback (bank v2).
  const targetName = info?.targetName ?? targetMap[item.targetId]?.name;
  const fieldName = info?.fieldName ?? fieldMap[targetMap[item.targetId]?.fieldId]?.name;
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="plan-task-row">
      <div className="plan-col index-col">{index + 1}</div>
      <div className="plan-col target-col">
        {info?.skillName && (
          <div style={{ fontSize: 12, fontWeight: 700, color: "#1a6fd1", marginBottom: 2 }}>
            {info.skillName}
          </div>
        )}
        {targetName}
      </div>
      <div className="plan-col field-col">
        <span className={`field-dot ${getRandomItem(item.targetId).fieldClass}`}>
          <i className={`bi ${getRandomItem(item.targetId).fieldIcon}`} />
        </span>
        <strong>{fieldName}</strong>
      </div>
      <div className="plan-col support-col">
        <button className={`support-select ${getRandomItem(item.intervention).supportClass}`}>
          <span className="support-light" />
          {item.intervention}
        </button>
      </div>
      <div className="plan-col content-col">
        <div className="content-box">{item.content}</div>
      </div>
      <div className="plan-col note-col">
        {canEditNote ? (
          <div className="plan-task-note-wrap">
            <textarea
              className={`plan-task-note-input ${expanded ? "is-expanded" : ""}`}
              rows={expanded ? 4 : 2}
              maxLength={2000}
              value={noteValue ?? ""}
              onChange={(e) => onChangeNote(item.id, e.target.value)}
              placeholder="Nhận xét (~100 ký tự)..."
            />
            <button
              type="button"
              className="plan-task-note-expand"
              onClick={() => setExpanded((v) => !v)}
              title={expanded ? "Thu gọn" : "Mở rộng"}
            >
              <i className={`bi ${expanded ? "bi-arrows-angle-contract" : "bi-arrows-angle-expand"}`} />
              {expanded ? "Thu gọn" : "Mở rộng"}
            </button>
          </div>
        ) : (
          <div className="content-box plan-task-note-readonly">
            {noteValue || <span style={{ color: "#94a3b8" }}>Chưa có nhận xét</span>}
          </div>
        )}
      </div>
    </div>
  );
}