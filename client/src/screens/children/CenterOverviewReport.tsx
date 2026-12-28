import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getCurrentMonth,
  getNextMonth,
  getPreviousMonth,
  getRandomAvatar,
} from "../../constants/info";
import { compareVietnameseName } from "../../constants/searchHelper";
import { ChildrenModel, PlanModel, ReportModel, UserModel } from "../../models";
import "./CenterOverviewReport.css";

type DonutSegment = {
  label: string;
  value: number;
  color: string;
};

function DonutChart({
  total,
  centerLabel,
  segments,
}: {
  total: number;
  centerLabel: string;
  segments: DonutSegment[];
}) {
  const size = 168;
  const stroke = 22;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  const safeTotal = total > 0 ? total : 1;
  let offsetAcc = 0;

  return (
    <div className="co-donut-wrap">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#edf3fb"
          strokeWidth={stroke}
        />
        {total > 0 &&
          segments.map((seg) => {
            if (seg.value <= 0) return null;
            const ratio = seg.value / safeTotal;
            const dash = ratio * circumference;
            const currentOffset = offsetAcc;
            offsetAcc += dash;
            return (
              <circle
                key={seg.label}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={stroke}
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-currentOffset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
          })}
      </svg>
      <div className="co-donut-center">
        <strong>{total}</strong>
        <span>{centerLabel}</span>
      </div>
    </div>
  );
}

type Props = {
  childrenList: ChildrenModel[];
  plans: PlanModel[];
  reports: ReportModel[];
  teachers: UserModel[];
  teacherMap: Record<string, UserModel>;
  onJumpToChildren: (opts?: { status?: string; pendingOnly?: boolean }) => void;
};

export default function CenterOverviewReport({
  childrenList,
  plans,
  reports,
  teachers,
  teacherMap,
  onJumpToChildren,
}: Props) {
  const navigate = useNavigate();

  const availableMonths = useMemo(() => {
    const set = new Set<string>([
      getCurrentMonth(),
      getPreviousMonth(),
      getNextMonth(),
    ]);
    plans.forEach((p) => {
      if (p.title?.trim()) set.add(p.title.trim());
    });
    return Array.from(set).sort((a, b) => {
      const [ma, ya] = a.split("/").map(Number);
      const [mb, yb] = b.split("/").map(Number);
      if (ya !== yb) return (yb || 0) - (ya || 0);
      return (mb || 0) - (ma || 0);
    });
  }, [plans]);

  const defaultMonth = useMemo(() => {
    const cur = getCurrentMonth();
    const curHasPlans = plans.some((p) => p.title?.trim() === cur);
    if (curHasPlans) return cur;
    const latestWithPlans = availableMonths.find((m) =>
      plans.some((p) => p.title?.trim() === m),
    );
    return latestWithPlans || cur;
  }, [plans, availableMonths]);

  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const activeMonth = selectedMonth || defaultMonth;
  const [detailTab, setDetailTab] = useState<"missing" | "pending" | "teachers">(
    "missing",
  );

  const childMap = useMemo(() => {
    const map: Record<string, ChildrenModel> = {};
    childrenList.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [childrenList]);

  const stats = useMemo(() => {
    const totalChildren = childrenList.length;
    const studyingChildren = childrenList.filter(
      (c) => (c.status || "studying") === "studying",
    );
    const pausedChildren = childrenList.filter((c) => c.status === "paused");

    const monthPlans = plans.filter((p) => p.title?.trim() === activeMonth);
    const monthPlansApproved = monthPlans.filter((p) => p.status === "approved");
    const monthPlansPending = monthPlans.filter((p) => p.status === "pending");

    const childHasMonthPlan = new Set(monthPlans.map((p) => p.childId));
    const childHasApprovedMonthPlan = new Set(
      monthPlansApproved.map((p) => p.childId),
    );
    const childHasPendingMonthPlan = new Set(
      monthPlansPending
        .map((p) => p.childId)
        .filter((cid) => !childHasApprovedMonthPlan.has(cid)),
    );

    const missingPlanChildren = studyingChildren
      .filter((c) => !childHasMonthPlan.has(c.id))
      .sort((a, b) => compareVietnameseName(a.fullName, b.fullName));

    const studyingApprovedCount = studyingChildren.filter((c) =>
      childHasApprovedMonthPlan.has(c.id),
    ).length;
    const studyingPendingCount = studyingChildren.filter((c) =>
      childHasPendingMonthPlan.has(c.id),
    ).length;

    const allPendingItems = [
      ...plans
        .filter((p) => p.status === "pending")
        .map((p) => ({ ...p, docKind: "Kế hoạch" })),
      ...reports
        .filter((r) => r.status === "pending")
        .map((r) => ({ ...r, docKind: "Báo cáo" })),
    ];

    const monthPlanCountByMonth: Record<string, number> = {};
    plans.forEach((p) => {
      const m = p.title?.trim();
      if (m) monthPlanCountByMonth[m] = (monthPlanCountByMonth[m] || 0) + 1;
    });

    const teacherProgress = teachers
      .filter((t) => t.role !== "admin")
      .map((t) => {
        const myActive = studyingChildren.filter((c) =>
          (c.teacherIds || []).includes(t.id),
        );
        const submitted = myActive.filter((c) =>
          childHasMonthPlan.has(c.id),
        ).length;
        const missing = myActive.length - submitted;
        const pendingCount = allPendingItems.filter(
          (item) =>
            item.authorId === t.id ||
            (childMap[item.childId]?.managerIds || []).includes(t.id),
        ).length;
        return {
          teacher: t,
          activeCount: myActive.length,
          submitted,
          missing,
          pendingCount,
        };
      })
      .sort((a, b) => compareVietnameseName(a.teacher.fullName, b.teacher.fullName));

    return {
      totalChildren,
      studyingCount: studyingChildren.length,
      pausedCount: pausedChildren.length,
      monthPlansTotal: monthPlans.length,
      monthPlansApprovedCount: monthPlansApproved.length,
      monthPlansPendingCount: monthPlansPending.length,
      studyingApprovedCount,
      studyingPendingCount,
      missingPlanChildren,
      allPendingItems,
      monthPlanCountByMonth,
      teacherProgress,
    };
  }, [childrenList, plans, reports, teachers, activeMonth, childMap]);

  const pct = (part: number, whole: number) =>
    whole > 0 ? Math.round((part / whole) * 100) : 0;

  return (
    <section className="co-wrapper">
      <div className="co-header-bar">
        <div>
          <h2>
            <i className="bi bi-pie-chart-fill" /> Tổng quan trung tâm
          </h2>
          <p>
            Theo dõi số lượng trẻ theo trạng thái và tiến độ lập / duyệt kế hoạch can thiệp
          </p>
        </div>

        <div className="co-month-picker">
          <label htmlFor="co-month-select">
            <i className="bi bi-calendar3" /> Tháng báo cáo:
          </label>
          <select
            id="co-month-select"
            value={activeMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
          >
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                Tháng {m} ({stats.monthPlanCountByMonth[m] || 0} KH)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="co-kpi-grid">
        <button
          type="button"
          className="co-kpi-card blue"
          onClick={() => onJumpToChildren({ status: "" })}
        >
          <div className="co-kpi-icon">
            <i className="bi bi-people-fill" />
          </div>
          <div className="co-kpi-info">
            <span>Tổng trẻ toàn trung tâm</span>
            <strong>{stats.totalChildren} trẻ</strong>
            <small>
              {stats.studyingCount} đang can thiệp · {stats.pausedCount} tạm ngưng
            </small>
          </div>
        </button>

        <button
          type="button"
          className="co-kpi-card orange"
          onClick={() => setDetailTab("missing")}
        >
          <div className="co-kpi-icon">
            <i className="bi bi-exclamation-circle-fill" />
          </div>
          <div className="co-kpi-info">
            <span>Chưa có KH tháng {activeMonth}</span>
            <strong>{stats.missingPlanChildren.length} trẻ</strong>
            <small>
              Trong số {stats.studyingCount} trẻ đang can thiệp
            </small>
          </div>
        </button>

        <button
          type="button"
          className="co-kpi-card green"
          onClick={() => onJumpToChildren({ status: "studying" })}
        >
          <div className="co-kpi-icon">
            <i className="bi bi-send-check-fill" />
          </div>
          <div className="co-kpi-info">
            <span>KH đã gửi tháng {activeMonth}</span>
            <strong>{stats.monthPlansTotal} kế hoạch</strong>
            <small>
              {stats.monthPlansApprovedCount} đã duyệt · {stats.monthPlansPendingCount} chờ duyệt
            </small>
          </div>
        </button>

        <button
          type="button"
          className="co-kpi-card red"
          onClick={() => setDetailTab("pending")}
        >
          <div className="co-kpi-icon">
            <i className="bi bi-hourglass-split" />
          </div>
          <div className="co-kpi-info">
            <span>Tổng hồ sơ chưa duyệt</span>
            <strong>{stats.allPendingItems.length} hồ sơ</strong>
            <small>Gửi tới Giáo viên quản lý duyệt</small>
          </div>
        </button>
      </div>

      {/* 2 Donut Charts */}
      <div className="co-charts-grid">
        <div className="co-chart-card">
          <div className="co-chart-head">
            <h3>Trạng thái trẻ toàn trung tâm</h3>
            <span className="co-chart-sub">
              {stats.totalChildren} trẻ ({stats.studyingCount} đang can thiệp, {stats.pausedCount} tạm ngưng)
            </span>
          </div>

          <div className="co-chart-content">
            <DonutChart
              total={stats.totalChildren}
              centerLabel="Tổng số trẻ"
              segments={[
                {
                  label: "Đang can thiệp",
                  value: stats.studyingCount,
                  color: "#22c55e",
                },
                {
                  label: "Tạm ngưng",
                  value: stats.pausedCount,
                  color: "#f43f5e",
                },
              ]}
            />

            <div className="co-legend">
              <button
                type="button"
                className="co-legend-item"
                onClick={() => onJumpToChildren({ status: "studying" })}
              >
                <i className="co-dot" style={{ background: "#22c55e" }} />
                <div>
                  <strong>Đang can thiệp</strong>
                  <span>
                    {stats.studyingCount} trẻ ({pct(stats.studyingCount, stats.totalChildren)}%)
                  </span>
                </div>
                <i className="bi bi-chevron-right co-legend-arrow" />
              </button>

              <button
                type="button"
                className="co-legend-item"
                onClick={() => onJumpToChildren({ status: "paused" })}
              >
                <i className="co-dot" style={{ background: "#f43f5e" }} />
                <div>
                  <strong>Tạm ngưng</strong>
                  <span>
                    {stats.pausedCount} trẻ ({pct(stats.pausedCount, stats.totalChildren)}%)
                  </span>
                </div>
                <i className="bi bi-chevron-right co-legend-arrow" />
              </button>
            </div>
          </div>
        </div>

        <div className="co-chart-card">
          <div className="co-chart-head">
            <h3>Kế hoạch can thiệp tháng {activeMonth}</h3>
            <span className="co-chart-sub">
              Tính trên {stats.studyingCount} trẻ đang can thiệp
            </span>
          </div>

          <div className="co-chart-content">
            <DonutChart
              total={stats.studyingCount}
              centerLabel="Đang can thiệp"
              segments={[
                {
                  label: "Đã duyệt",
                  value: stats.studyingApprovedCount,
                  color: "#0058B0",
                },
                {
                  label: "Chờ duyệt",
                  value: stats.studyingPendingCount,
                  color: "#f59e0b",
                },
                {
                  label: "Chưa có KH",
                  value: stats.missingPlanChildren.length,
                  color: "#e2e8f0",
                },
              ]}
            />

            <div className="co-legend">
              <div className="co-legend-item static">
                <i className="co-dot" style={{ background: "#0058B0" }} />
                <div>
                  <strong>Đã gửi &amp; đã duyệt</strong>
                  <span>
                    {stats.studyingApprovedCount} trẻ ({pct(stats.studyingApprovedCount, stats.studyingCount)}%)
                  </span>
                </div>
              </div>

              <button
                type="button"
                className="co-legend-item"
                onClick={() => setDetailTab("pending")}
              >
                <i className="co-dot" style={{ background: "#f59e0b" }} />
                <div>
                  <strong>Đã gửi · Chưa duyệt</strong>
                  <span>
                    {stats.studyingPendingCount} trẻ ({pct(stats.studyingPendingCount, stats.studyingCount)}%)
                  </span>
                </div>
                <i className="bi bi-chevron-right co-legend-arrow" />
              </button>

              <button
                type="button"
                className="co-legend-item"
                onClick={() => setDetailTab("missing")}
              >
                <i className="co-dot" style={{ background: "#cbd5e1" }} />
                <div>
                  <strong>Chưa có kế hoạch</strong>
                  <span>
                    {stats.missingPlanChildren.length} trẻ ({pct(stats.missingPlanChildren.length, stats.studyingCount)}%)
                  </span>
                </div>
                <i className="bi bi-chevron-right co-legend-arrow" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Detail Tabs */}
      <div className="co-detail-card">
        <div className="co-detail-tabs">
          <button
            type="button"
            className={detailTab === "missing" ? "active" : ""}
            onClick={() => setDetailTab("missing")}
          >
            <i className="bi bi-exclamation-triangle" />
            Trẻ chưa có KH tháng {activeMonth} ({stats.missingPlanChildren.length})
          </button>
          <button
            type="button"
            className={detailTab === "pending" ? "active" : ""}
            onClick={() => setDetailTab("pending")}
          >
            <i className="bi bi-clock-history" />
            Đang chờ duyệt ({stats.allPendingItems.length})
          </button>
          <button
            type="button"
            className={detailTab === "teachers" ? "active" : ""}
            onClick={() => setDetailTab("teachers")}
          >
            <i className="bi bi-person-badge" />
            Tiến độ theo Giáo viên ({stats.teacherProgress.length})
          </button>
        </div>

        <div className="co-detail-body">
          {detailTab === "missing" &&
            (stats.missingPlanChildren.length === 0 ? (
              <div className="co-empty">
                ✅ Tất cả trẻ đang can thiệp đều đã có kế hoạch tháng {activeMonth}!
              </div>
            ) : (
              <div className="co-mini-list">
                {stats.missingPlanChildren.map((child, idx) => {
                  const gvNames = (child.teacherIds || [])
                    .map((id) => teacherMap[id])
                    .filter((t) => t && t.role !== "admin")
                    .map((t) => `Cô ${t.shortName || t.fullName}`);
                  const mgrNames = (child.managerIds || [])
                    .map((id) => teacherMap[id])
                    .filter(Boolean)
                    .map((t) => `QL: ${t.shortName || t.fullName}`);
                  return (
                    <button
                      type="button"
                      key={child.id}
                      className="co-mini-row"
                      onClick={() => navigate(`/home/${child.id}/general`)}
                    >
                      <span className="co-mini-idx">{idx + 1}</span>
                      <img
                        src={child.avatar || getRandomAvatar(child.id).icon}
                        alt={child.fullName}
                      />
                      <div className="co-mini-main">
                        <strong>{child.fullName}</strong>
                        <span>
                          {gvNames.join(", ") || "Chưa gán GV"}
                          {mgrNames.length > 0 ? ` · ${mgrNames.join(", ")}` : ""}
                        </span>
                      </div>
                      <span className="co-mini-badge warn">Chưa có KH</span>
                    </button>
                  );
                })}
              </div>
            ))}

          {detailTab === "pending" &&
            (stats.allPendingItems.length === 0 ? (
              <div className="co-empty">
                ✅ Hiện không có kế hoạch hay báo cáo nào đang chờ duyệt.
              </div>
            ) : (
              <div className="co-mini-list">
                {stats.allPendingItems.map((item: any, idx) => {
                  const child = childMap[item.childId];
                  const author = teacherMap[item.authorId];
                  const managers = (child?.managerIds || item.managerIds || [])
                    .map((id: string) => teacherMap[id]?.fullName)
                    .filter(Boolean);
                  return (
                    <button
                      type="button"
                      key={item.id}
                      className="co-mini-row"
                      onClick={() => navigate(`/home/${item.childId}/pending`)}
                    >
                      <span className="co-mini-idx">{idx + 1}</span>
                      <img
                        src={child?.avatar || getRandomAvatar(child?.id).icon}
                        alt={child?.fullName || "child"}
                      />
                      <div className="co-mini-main">
                        <strong>
                          [{item.docKind} {item.title}] {child?.fullName || "Không rõ"}
                        </strong>
                        <span>
                          GV gửi: {author?.fullName || "Không rõ"}
                          {managers.length > 0
                            ? ` · GV quản lý duyệt: ${managers.join(", ")}`
                            : " · Chưa gán GV quản lý"}
                        </span>
                      </div>
                      <span className="co-mini-badge pending">Chờ duyệt</span>
                    </button>
                  );
                })}
              </div>
            ))}

          {detailTab === "teachers" && (
            <div className="co-mini-list">
              {stats.teacherProgress.map((row, idx) => (
                <div key={row.teacher.id} className="co-mini-row static">
                  <span className="co-mini-idx">{idx + 1}</span>
                  <img
                    src={row.teacher.avatar || getRandomAvatar(row.teacher.id).icon}
                    alt={row.teacher.fullName}
                  />
                  <div className="co-mini-main">
                    <strong>Cô {row.teacher.fullName}</strong>
                    <span>
                      Phụ trách: {row.activeCount} trẻ đang học · Đã gửi tháng{" "}
                      {activeMonth}: {row.submitted}/{row.activeCount}
                    </span>
                  </div>
                  <span
                    className={`co-mini-badge ${row.missing > 0 ? "warn" : "ok"}`}
                  >
                    {row.missing > 0 ? `Thiếu ${row.missing} KH` : "Đủ KH"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
