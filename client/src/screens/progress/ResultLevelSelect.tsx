import { useMemo } from "react";
import { levelScore, RESULT_LEVELS } from "../../constants/progress";
import { useInterventionStore } from "../../zustand";
import "./ResultLevelSelect.css";

const FALLBACK_NAMES: Record<number, string> = {
  1: "Hỗ trợ thể chất toàn phần",
  2: "Hỗ trợ thể chất 1 phần",
  3: "Hỗ trợ bằng cử chỉ kèm lời nói",
  4: "Hỗ trợ gợi nhắc bằng lời",
  5: "Trẻ thực hiện độc lập",
};

/** Support-level name for a result level (from `interventions`, fallback built in). */
export const useResultLevelNames = () => {
  const interventions = useInterventionStore((s) => s.interventions);
  return useMemo(() => {
    const names: Record<number, string> = { ...FALLBACK_NAMES };
    interventions.forEach((it) => {
      if (RESULT_LEVELS.includes(it.level as any) && it.name) names[it.level] = it.name;
    });
    return names;
  }, [interventions]);
};

type Props = {
  value?: number;
  onChange: (level: number | undefined) => void;
  disabled?: boolean;
  /** red outline when the BC is being sent without a result */
  missing?: boolean;
};

/** "Kết quả đạt được" picker of a BC row: the support level the child reached. */
export default function ResultLevelSelect({ value, onChange, disabled, missing }: Props) {
  const names = useResultLevelNames();
  return (
    <label className={`result-level-select ${missing ? "missing" : ""} ${value ? `lv-${value}` : ""}`}>
      <span>Kết quả đạt được</span>
      <select
        value={value ?? ""}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : undefined)}
      >
        <option value="">-- Chọn mức trẻ đạt được --</option>
        {RESULT_LEVELS.map((lv) => (
          <option key={lv} value={lv}>
            {levelScore(lv)}% · {names[lv]}
          </option>
        ))}
      </select>
    </label>
  );
}
