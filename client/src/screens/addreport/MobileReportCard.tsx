import { getRandomItem } from "./addReportData";
import ResultLevelSelect from "../progress/ResultLevelSelect";

export default function MobileReportCard({
  item,
  index,
  info,
  targetMap,
  fieldMap,
  onChangeTotal,
  onChangeResult,
  showMissing,
  onOpenAiModal,
}: any) {
  return (
    <article className="mobile-report-card">
      <div className="mobile-card-head">
        <div className="field-cell">
          <span className={`field-dot ${getRandomItem(item.targetId).color}`}>
            <i className={`bi ${getRandomItem(item.targetId).icon}`} />
          </span>
          <strong>{info?.fieldName ?? fieldMap[targetMap[item.targetId]?.fieldId]?.name}</strong>
        </div>
        <b>{index + 1}</b>
      </div>
      <label>{info?.skillName ? `Mục tiêu · ${info.skillName}` : "Mục tiêu"}</label>
      <p>{info?.targetName ?? targetMap[item.targetId]?.name}</p>
      <label>Chiến lược</label>
      <span>{item.content}</span>
      <label>Mức độ hỗ trợ</label>
      <button className={`support-select ${getRandomItem(item.intervention).supportType}`}>
        <span>
          <i />
          {item.intervention}
        </span>
      </button>
      <label>Tổng kết</label>
      <div style={{position: "relative"}}>
        <textarea
          rows={6}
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
    </article>
  );
}
