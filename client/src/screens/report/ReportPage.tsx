import { useEffect, useMemo, useState } from "react";
import ReportCard from "./ReportCard";
import { reports } from "./reportData";
import "./ReportPage.css";
import { Link } from "react-router-dom";
import {
  formatDateSearch,
  getTimeMs,
  getTimeValue,
} from "../../constants/info";
import { ReportModel } from "../../models";
import {
  useChildStore,
  useReportStore,
  useSelectNavbarStore,
  useTeacherStore,
  useTotalReportTaskStore,
  useUserStore,
} from "../../zustand";
import AddReportModal from "../modal/addReport/AddReportModal";
import { matchesSearch } from "../../constants/searchHelper";

export default function ReportPage() {
  const [keyword, setKeyword] = useState("");
  const [teacherFilter, setTeacherFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [showAddReport, setShowAddReport] = useState(false);
  const { user } = useUserStore();
  const { child } = useChildStore();
  const { reports } = useReportStore();
  const [reportNews, setReportNews] = useState<ReportModel[]>([]);
  const { setSelectNavbar } = useSelectNavbarStore();
  const { teachers } = useTeacherStore();
  const { totalReportTasks } = useTotalReportTaskStore();
  const isAdmin = user && user?.role === "admin";
  const canTeachChild = Boolean(
    user && (isAdmin || (child?.teacherIds || []).includes(user.id)),
  );

  const teacherMap = useMemo(() => {
    const map: any = {};
    teachers.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [teachers]);

  const newestPlan = useMemo(() => {
    if (!reports.length) return undefined;

    return reports.reduce((latest, current) =>
      getTimeMs(current.createAt) > getTimeMs(latest.createAt)
        ? current
        : latest,
    );
  }, [reports]);

  const reportTaskCounts = useMemo(() => {
    return totalReportTasks.reduce<Record<string, number>>((acc, item) => {
      acc[item.reportId] = (acc[item.reportId] ?? 0) + 1;
      return acc;
    }, {});
  }, [totalReportTasks]);

  useEffect(() => {
    if (reports) {
      const items = reports.filter((report) => report.status === "approved");
      setReportNews(items);
    }
  }, [reports]);

  const availableTeacherIds = useMemo(() => {
    const ids = Array.from(
      new Set(reportNews.map((r) => r.authorId).filter(Boolean)),
    );
    return ids.sort((a, b) =>
      (teacherMap[a]?.fullName || "").localeCompare(
        teacherMap[b]?.fullName || "",
        "vi",
      ),
    );
  }, [reportNews, teacherMap]);

  const availableMonths = useMemo(() => {
    return Array.from(
      new Set(reportNews.map((r) => (r.title || "").trim()).filter(Boolean)),
    ).sort((a, b) => b.localeCompare(a));
  }, [reportNews]);

  const filteredReports = useMemo(() => {
    return reportNews
      .filter((item: any) => {
        if (teacherFilter !== "all" && item.authorId !== teacherFilter) {
          return false;
        }
        if (monthFilter !== "all" && (item.title || "").trim() !== monthFilter) {
          return false;
        }
        if (!keyword.trim()) return true;

        const teacherName = teacherMap[item.authorId]?.fullName || "";
        const createdTime = formatDateSearch(item.createAt);
        const updatedTime = formatDateSearch(item.updateAt);

        const content = `${item.title ?? ""} ${teacherName} ${createdTime} ${updatedTime}`;
        return matchesSearch(content, keyword);
      })
      .sort((a: any, b: any) => {
        return getTimeValue(b.createAt) - getTimeValue(a.createAt);
      });
  }, [reportNews, keyword, teacherFilter, monthFilter, teacherMap]);

  return (
    <>
      <section className="toolbar" style={{ flexWrap: "wrap", gap: "14px" }}>
        <div className="search-box">
          <i className="bi bi-search" />
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tìm kiếm báo cáo..."
          />
        </div>

        <div className="filter-box">
          <i className="bi bi-person-check" />
          <select
            value={teacherFilter}
            onChange={(e) => setTeacherFilter(e.target.value)}
          >
            <option value="all">Tất cả giáo viên</option>
            {availableTeacherIds.map((tid) => (
              <option key={tid} value={tid}>
                Cô {teacherMap[tid]?.fullName || tid}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-box" style={{ width: "200px" }}>
          <i className="bi bi-calendar3" />
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
          >
            <option value="all">Tất cả tháng</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                Tháng {m}
              </option>
            ))}
          </select>
        </div>

        {canTeachChild && (
          <Link
            to="../addreport"
            className="create-btn"
            style={{ textDecoration: "none" }}
          >
            <i className="bi bi-plus-lg" />
            Tạo báo cáo mới
          </Link>
        )}
        {isAdmin && (
          <button className="target-add" onClick={() => setShowAddReport(true)}>
            <i className="bi bi-pencil" />
            Chỉnh sửa báo cáo
          </button>
        )}
      </section>

      <section className="report-grid">
        {filteredReports.map((item) => (
          <ReportCard
            key={item.id}
            item={item}
            teacherMap={teacherMap}
            newestPlan={newestPlan}
            total={reportTaskCounts[item.id] ?? 0}
          />
        ))}
      </section>

      <AddReportModal
        show={showAddReport}
        loading={false}
        onClose={() => setShowAddReport(false)}
      />
    </>
  );
}
