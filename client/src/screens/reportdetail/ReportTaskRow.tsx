import { getRandomItem } from "./reportDetailData";
import ResultLevelSelect from "../progress/ResultLevelSelect";

export default function ReportTaskRow({
  item,
  index,
  info,
  targetMap,
  fieldMap,
  planTaskMap,
  onChangeTotal, onChangeResult, isPending
}: any) {
  return (
    <div className="report-task-row">
      <div className="report-col index-col">{index + 1}</div>
      <div className="report-col target-col">
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <span className={`field-dot ${getRandomItem(item.targetId).fieldClass}`}>
            <i className={`bi ${getRandomItem(item.targetId).fieldIcon}`} />
          </span>
          <strong>{info?.fieldName ?? fieldMap[targetMap[item.targetId]?.fieldId]?.name}</strong>
        </div>
        {info?.skillName && (
          <div style={{ fontSize: 12, fontWeight: 700, color: "#1a6fd1", margin: "4px 0 2px" }}>{info.skillName}</div>
        )}
        {info?.targetName ?? targetMap[item.targetId]?.name}
      </div>

      <div className="report-col content-col">
        <div className="content-box">
          {planTaskMap[item.planTaskId]?.content}
        </div>
      </div>
      <div className="report-col support-col">
        <button className={`support-select ${getRandomItem(item.id).supportClass}`}>
          <span className="support-light" />
          {planTaskMap[item.planTaskId]?.intervention}
        </button>
      </div>
      <div className="report-col summary-cell">
        <textarea
          style={{ fieldSizing: "content" }}
          disabled={!isPending}
          rows={4}
          placeholder="Nhập đánh giá kết quả thực hiện mục tiêu..."
          value={item.content || ""}
          onChange={(e) => onChangeTotal(item.id, e.target.value)}
        />
        <ResultLevelSelect
          value={item.resultLevel}
          disabled={!isPending}
          onChange={(lv) => onChangeResult(item.id, lv)}
        />
      </div>
    </div>
  );
}
