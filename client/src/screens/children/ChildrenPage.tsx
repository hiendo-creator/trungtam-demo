import { onValue, ref } from "../../firebase/database";
import { where } from "../../firebase/firestore";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { query_users } from "../../constants/firebase/query/Index";
import {
  handleToastError,
  handleToastSuccess,
} from "../../constants/handleToast";
import { icon512 } from "../../constants/info";
import {
  compareVietnameseName,
  matchesSearch,
} from "../../constants/searchHelper";
import { useFirestoreWithMeta } from "../../constants/useFirestoreWithMeta";
import { useFirestoreWithMetaCondition } from "../../constants/useFirestoreWithMetaCondition";
import { rtdb } from "../../firebase.config";
import { performLogout } from "../../constants/logout";
import { ChildrenModel, PlanModel, ReportModel, UserModel } from "../../models";
import ScrollButtons from "../../scroll/ScrollButtons";
import LogoutConfirmModal from "../modal/logoutconfirm/LogoutConfirmModal";
import {
  useChildrenStore,
  useChildStore,
  useTeacherStore,
  useUserStore,
} from "../../zustand";
import CenterOverviewReport from "./CenterOverviewReport";
import ChildrenCard from "./ChildrenCard";
import "./ChildrenPage.css";

// Admin modals (react-select, Excel export...) are split out of the main bundle
// and only downloaded the first time they are opened.
const AddChildModal = lazy(() => import("../modal/addChild/AddChildModal"));
const AddTeacherModal = lazy(() => import("../modal/addTeacher/AddTeacherModal"));
const ManageChildrenModal = lazy(() => import("../modal/manageChildren/ManageChildrenModal"));

export default function ChildrenPage() {
  const navigate = useNavigate();
  const { user } = useUserStore();
  const isAdmin = user?.role === "admin";
  const [isLoading, setIsLoading] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [teacherFilter, setTeacherFilter] = useState("");
  const { children, setChildren } = useChildrenStore();
  const [plansTotal, setPlansTotal] = useState<PlanModel[]>([]);
  const [reportsTotal, setReportsTotal] = useState<ReportModel[]>([]);
  const [showNotificationOnly, setShowNotificationOnly] = useState(false);
  const { teachers } = useTeacherStore();
  const { setTeachers } = useTeacherStore();
  const [showLogout, setShowLogout] = useState(false);
  const [showAddChild, setShowAddChild] = useState(false);
  const [showManageChildren, setShowManageChildren] = useState(false);
  const [editingChild, setEditingChild] = useState<ChildrenModel | null>(null);
  const [showAddTeacher, setShowAddTeacher] = useState(false);
  const [adminViewMode, setAdminViewMode] = useState<"overview" | "list">("overview");
  const [homeMenuOpen, setHomeMenuOpen] = useState(false);
  const { child } = useChildStore();

  const [viewingChildren, setViewingChildren] = useState<any>({});

  useEffect(() => {
    const viewingRef = ref(rtdb, "viewingChildren");

    const unsubscribe = onValue(viewingRef, (snapshot) => {
      setViewingChildren(snapshot.val() || {});
    });

    return () => unsubscribe();
  }, []);

  const { data: data_children, loading: loading_children } =
    useFirestoreWithMetaCondition({
      key: isAdmin ? "admin_childrenCache" : `${user?.id}_childrenCache`,
      id: user?.id,
      metaDoc: "children",
      nameCollect: "children",
      condition: isAdmin ? [] : [where("teacherIds", "array-contains", user?.id)],
    });
  const { data: data_managed_children, loading: loading_managed_children } =
    useFirestoreWithMetaCondition({
      key: `${user?.id}_managedChildrenCache`,
      id: !isAdmin ? user?.id : undefined,
      metaDoc: "children",
      nameCollect: "children",
      condition: [where("managerIds", "array-contains", user?.id)],
    });
  const { data: data_reports, loading: loading_reports } =
    useFirestoreWithMetaCondition({
      key: isAdmin ? "reportsCache_admin" : `reportsCache_${user?.id}`,
      metaDoc: "reports",
      id: user?.id,
      nameCollect: "reports",
      condition: isAdmin ? [] : [where("teacherIds", "array-contains", user?.id)],
    });
  const { data: data_managed_reports, loading: loading_managed_reports } =
    useFirestoreWithMetaCondition({
      key: `${user?.id}_managedReportsCache`,
      id: !isAdmin ? user?.id : undefined,
      metaDoc: "reports",
      nameCollect: "reports",
      condition: [where("managerIds", "array-contains", user?.id)],
    });
  const { data: data_plans, loading: loading_plans } =
    useFirestoreWithMetaCondition({
      key: isAdmin ? "plansCache_admin" : `plansCache_${user?.id}`,
      metaDoc: "plans",
      id: user?.id,
      nameCollect: "plans",
      condition: isAdmin ? [] : [where("teacherIds", "array-contains", user?.id)],
    });
  const { data: data_managed_plans, loading: loading_managed_plans } =
    useFirestoreWithMetaCondition({
      key: `${user?.id}_managedPlansCache`,
      id: !isAdmin ? user?.id : undefined,
      metaDoc: "plans",
      nameCollect: "plans",
      condition: [where("managerIds", "array-contains", user?.id)],
    });
  const { data: data_users, loading: loading_users } = useFirestoreWithMeta({
    key: "users",
    query: query_users,
    metaDoc: "users",
  });

  // -----------------test add data-----------------
  // const addDataToFirebase = async () => {
  //   const promiseItems = [
  //     ...batchuoc,
  //     ...canthiepnhomnho,
  //     ...chinham,
  //     ...giacquanthigiac,
  //     ...giacquanthinhgiac,
  //     ...giacquanxucgiac,
  //     ...giaotiep,
  //     ...kynangchoi,
  //     ...ngonngudiendat,
  //     ...quansatchuylangnghe,
  //     ...tienhocduong,
  //     ...tienngongu,
  //     ...tuphucvu,
  //     ...vandongtho,
  //     ...vandongtinh,
  //     ...ngonnguhieu
  //   ].map((_) =>
  //     addDocData({
  //       nameCollect: "targets",
  //       value: {
  //         ..._,

  //         createAt: serverTimestamp(),
  //         updateAt: serverTimestamp(),
  //       },
  //       metaDoc: "targets",
  //     }),
  //   );
  //   await Promise.all(promiseItems);
  //   console.log("Completed");
  //   // console.log(data.length);
  //   //   {

  //   //   id: "vzPZKsn6QEeP0uKTh8bgisRhlwx2",
  //   // },
  //   // setDoc(doc(db, "users", "vzPZKsn6QEeP0uKTh8bgisRhlwx2"), {
  //   //   fullName: "Ngô Thị Hương",
  //   //   position: "Giám đốc",
  //   //   email: "huonghuong.vl@gmail.com",
  //   //   phone: "0973.868.631",
  //   //   avatar: "",
  //   //   birth: "",
  //   //   id: "vzPZKsn6QEeP0uKTh8bgisRhlwx2",
  //   //   role: "admin",
  //   //   shortName: "",
  //   //   telegramChatId: "",
  //   //   createAt: serverTimestamp(),
  //   //   updateAt: serverTimestamp(),
  //   // });
  //   // const promiseItems = dataTeachers.map((item) =>
  //   //   setDoc(doc(db, "users", item.id), {
  //   //     ...item,
  //   //     avatar: "",
  //   //     birth: "",
  //   //     id: item.id,
  //   //     position: "Chuyên viên tâm lý",
  //   //     role: "teacher",
  //   //     shortName: "",
  //   //     telegramChatId: "",
  //   //     createAt: serverTimestamp(),
  //   //     updateAt: serverTimestamp(),
  //   //   }),
  //   // );
  //   // await Promise.all(promiseItems);
  //   // console.log('completed')
  // };

  // ------------------test add data-----------------

  useEffect(() => {
    if (!loading_users) {
      setTeachers(data_users as UserModel[]);
    }
  }, [data_users, loading_users]);
  useEffect(() => {
    if (!loading_children && !loading_managed_children) {
      const mergedMap = new Map<string, ChildrenModel>();
      (data_children as ChildrenModel[]).forEach((c) => mergedMap.set(c.id, c));
      (data_managed_children as ChildrenModel[]).forEach((c) =>
        mergedMap.set(c.id, c),
      );
      setChildren(Array.from(mergedMap.values()));
    }
  }, [
    data_children,
    loading_children,
    data_managed_children,
    loading_managed_children,
  ]);
  useEffect(() => {
    if (!loading_reports && !loading_managed_reports) {
      const mergedMap = new Map<string, ReportModel>();
      (data_reports as ReportModel[]).forEach((r) => mergedMap.set(r.id, r));
      (data_managed_reports as ReportModel[]).forEach((r) =>
        mergedMap.set(r.id, r),
      );
      setReportsTotal(Array.from(mergedMap.values()));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    data_reports,
    loading_reports,
    data_managed_reports,
    loading_managed_reports,
  ]);
  useEffect(() => {
    if (!loading_plans && !loading_managed_plans) {
      const mergedMap = new Map<string, PlanModel>();
      (data_plans as PlanModel[]).forEach((p) => mergedMap.set(p.id, p));
      (data_managed_plans as PlanModel[]).forEach((p) =>
        mergedMap.set(p.id, p),
      );
      setPlansTotal(Array.from(mergedMap.values()));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data_plans, loading_plans, data_managed_plans, loading_managed_plans]);

  const teacherMap = useMemo(() => {
    const map: any = {};
    teachers.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [teachers]);

  const myTeacherIds = useMemo(() => {
    const ids = Array.from(
      new Set(
        children.flatMap((child) => [
          ...(child.teacherIds ?? []),
          ...(child.managerIds ?? []),
        ]),
      ),
    ).filter((id) => Boolean(teacherMap[id]));
    return ids.sort((a, b) =>
      compareVietnameseName(teacherMap[a]?.fullName, teacherMap[b]?.fullName),
    );
  }, [children, teacherMap]);

  const pendingChildIds = useMemo(() => {
    return new Set(
      plansTotal
        .concat(reportsTotal)
        .filter((item) => item.status === "pending")
        .map((item) => item.childId),
    );
  }, [plansTotal, reportsTotal]);

  const totalPendingCount = useMemo(() => {
    return plansTotal
      .concat(reportsTotal)
      .filter((item) => item.status === "pending").length;
  }, [plansTotal, reportsTotal]);

  const filteredStudents = useMemo(() => {
    return children
      .filter((student) => {
        if (statusFilter && (student.status || "studying") !== statusFilter) {
          return false;
        }
        if (
          teacherFilter &&
          !(student.teacherIds || []).includes(teacherFilter) &&
          !(student.managerIds || []).includes(teacherFilter)
        ) {
          return false;
        }
        if (showNotificationOnly && !pendingChildIds.has(student.id)) {
          return false;
        }
        if (!keyword.trim()) return true;

        const teacherNames = [
          ...(student.teacherIds || []),
          ...(student.managerIds || []),
        ]
          .map((id) => teacherMap[id]?.fullName ?? "")
          .join(" ");
        const statusText =
          student?.status === "paused"
            ? "tam dung paused"
            : "dang can thiep studying";
        const content = `${student?.fullName || ""} ${student?.shortName || ""} ${statusText} ${teacherNames}`;
        return matchesSearch(content, keyword);
      })
      .sort((a, b) => compareVietnameseName(a.fullName, b.fullName));
  }, [
    keyword,
    statusFilter,
    teacherFilter,
    children,
    pendingChildIds,
    showNotificationOnly,
    teacherMap,
  ]);

  const hasActiveFilter = Boolean(
    keyword.trim() || statusFilter || teacherFilter || showNotificationOnly,
  );

  const handleEditChild = useCallback((c: ChildrenModel) => {
    setEditingChild(c);
    setShowAddChild(true);
  }, []);

  const handleLogout = async () => {
    setShowLogout(false);
    setIsLoading(true);
    try {
      await performLogout(child?.id);
      handleToastSuccess("Đăng xuất tài khoản thành công !");
      navigate("/login", { replace: true });
    } catch (error) {
      handleToastError("Đăng xuất tài khoản thất bại !");
      console.error("Error signing out:", error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="children-main">
      {/* Mobile Topbar đồng bộ với màn hình bên trong */}
      <div className="home-mobile-topbar">
        <button
          type="button"
          className="home-hamburger-btn"
          aria-label="Mở menu"
          onClick={() => setHomeMenuOpen(true)}
        >
          <i className="bi bi-list" />
        </button>

        <div className="home-mobile-title">
          <strong>Trung tâm Demo</strong>
          <span>
            {isAdmin && adminViewMode === "overview"
              ? "Tổng quan trung tâm"
              : `Danh sách trẻ (${filteredStudents.length})`}
          </span>
        </div>

        <div className="home-mobile-right">
          <button
            type="button"
            className={`bell-btn ${showNotificationOnly ? "active" : ""}`}
            aria-label="Hồ sơ chờ duyệt"
            onClick={() => {
              if (isAdmin && adminViewMode === "overview") {
                setAdminViewMode("list");
                setShowNotificationOnly(true);
              } else {
                setShowNotificationOnly((prev) => !prev);
              }
            }}
          >
            <i className="bi bi-bell-fill" />
            {totalPendingCount > 0 && <span>{totalPendingCount}</span>}
          </button>
          <img
            src={user?.avatar || icon512}
            alt="user-avatar"
            className="home-mobile-avatar"
            onClick={() => setHomeMenuOpen(true)}
          />
        </div>
      </div>

      {/* Slide-out Hamburger Drawer */}
      {homeMenuOpen && (
        <div
          className="home-drawer-backdrop"
          onClick={() => setHomeMenuOpen(false)}
        />
      )}
      <aside className={`home-drawer ${homeMenuOpen ? "show" : ""}`}>
        <div className="home-drawer-header">
          <div className="home-drawer-brand">
            <div>
              <strong>TRUNG TÂM DEMO</strong>
              <span>EDUCATION</span>
            </div>
          </div>
          <button
            type="button"
            className="home-drawer-close"
            aria-label="Đóng menu"
            onClick={() => setHomeMenuOpen(false)}
          >
            <i className="bi bi-x-lg" />
          </button>
        </div>

        <div className="home-drawer-user">
          <img src={user?.avatar || icon512} alt="user-avatar" />
          <div>
            <strong>{user?.fullName}</strong>
            <span>{user?.position}</span>
          </div>
        </div>

        <nav className="home-drawer-nav">
          {isAdmin && (
            <button
              type="button"
              className={`home-drawer-item ${adminViewMode === "overview" ? "active" : ""}`}
              onClick={() => {
                setAdminViewMode("overview");
                setHomeMenuOpen(false);
              }}
            >
              <i className="bi bi-pie-chart-fill" />
              <span>Tổng quan trung tâm</span>
            </button>
          )}

          <button
            type="button"
            className={`home-drawer-item ${(!isAdmin || adminViewMode === "list") && !showNotificationOnly ? "active" : ""}`}
            onClick={() => {
              setAdminViewMode("list");
              setShowNotificationOnly(false);
              setStatusFilter("");
              setHomeMenuOpen(false);
            }}
          >
            <i className="bi bi-grid-fill" />
            <span>Danh sách trẻ ({children.length})</span>
          </button>

          <button
            type="button"
            className={`home-drawer-item ${showNotificationOnly ? "active" : ""}`}
            onClick={() => {
              setAdminViewMode("list");
              setShowNotificationOnly(true);
              setHomeMenuOpen(false);
            }}
          >
            <i className="bi bi-bell-fill" />
            <span>Hồ sơ chờ duyệt</span>
            {totalPendingCount > 0 && (
              <em className="home-drawer-badge">{totalPendingCount}</em>
            )}
          </button>

          {!isAdmin && (
            <>
              <button
                type="button"
                className={`home-drawer-item ${statusFilter === "studying" ? "active" : ""}`}
                onClick={() => {
                  setStatusFilter("studying");
                  setShowNotificationOnly(false);
                  setHomeMenuOpen(false);
                }}
              >
                <i className="bi bi-check-circle-fill" />
                <span>Đang can thiệp</span>
              </button>
              <button
                type="button"
                className={`home-drawer-item ${statusFilter === "paused" ? "active" : ""}`}
                onClick={() => {
                  setStatusFilter("paused");
                  setShowNotificationOnly(false);
                  setHomeMenuOpen(false);
                }}
              >
                <i className="bi bi-pause-circle-fill" />
                <span>Tạm dừng</span>
              </button>
            </>
          )}

          {isAdmin && (
            <>
              <div className="home-drawer-section">Quản trị trung tâm</div>
              <button
                type="button"
                className="home-drawer-item"
                onClick={() => {
                  setHomeMenuOpen(false);
                  setShowManageChildren(true);
                }}
              >
                <i className="bi bi-list-check" />
                <span>Quản lý danh sách trẻ</span>
              </button>
              <button
                type="button"
                className="home-drawer-item"
                onClick={() => {
                  setHomeMenuOpen(false);
                  setEditingChild(null);
                  setShowAddChild(true);
                }}
              >
                <i className="bi bi-person-plus-fill" />
                <span>Thêm trẻ mới</span>
              </button>
              <button
                type="button"
                className="home-drawer-item"
                onClick={() => {
                  setHomeMenuOpen(false);
                  setShowAddTeacher(true);
                }}
              >
                <i className="bi bi-people-fill" />
                <span>Quản lý giáo viên</span>
              </button>
              <button
                type="button"
                className="home-drawer-item"
                onClick={() => {
                  setHomeMenuOpen(false);
                  navigate("/register");
                }}
              >
                <i className="bi bi-shield-plus" />
                <span>Tạo tài khoản</span>
              </button>
              <button
                type="button"
                className="home-drawer-item"
                onClick={() => {
                  setHomeMenuOpen(false);
                  navigate("/app/thong-bao");
                }}
              >
                <i className="bi bi-megaphone-fill" />
                <span>Thông báo phụ huynh</span>
              </button>
            </>
          )}
        </nav>

        <div className="home-drawer-footer">
          <button
            type="button"
            className="home-drawer-logout"
            onClick={() => {
              setHomeMenuOpen(false);
              setShowLogout(true);
            }}
          >
            <i className="bi bi-box-arrow-right" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      <header className="children-topbar">
        <div className="children-title-row">
          <button
            type="button"
            className="home-hamburger-btn desktop-hamburger"
            aria-label="Mở menu"
            title="Mở menu điều hướng"
            onClick={() => setHomeMenuOpen(true)}
          >
            <i className="bi bi-list" />
          </button>
          <div className="title-area">
            <h1>
              {isAdmin && adminViewMode === "overview"
                ? "Tổng quan trung tâm"
                : "Danh sách trẻ"}
            </h1>
            <p>
              {isAdmin && adminViewMode === "overview"
                ? "Báo cáo tổng quan số lượng trẻ, tiến độ kế hoạch và hồ sơ chờ duyệt"
                : "Quản lý thông tin và quá trình can thiệp của trẻ"}
            </p>
          </div>
        </div>
        <div className="user-area">
          <img src={user?.avatar || icon512} alt="user-avatar" />
          <div>
            <strong>{user?.fullName}</strong>
            <p>{user?.position}</p>
          </div>
          <button
            type="button"
            className={`bell-btn ${showNotificationOnly ? "active" : ""}`}
            aria-label="Hồ sơ chờ duyệt"
            title={
              showNotificationOnly
                ? "Đang lọc trẻ có mục chờ duyệt (bấm để xem tất cả)"
                : "Lọc trẻ có kế hoạch/báo cáo chờ duyệt"
            }
            onClick={() => {
              if (isAdmin && adminViewMode === "overview") {
                setAdminViewMode("list");
                setShowNotificationOnly(true);
              } else {
                setShowNotificationOnly((prev) => !prev);
              }
            }}
          >
            <i className="bi bi-bell-fill" />
            {totalPendingCount > 0 && <span>{totalPendingCount}</span>}
          </button>
          <button
            className="logout-btn"
            aria-label="Đăng xuất"
            title="Đăng xuất"
            onClick={() => setShowLogout(true)}
            style={{
              background: "linear-gradient(135deg, #F8B800, #0058B0)",
              color: "#fff",
              padding: "10px",
              borderRadius: "100%",
              width: "42px",
              height: "42px",
              alignItems: "center",
              justifyContent: "center",
              display: "flex",
              flex: "none",
              boxShadow: "0 14px 30px rgba(0, 126, 217, 0.25)",
            }}
          >
            <i className="bi bi-box-arrow-right" />
          </button>
        </div>
      </header>

      {isAdmin && (
        <div className="admin-view-bar">
          <div className="admin-view-tabs">
            <button
              type="button"
              className={adminViewMode === "overview" ? "active" : ""}
              onClick={() => setAdminViewMode("overview")}
            >
              <i className="bi bi-pie-chart-fill" />
              Tổng quan trung tâm
            </button>
            <button
              type="button"
              className={adminViewMode === "list" ? "active" : ""}
              onClick={() => setAdminViewMode("list")}
            >
              <i className="bi bi-grid-fill" />
              Danh sách trẻ ({children.length})
            </button>
          </div>

          <div className="admin-quick-actions">
            <button
              className="add-child-btn"
              onClick={() => setShowManageChildren(true)}
              style={{
                background: "linear-gradient(135deg, #f39c12, #d97706)",
              }}
            >
              <i className="bi bi-list-check" /> Quản lý trẻ
            </button>
            <button
              className="add-child-btn"
              onClick={() => {
                setEditingChild(null);
                setShowAddChild(true);
              }}
            >
              <i className="bi bi-plus-lg" /> Thêm trẻ
            </button>
            <button
              className="add-child-btn"
              onClick={() => setShowAddTeacher(true)}
            >
              <i className="bi bi-people" /> Quản lý GV
            </button>
            <button
              className="add-child-btn"
              style={{
                background: "linear-gradient(135deg, #2d9c4b, #1e7a37)",
              }}
              onClick={() => navigate("/register")}
            >
              <i className="bi bi-person-plus" /> Tạo TK
            </button>
            <button
              className="add-child-btn"
              style={{
                background: "linear-gradient(135deg, #d0417f, #a82b62)",
              }}
              onClick={() => navigate("/app/thong-bao")}
              title="Thông báo hiện trên cổng phụ huynh"
            >
              <i className="bi bi-megaphone" /> Thông báo PH
            </button>
          </div>
        </div>
      )}

      {isAdmin && adminViewMode === "overview" ? (
        <CenterOverviewReport
          childrenList={children}
          plans={plansTotal}
          reports={reportsTotal}
          teachers={teachers}
          teacherMap={teacherMap}
          onJumpToChildren={(opts) => {
            setStatusFilter(opts?.status ?? "");
            setShowNotificationOnly(Boolean(opts?.pendingOnly));
            setTeacherFilter("");
            setKeyword("");
            setAdminViewMode("list");
          }}
        />
      ) : (
        <>
          <section className="children-toolbar">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="studying">Đang can thiệp</option>
              <option value="paused">Tạm dừng</option>
            </select>

            <select
              value={teacherFilter}
              onChange={(e) => setTeacherFilter(e.target.value)}
            >
              <option value="">Tất cả giáo viên</option>
              {myTeacherIds.map((tid) => (
                <option value={tid} key={tid}>
                  Cô {teacherMap[tid]?.fullName}
                  {teacherMap[tid]?.role === "admin" ? " (Admin)" : ""}
                </option>
              ))}
            </select>

            <div className="children-search">
              <i className="bi bi-search" />
              <input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Tìm kiếm trẻ theo tên, biệt danh..."
              />
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setKeyword("");
                    setStatusFilter("");
                    setTeacherFilter("");
                    setShowNotificationOnly(false);
                  }}
                  title="Xóa bộ lọc"
                  style={{
                    background: "#eef4fc",
                    color: "#0058B0",
                    borderRadius: "6px",
                    padding: "4px 8px",
                    fontSize: "12px",
                    fontWeight: 700,
                    whiteSpace: "nowrap",
                  }}
                >
                  Xóa lọc
                </button>
              )}
              <b style={{ minWidth: "70px", textAlign: "center" }}>
                {filteredStudents.length} trẻ
              </b>
            </div>
          </section>

          <section className="children-grid">
            {filteredStudents.length > 0 ? (
              [...filteredStudents].map((child) => {
                const viewers = Object.values(
                  viewingChildren?.[child.id] || {},
                ) as any[];
                return (
                  <ChildrenCard
                    child={child}
                    key={child.id}
                    teacherMap={teacherMap}
                    isNotification={pendingChildIds.has(child.id)}
                    onEditChild={handleEditChild}
                    viewers={viewers}
                  />
                );
              })
            ) : (
              <div
                style={{
                  gridColumn: "1 / -1",
                  background: "#fff",
                  border: "1px solid #e7eef8",
                  borderRadius: "16px",
                  padding: "36px 20px",
                  textAlign: "center",
                  color: "#526179",
                }}
              >
                <i
                  className="bi bi-search"
                  style={{
                    fontSize: "34px",
                    color: "#9bb4cf",
                    display: "block",
                    marginBottom: "10px",
                  }}
                />
                <strong
                  style={{
                    display: "block",
                    color: "#0d2450",
                    fontSize: "16px",
                    marginBottom: "6px",
                  }}
                >
                  Không tìm thấy trẻ phù hợp
                </strong>
                <p style={{ margin: "0 0 14px", fontSize: "14px" }}>
                  Thử đổi từ khóa tìm kiếm hoặc bỏ bớt bộ lọc đang chọn.
                </p>
                {hasActiveFilter && (
                  <button
                    type="button"
                    className="add-child-btn"
                    onClick={() => {
                      setKeyword("");
                      setStatusFilter("");
                      setTeacherFilter("");
                      setShowNotificationOnly(false);
                    }}
                  >
                    <i className="bi bi-arrow-counterclockwise" /> Xem tất cả trẻ
                  </button>
                )}
              </div>
            )}
          </section>
        </>
      )}

      <div className="children-bottom-space" />

      <LogoutConfirmModal
        open={showLogout}
        userName={user?.fullName}
        userRole={user?.position}
        avatar={user?.avatar}
        onCancel={() => setShowLogout(false)}
        onConfirm={handleLogout}
      />

      <Suspense fallback={null}>
      {showManageChildren && (
      <ManageChildrenModal
        show={showManageChildren}
        onClose={() => setShowManageChildren(false)}
        teachers={teachers}
        onAddNew={() => {
          setEditingChild(null);
          setShowAddChild(true);
        }}
        onEditChild={(selected) => {
          setEditingChild(selected);
          setShowAddChild(true);
        }}
      />
      )}

      {showAddChild && (
      <AddChildModal
        teachers={teachers}
        show={showAddChild}
        loading={false}
        initialEditChild={editingChild}
        onClose={() => {
          setShowAddChild(false);
          setEditingChild(null);
        }}
      />
      )}
      {showAddTeacher && (
      <AddTeacherModal
        teachers={teachers}
        show={showAddTeacher}
        loading={false}
        onClose={() => setShowAddTeacher(false)}
      />
      )}
      </Suspense>

      <ScrollButtons targetSelector=".children-main" />
    </main>
  );
}
