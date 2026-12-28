import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useBankIndex } from "../../constants/bankOrder";
import { buildProgress, levelScore, MonthProgress } from "../../constants/progress";
import {
  useChildStore,
  useReportStore,
  useTitleNavbarStore,
  useTotalPlanTaskStore,
  useTotalReportTaskStore,
  useUserStore,
} from "../../zustand";
import { COLOR_CURRENT, COLOR_PREVIOUS, RadarAxis, RadarChart, TrendLine } from "./ProgressCharts";
import { useResultLevelNames } from "./ResultLevelSelect";
import "./ProgressPage.css";

/**
 * Tiến bộ: per-field % reached by the child, per month (from BC "Kết quả đạt
 * được"), radar vs the previous month, field list with change, trend.
 * Visible to everyone who can open the child (teacher, manager, admin).
 */
export default function ProgressPage() {
  const { childId } = useParams();
  const storeChild = useChildStore((s) => s.child);
  const child = storeChild?.id === childId ? storeChild : null;
  const reports = useReportStore((s) => s.reports);
  const reportTasks = useTotalReportTaskStore((s) => s.totalReportTasks);
  const planTasks = useTotalPlanTaskStore((s) => s.totalPlanTasks);
  const setTitleNavbar = useTitleNavbarStore((s) => s.setTitleNavbar);
  const bankIndex = useBankIndex();
  const levelNames = useResultLevelNames();
  const user = useUserStore((s) => s.user);
  const canTeachChild = Boolean(
    user && child && (user.role === "admin" || (child.teacherIds || []).includes(user.id)),
  );

  const months = useMemo(
    () =>
      buildProgress(
        (reports || []).filter((r) => r.childId === childId),
        (reportTasks || []).filter((t) => t.childId === childId),
        (planTasks || []).filter((t) => t.childId === childId),
        bankIndex,
      ),
    [reports, reportTasks, planTasks, childId, bankIndex],
  );
  const scoredMonths = useMemo(() => months.filter((m) => m.scored > 0), [months]);

  const [pickedKey, setMonthKey] = useState<number | undefined>();
  const [openField, setOpenField] = useState<string | null>(null);
  // Picked month if it still has scores, else the latest month that has scores.
  const monthKey = scoredMonths.some((m) => m.key === pickedKey)
    ? pickedKey
    : scoredMonths[scoredMonths.length - 1]?.key;

  useEffect(() => {
    setTitleNavbar({
      title: "Tiến bộ của trẻ",
      subTitle: child ? `${child.fullName} · kết quả theo lĩnh vực, so sánh từng tháng` : "Kết quả theo lĩnh vực, so sánh từng tháng",
    });
  }, [child, setTitleNavbar]);

  const idx = scoredMonths.findIndex((m) => m.key === monthKey);
  const current: MonthProgress | undefined = scoredMonths[idx];
  const previous: MonthProgress | undefined = idx > 0 ? scoredMonths[idx - 1] : undefined;
  const unscoredReports = months.filter((m) => m.scored === 0).length;

  if (!scoredMonths.length) {
    return (
      <section className="pg-page">
        <div className="pg-empty">
          <i className="bi bi-graph-up-arrow" />
          <h3>Chưa có dữ liệu tiến bộ</h3>
          <p>
            Biểu đồ lấy từ mục <b>Kết quả đạt được</b> trong báo cáo tháng (BC): với mỗi mục tiêu, cô chọn mức trẻ
            đạt được — {levelNames[1]} (25%), {levelNames[2]} (50%), {levelNames[3]} (75%), {levelNames[4]} (100%).
          </p>
          {months.length > 0 && (
            <p className="pg-muted">
              Trẻ đã có {months.length} tháng báo cáo nhưng chưa chấm kết quả. Mở báo cáo đang chờ duyệt để chấm, hoặc
              chấm ở báo cáo tháng tới.
            </p>
          )}
          {canTeachChild && (
            <Link to="../addreport" className="pg-btn">
              <i className="bi bi-clipboard2-plus" /> Tạo báo cáo
            </Link>
          )}
        </div>
      </section>
    );
  }

  const prevByField = new Map((previous?.fields || []).map((f) => [f.fieldId, f]));
  const fieldLabel = (fieldId: string, name: string) => {
    const order = bankIndex.fieldById.get(fieldId)?.order;
    return order ? `${order}. ${name}` : name;
  };
  // Radar axes: fields scored this month or last month.
  const axisIds = new Set<string>();
  current!.fields.forEach((f) => f.score !== undefined && axisIds.add(f.fieldId));
  previous?.fields.forEach((f) => f.score !== undefined && axisIds.add(f.fieldId));
  const allFields = [...current!.fields, ...(previous?.fields || []).filter((f) => !current!.fields.some((c) => c.fieldId === f.fieldId))]
    .sort((a, b) => a.rank - b.rank);
  const axes: RadarAxis[] = allFields
    .filter((f) => axisIds.has(f.fieldId))
    .map((f) => ({
      id: f.fieldId,
      label: fieldLabel(f.fieldId, f.fieldName),
      current: current!.fields.find((c) => c.fieldId === f.fieldId)?.score,
      previous: prevByField.get(f.fieldId)?.score,
    }));

  const overallDelta =
    current!.overall !== undefined && previous?.overall !== undefined ? current!.overall - previous.overall : undefined;
  const up = axes.filter((a) => a.current !== undefined && a.previous !== undefined && a.current > a.previous).length;
  const down = axes.filter((a) => a.current !== undefined && a.previous !== undefined && a.current < a.previous).length;

  const deltaText = (d?: number) =>
    d === undefined ? "" : d > 0 ? `▲ ${d}` : d < 0 ? `▼ ${Math.abs(d)}` : "＝ 0";

  return (
    <section className="pg-page">
      {/* Month picker */}
      <div className="pg-toolbar">
        <div className="pg-month">
          <button type="button" onClick={() => setMonthKey(scoredMonths[idx - 1]?.key)} disabled={idx <= 0} aria-label="Tháng trước">
            <i className="bi bi-chevron-left" />
          </button>
          <strong>
            <i className="bi bi-calendar3" /> Tháng {current!.label}
          </strong>
          <button
            type="button"
            onClick={() => setMonthKey(scoredMonths[idx + 1]?.key)}
            disabled={idx >= scoredMonths.length - 1}
            aria-label="Tháng sau"
          >
            <i className="bi bi-chevron-right" />
          </button>
        </div>
        <span className={`pg-chip ${current!.approved ? "ok" : "wait"}`}>
          <i className={`bi ${current!.approved ? "bi-patch-check" : "bi-hourglass-split"}`} />
          {current!.approved ? "Báo cáo đã duyệt" : "Có báo cáo chờ duyệt"}
        </span>
        {previous && <span className="pg-muted">So sánh với tháng {previous.label}</span>}
      </div>

      {/* KPI row */}
      <div className="pg-kpis">
        <div className="pg-kpi">
          <span className="pg-kpi-label">Kết quả chung</span>
          <strong>{current!.overall ?? "–"}%</strong>
          {overallDelta !== undefined && (
            <em className={overallDelta > 0 ? "up" : overallDelta < 0 ? "down" : ""}>
              {deltaText(overallDelta)} điểm so với tháng {previous!.label}
            </em>
          )}
        </div>
        <div className="pg-kpi">
          <span className="pg-kpi-label">Mục tiêu đã chấm</span>
          <strong>
            {current!.scored}/{current!.total}
          </strong>
          <em>{current!.fields.filter((f) => f.score !== undefined).length} lĩnh vực</em>
        </div>
        <div className="pg-kpi">
          <span className="pg-kpi-label">So với tháng trước</span>
          {previous ? (
            <>
              <strong>
                <span className="up">▲ {up}</span> · <span className="down">▼ {down}</span>
              </strong>
              <em>lĩnh vực tiến bộ · giảm</em>
            </>
          ) : (
            <>
              <strong>–</strong>
              <em>Chưa có tháng trước để so sánh</em>
            </>
          )}
        </div>
      </div>

      <div className="pg-grid">
        <article className="pg-card">
          <header>
            <h3>Kết quả các lĩnh vực trong tháng</h3>
            <p>Mỗi trục là một lĩnh vực, càng xa tâm trẻ càng tự lập (100% = trẻ thực hiện độc lập).</p>
          </header>
          {axes.length >= 3 ? (
            <RadarChart axes={axes} currentLabel={current!.label} previousLabel={previous?.label} />
          ) : (
            <div className="pg-note">
              Cần ít nhất 3 lĩnh vực đã chấm để vẽ radar. Xem kết quả từng lĩnh vực ở bảng bên cạnh.
            </div>
          )}
        </article>

        <article className="pg-card">
          <header>
            <h3>Từng lĩnh vực</h3>
            <p>
              Thanh <span style={{ color: COLOR_CURRENT }}>xanh</span> = tháng {current!.label}
              {previous && (
                <>
                  , vạch <span style={{ color: COLOR_PREVIOUS }}>xám</span> = tháng {previous.label}
                </>
              )}
              . Bấm vào lĩnh vực để xem từng mục tiêu.
            </p>
          </header>
          <ul className="pg-meters">
            {allFields.map((f) => {
              const cur = current!.fields.find((c) => c.fieldId === f.fieldId);
              const prev = prevByField.get(f.fieldId);
              const d = cur?.score !== undefined && prev?.score !== undefined ? cur.score - prev.score : undefined;
              const open = openField === f.fieldId;
              return (
                <li key={f.fieldId} className={open ? "open" : ""}>
                  <button type="button" className="pg-meter" onClick={() => setOpenField(open ? null : f.fieldId)} aria-expanded={open}>
                    <span className="pg-meter-name">{fieldLabel(f.fieldId, f.fieldName)}</span>
                    <span className="pg-meter-track" aria-hidden>
                      {cur?.score !== undefined && <span className="pg-meter-fill" style={{ width: `${cur.score}%` }} />}
                      {prev?.score !== undefined && <span className="pg-meter-prev" style={{ left: `${prev.score}%` }} />}
                    </span>
                    <span className="pg-meter-value">{cur?.score !== undefined ? `${cur.score}%` : cur ? "chưa chấm" : "–"}</span>
                    <span className={`pg-meter-delta ${d === undefined ? "" : d > 0 ? "up" : d < 0 ? "down" : ""}`}>
                      {d !== undefined ? deltaText(d) : prev?.score !== undefined && !cur ? `tháng trước ${prev.score}%` : ""}
                    </span>
                    <i className={`bi bi-chevron-${open ? "up" : "down"}`} />
                  </button>
                  {open && (
                    <ul className="pg-targets">
                      {(cur?.targets || []).map((t) => (
                        <li key={t.id}>
                          <div>
                            {t.skillName && <small>{t.skillName}</small>}
                            <span>{t.targetName || "(mục tiêu không còn tên)"}</span>
                          </div>
                          <b className={t.level ? `lv lv-${t.level}` : "lv none"}>
                            {t.level ? `${levelScore(t.level)}% · ${levelNames[t.level]}` : "Chưa chấm"}
                          </b>
                        </li>
                      ))}
                      {!cur && <li className="pg-muted">Tháng {current!.label} không có mục tiêu thuộc lĩnh vực này.</li>}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </article>
      </div>

      {scoredMonths.length >= 2 && (
        <article className="pg-card">
          <header>
            <h3>Kết quả chung qua các tháng</h3>
            <p>Trung bình các lĩnh vực đã chấm. Bấm một điểm để xem tháng đó.</p>
          </header>
          <TrendLine
            points={scoredMonths.map((m) => ({ key: m.key, label: m.label, value: m.overall ?? 0 }))}
            activeKey={current!.key}
            onPick={setMonthKey}
          />
        </article>
      )}

      {unscoredReports > 0 && (
        <p className="pg-muted pg-foot">
          {unscoredReports} tháng báo cáo chưa chấm "Kết quả đạt được" nên không có trên biểu đồ.
        </p>
      )}
    </section>
  );
}
