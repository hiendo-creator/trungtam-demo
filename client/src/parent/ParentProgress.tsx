import { useMemo, useState } from "react";
import { buildBankIndex } from "../constants/bankOrder";
import { buildProgress, levelScore } from "../constants/progress";
import { COLOR_CURRENT, COLOR_PREVIOUS, RadarAxis, RadarChart, TrendLine } from "../screens/progress/ProgressCharts";
import "../screens/progress/ProgressPage.css";
import { ParentPortalData } from "./parentApi";

/** Months of progress from the approved reports (same maths as the staff "Tiến bộ" tab). */
export function usePortalProgress(data: ParentPortalData) {
  return useMemo(() => {
    const index = buildBankIndex(data.fields as any, [], []);
    const reports = data.reports.map((r) => ({
      id: r.id,
      title: r.title,
      status: "approved",
      childId: data.child.id,
      createAt: r.createAt,
    }));
    const reportTasks = data.reports.flatMap((r) =>
      r.rows.map((row) => ({
        id: row.id,
        reportId: r.id,
        planTaskId: row.planTaskId,
        childId: data.child.id,
        targetName: row.targetName,
        skillName: row.skillName,
        fieldId: row.fieldId,
        resultLevel: row.resultLevel || undefined,
      })),
    );
    return buildProgress(reports as any, reportTasks as any, [], index);
  }, [data]);
}

export default function ParentProgress({ data, levelNames }: { data: ParentPortalData; levelNames: Record<number, string> }) {
  const months = usePortalProgress(data);
  const scored = months.filter((m) => m.scored > 0);
  const [picked, setPicked] = useState<number | undefined>();
  const [openField, setOpenField] = useState<string | null>(null);
  const key = scored.some((m) => m.key === picked) ? picked : scored[scored.length - 1]?.key;
  const idx = scored.findIndex((m) => m.key === key);
  const current = scored[idx];
  const previous = idx > 0 ? scored[idx - 1] : undefined;
  const orderOf = useMemo(() => new Map(data.fields.map((f) => [f.id, f.order])), [data.fields]);

  if (!current) {
    return (
      <div className="pp-empty">
        <i className="bi bi-graph-up-arrow" />
        <h3>Chưa có dữ liệu tiến bộ</h3>
        <p>
          Biểu đồ được vẽ từ báo cáo tháng đã duyệt, khi giáo viên chấm mức bé đạt được cho từng mục tiêu. Ba mẹ quay
          lại sau khi có báo cáo tháng nhé.
        </p>
      </div>
    );
  }

  const label = (id: string, name: string) => (orderOf.get(id) ? `${orderOf.get(id)}. ${name}` : name);
  const prevBy = new Map((previous?.fields || []).map((f) => [f.fieldId, f]));
  const axes: RadarAxis[] = current.fields
    .filter((f) => f.score !== undefined || prevBy.get(f.fieldId)?.score !== undefined)
    .map((f) => ({ id: f.fieldId, label: label(f.fieldId, f.fieldName), current: f.score, previous: prevBy.get(f.fieldId)?.score }));
  const delta =
    current.overall !== undefined && previous?.overall !== undefined ? current.overall - previous.overall : undefined;

  return (
    <div className="pp-progress pg-page">
      <div className="pg-toolbar">
        <div className="pg-month">
          <button type="button" onClick={() => setPicked(scored[idx - 1]?.key)} disabled={idx <= 0} aria-label="Tháng trước">
            <i className="bi bi-chevron-left" />
          </button>
          <strong>
            <i className="bi bi-calendar3" /> Tháng {current.label}
          </strong>
          <button
            type="button"
            onClick={() => setPicked(scored[idx + 1]?.key)}
            disabled={idx >= scored.length - 1}
            aria-label="Tháng sau"
          >
            <i className="bi bi-chevron-right" />
          </button>
        </div>
        {previous && <span className="pg-muted">So sánh với tháng {previous.label}</span>}
      </div>

      <div className="pg-kpis">
        <div className="pg-kpi">
          <span className="pg-kpi-label">Kết quả chung</span>
          <strong>{current.overall ?? "–"}%</strong>
          {delta !== undefined && (
            <em className={delta > 0 ? "up" : delta < 0 ? "down" : ""}>
              {delta > 0 ? `▲ ${delta}` : delta < 0 ? `▼ ${-delta}` : "＝ 0"} điểm so với tháng {previous!.label}
            </em>
          )}
        </div>
        <div className="pg-kpi">
          <span className="pg-kpi-label">Mục tiêu đã chấm</span>
          <strong>
            {current.scored}/{current.total}
          </strong>
          <em>{current.fields.filter((f) => f.score !== undefined).length} lĩnh vực</em>
        </div>
      </div>

      <article className="pg-card">
        <header>
          <h3>Kết quả các lĩnh vực</h3>
          <p>
            100% = bé tự làm được, không cần hỗ trợ. Màu <span style={{ color: COLOR_CURRENT }}>xanh</span> là tháng{" "}
            {current.label}
            {previous && (
              <>
                , nét <span style={{ color: COLOR_PREVIOUS }}>xám</span> là tháng {previous.label}
              </>
            )}
            .
          </p>
        </header>
        {axes.length >= 3 && <RadarChart axes={axes} currentLabel={current.label} previousLabel={previous?.label} />}
        <ul className="pg-meters">
          {current.fields.map((f) => {
            const prev = prevBy.get(f.fieldId);
            const open = openField === f.fieldId;
            return (
              <li key={f.fieldId} className={open ? "open" : ""}>
                <button type="button" className="pg-meter" onClick={() => setOpenField(open ? null : f.fieldId)} aria-expanded={open}>
                  <span className="pg-meter-name">{label(f.fieldId, f.fieldName)}</span>
                  <span className="pg-meter-track" aria-hidden>
                    {f.score !== undefined && <span className="pg-meter-fill" style={{ width: `${f.score}%` }} />}
                    {prev?.score !== undefined && <span className="pg-meter-prev" style={{ left: `${prev.score}%` }} />}
                  </span>
                  <span className="pg-meter-value">{f.score !== undefined ? `${f.score}%` : "chưa chấm"}</span>
                  <i className={`bi bi-chevron-${open ? "up" : "down"}`} />
                </button>
                {open && (
                  <ul className="pg-targets">
                    {f.targets.map((t) => (
                      <li key={t.id}>
                        <div>
                          {t.skillName && <small>{t.skillName}</small>}
                          <span>{t.targetName}</span>
                        </div>
                        <b className={t.level ? `lv lv-${t.level}` : "lv none"}>
                          {t.level ? `${levelScore(t.level)}% · ${levelNames[t.level] || ""}` : "Chưa chấm"}
                        </b>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </article>

      {scored.length >= 2 && (
        <article className="pg-card">
          <header>
            <h3>Kết quả chung qua các tháng</h3>
            <p>Bấm một điểm để xem tháng đó.</p>
          </header>
          <TrendLine
            points={scored.map((m) => ({ key: m.key, label: m.label, value: m.overall ?? 0 }))}
            activeKey={current.key}
            onPick={setPicked}
          />
        </article>
      )}
    </div>
  );
}
