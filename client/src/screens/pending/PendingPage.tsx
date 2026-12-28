import { useEffect, useMemo, useState } from "react";
import PendingCard from "./PendingCard";
import "./PendingPage.css";
import { usePlanStore, useReportStore, useSelectNavbarStore, useTeacherStore } from "../../zustand";
import { formatDateSearch } from "../../constants/info";
import { matchesSearch } from "../../constants/searchHelper";
import { PlanModel, ReportModel } from "../../models";

export default function PendingPage() {
  const [keyword, setKeyword] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [teacherFilter, setTeacherFilter] = useState("all");
  const { plans } = usePlanStore();
  const { reports } = useReportStore();
  const [plansPending, setPlansPending] = useState<PlanModel[]>([]);
  const [reportsPending, setReportsPending] = useState<ReportModel[]>([]);
  const { teachers } = useTeacherStore();
  const { setSelectNavbar } = useSelectNavbarStore();

  const teacherMap = useMemo(() => {
    const map: any = {};
    teachers.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [teachers]);

  useEffect(() => {
    if (plans) {
      const items = plans.filter((plan) => plan.status === "pending");
      setPlansPending(items);
    }
  }, [plans]);

  useEffect(() => {
    if (reports) {
      const items = reports.filter((report) => report.status === "pending");
      setReportsPending(items);
    }
  }, [reports]);

  const allPending = useMemo(
    () => (plansPending as any[]).concat(reportsPending as any[]),
    [plansPending, reportsPending],
  );

  const availableTeacherIds = useMemo(() => {
    const ids = Array.from(
      new Set(allPending.map((item) => item.authorId).filter(Boolean)),
    );
    return ids.sort((a, b) =>
      (teacherMap[a]?.fullName || "").localeCompare(
        teacherMap[b]?.fullName || "",
        "vi",
      ),
    );
  }, [allPending, teacherMap]);

  const filteredItems = useMemo(() => {
    return allPending.filter((item: any) => {
      if (typeFilter !== "all" && item.type !== typeFilter) {
        return false;
      }
      if (teacherFilter !== "all" && item.authorId !== teacherFilter) {
        return false;
      }
      if (!keyword.trim()) return true;

      const teacherName = teacherMap[item.authorId]?.fullName || "";
      const createdTime = formatDateSearch(item.createAt);
      const updatedTime = formatDateSearch(item.updateAt);

      const content = `${item.title ?? ""} ${item.id ?? ""} ${teacherName} ${createdTime} ${updatedTime}`;
      return matchesSearch(content, keyword);
    });
  }, [allPending, keyword, typeFilter, teacherFilter, teacherMap]);

  return (
    <>
      <section
        className="toolbar"
        style={{ flexWrap: "wrap", gap: "14px", marginBottom: "24px" }}
      >
        <div className="search-box">
          <i className="bi bi-search" />
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tìm kế hoạch / báo cáo chờ duyệt..."
          />
        </div>

        <div className="filter-box" style={{ width: "210px" }}>
          <i className="bi bi-funnel" />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="all">Tất cả loại ({allPending.length})</option>
            <option value="KH">Kế hoạch ({plansPending.length})</option>
            <option value="BC">Báo cáo ({reportsPending.length})</option>
          </select>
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
      </section>

      <section className="pending-grid">
        {filteredItems.map((item) => (
          <PendingCard key={item.id} item={item} teacherMap={teacherMap} />
        ))}
      </section>

      <div className="pending-note">
        <span>
          <i className="bi bi-info-lg" />
        </span>
        <p>
          Sau khi được duyệt, kế hoạch và báo cáo sẽ được lưu trữ và hiển thị
          trong danh sách chính thức.
        </p>
      </div>
    </>
  );
}
