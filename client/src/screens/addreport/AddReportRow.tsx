import { getRandomItem } from "./addReportData";
import ResultLevelSelect from "../progress/ResultLevelSelect";

export default function AddReportRow({ item, info, targetMap, fieldMap, onChangeTotal, onChangeResult, showMissing, onOpenAiModal }: any) {
  return (
    <div className="add-report-row">
      <div className="field-cell">
        <div className="goal-cell">
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span className={`field-dot ${getRandomItem(item.targetId).color}`}>
              <i className={`bi ${getRandomItem(item.targetId).icon}`} />
            </span>
            <strong>{info?.fieldName ?? fieldMap[targetMap[item.targetId]?.fieldId]?.name}</strong>
          </div>
          {info?.skillName && (
            <div style={{ fontSize: 12, fontWeight: 700, color: "#1a6fd1", margin: "4px 0 2px" }}>{info.skillName}</div>
          )}
          {info?.targetName ?? targetMap[item.targetId]?.name}
        </div>
      </div>

      <div className="summary-cell">
        <span>{item.content}</span>
      </div>
      <div className="support-cell">
        <button className={`support-select ${getRandomItem(item.intervention).supportType}`}>
          <span>
            <i />
            {item.intervention}
          </span>
        </button>
      </div>
      <div className="summary-cell">
        {/* textarea + AI button share a box so the button stays over the textarea */}
        <div style={{ position: "relative" }}>
        <textarea
          rows={4}
          placeholder="Nhập đánh giá kết quả thực hiện mục tiêu..."
          value={item.total || ""}
          onChange={(e) => onChangeTotal(item.id, e.target.value)}
        />
        <button
            type="button"
            className="btn-ai-summary"
            onClick={() => onOpenAiModal(item)}
          >
            <i className="bi bi-stars me-1" />
            Dùng AI
          </button>
        </div>
        <ResultLevelSelect
          value={item.resultLevel}
          onChange={(lv) => onChangeResult(item.id, lv)}
          missing={showMissing && !item.resultLevel}
        />
      </div>
    </div>
  );
}
