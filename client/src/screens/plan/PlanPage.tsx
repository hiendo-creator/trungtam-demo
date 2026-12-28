import { useEffect, useMemo, useState } from "react";
import {
  formatDateSearch,
  getTimeMs,
  getTimeValue,
} from "../../constants/info";
import { PlanModel } from "../../models";
import {
  useCartEditStore,
  useChildStore,
  usePlanStore,
  usePlanTaskStore,
  useSelectNavbarStore,
  useTeacherStore,
  useTitleNavbarStore,
  useTotalPlanTaskStore,
  useUserStore,
} from "../../zustand";
import PlanCard from "./PlanCard";
// .target-add (toolbar button) is styled in TargetPage.css, a separate lazy chunk.
import "../target/TargetPage.css";
import "./PlanPage.css";
import { Link } from "react-router-dom";
import AddPlanModal from "../modal/addPlan/AddPlanModal";
import { matchesSearch } from "../../constants/searchHelper";

export default function PlanPage() {
  const [keyword, setKeyword] = useState("");
  const [teacherFilter, setTeacherFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const { setSelectNavbar } = useSelectNavbarStore();
  const { setTitleNavbar } = useTitleNavbarStore();
  const [showAddPlan, setShowAddPlan] = useState(false);
  const { user } = useUserStore();
  const { child } = useChildStore();
  const { plans } = usePlanStore();
  const [planNews, setPlanNews] = useState<PlanModel[]>([]);
  const { teachers } = useTeacherStore();
  const { totalPlanTasks } = useTotalPlanTaskStore();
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

  const planTaskCounts = useMemo(() => {
    return totalPlanTasks.reduce<Record<string, number>>((acc, item) => {
      acc[item.planId] = (acc[item.planId] ?? 0) + 1;
      return acc;
    }, {});
  }, [totalPlanTasks]);

  useEffect(() => {
    if (plans) {
      const items = plans.filter((plan) => plan.status === "approved");
      setPlanNews(items);
    }
  }, [plans]);

  const availableTeacherIds = useMemo(() => {
    const ids = Array.from(
      new Set(planNews.map((p) => p.authorId).filter(Boolean)),
    );
    return ids.sort((a, b) =>
      (teacherMap[a]?.fullName || "").localeCompare(
        teacherMap[b]?.fullName || "",
        "vi",
      ),
    );
  }, [planNews, teacherMap]);

  const availableMonths = useMemo(() => {
    return Array.from(
      new Set(planNews.map((p) => (p.title || "").trim()).filter(Boolean)),
    ).sort((a, b) => b.localeCompare(a));
  }, [planNews]);

  const newestPlan = useMemo(() => {
    if (!plans.length) return undefined;

    return plans.reduce((latest, current) =>
      getTimeMs(current.createAt) > getTimeMs(latest.createAt)
        ? current
        : latest,
    );
  }, [plans]);

  const filteredPlans = useMemo(() => {
    return planNews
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
  }, [planNews, keyword, teacherFilter, monthFilter, teacherMap]);

  return (
    <>
      <section className="toolbar" style={{ flexWrap: "wrap", gap: "14px" }}>
        <div className="search-box">
          <i className="bi bi-search" />
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tìm kiếm kế hoạch..."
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
            to={"../cart"}
            className="create-btn"
            style={{ textDecoration: "none" }}
            onClick={() => {
              // "New plan" must not continue an unfinished "edit plan".
              useCartEditStore.getState().setCartEdit(null);
              setSelectNavbar("cart");
              setTitleNavbar({
                title: "Giỏ mục tiêu",
                subTitle:
                  "Danh sách mục tiêu đã chọn. Bạn có thể tạo kế hoạch can thiệp từ giỏ mục tiêu",
              });
            }}
          >
            <i className="bi bi-plus-lg" />
            Tạo kế hoạch mới
          </Link>
        )}

        {isAdmin && (
          <button className="target-add" onClick={() => setShowAddPlan(true)}>
            <i className="bi bi-pencil" />
            Chỉnh sửa kế hoạch
          </button>
        )}
      </section>

      <section className="plan-grid">
        {filteredPlans.map((item) => (
          <PlanCard
            key={item.id}
            item={item}
            teacherMap={teacherMap}
            newestPlan={newestPlan}
            total={planTaskCounts[item.id] ?? 0}
          />
        ))}
      </section>

      <AddPlanModal
        show={showAddPlan}
        loading={false}
        onClose={() => setShowAddPlan(false)}
      />
    </>
  );
}
