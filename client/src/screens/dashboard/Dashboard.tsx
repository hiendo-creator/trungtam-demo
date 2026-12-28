import { doc, getDoc, orderBy, where } from "../../firebase/firestore";
import { Message } from "iconsax-react";
import { Suspense, useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import { subscribeMeta } from "../../constants/metaCache";
import {
  query_fields,
  query_interventions,
  query_users,
} from "../../constants/firebase/query/Index";
import {
  dashboardMenu,
  handleCommentTotal,
  icon512,
} from "../../constants/info";
import { useFirestoreDelta } from "../../constants/useFirestoreDelta";
import { useFirestoreWithMeta } from "../../constants/useFirestoreWithMeta";
import { useFirestoreWithMetaCondition } from "../../constants/useFirestoreWithMetaCondition";
import { db } from "../../firebase.config";
import { useViewingChild } from "../../hooks/useViewingChild";
import {
  CommentModel,
  FieldModel,
  InterventionModel,
  PlanModel,
  ReportModel,
  ReportSavedModel,
  SkillModel,
  TargetModel,
  UserModel,
} from "../../models";
import { CartModel } from "../../models/CartModel";
import {
  useCartEditStore,
  useCartStore,
  useChildStore,
  useCommentStore,
  useFieldStore,
  useInterventionStore,
  usePlanStore,
  useReportSavedStore,
  useReportStore,
  useSelectNavbarStore,
  useSkillStore,
  useTargetStore,
  useTeacherStore,
  useTitleNavbarStore,
  useTotalPlanTaskStore,
  useTotalReportTaskStore,
  useUserStore,
} from "../../zustand";
import UserDropdown from "../dropdown/user/UserDropdown";
import "./Dashboard.css";
import { menuItems } from "./dashboardData";
import ScrollButtons from "../../scroll/ScrollButtons";

export default function Dashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const { titleNavbar, setTitleNavbar } = useTitleNavbarStore();
  const [showUserMenu, setShowUserMenu] = useState(false);

  const { childId } = useParams();
  const { user } = useUserStore();
  const isAdmin = user?.role === "admin";
  const { child, setChild } = useChildStore();
  const isAssignedTeacher = Boolean(
    user?.id && child?.id === childId && (child?.teacherIds || []).includes(user.id),
  );
  const isChildManager = Boolean(
    user?.id && child?.id === childId && (child?.managerIds || []).includes(user.id),
  );
  const canTeachChild = isAdmin || isAssignedTeacher;
  const isManagerOnly = isChildManager && !canTeachChild;
  const hasFullChildAccess = isAdmin || isChildManager;

  useViewingChild({
    childId: childId,
    fullName: user?.fullName,
    avatar: user?.avatar,
    role: user?.role,
  });

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { selectNavbar, setSelectNavbar } = useSelectNavbarStore();
  const setTeachers = useTeacherStore((s) => s.setTeachers); // teachers của riêng đứa trẻ đó (≠ toàn hệ thống)
  const { setTargets } = useTargetStore();
  const setSkills = useSkillStore((s) => s.setSkills);
  const { setFields } = useFieldStore();
  const { setInterventions } = useInterventionStore();
  const { plans, setPlans } = usePlanStore();
  const { reports, setReports } = useReportStore();
  const { setReportSaveds } = useReportSavedStore();
  const { setComments } = useCommentStore();
  const { setTotalPlanTasks } = useTotalPlanTaskStore();
  const { setTotalReportTasks } = useTotalReportTaskStore();
  const { carts, setCarts } = useCartStore();
  const { cartEdit } = useCartEditStore();

  const { data: data_fields, loading } = useFirestoreWithMeta({
    key: "fieldsCache",
    query: query_fields,
    metaDoc: "fields",
  });
  // Target bank v2: incremental sync (only changed docs are read after the
  // first load), so teachers editing the bank don't re-download ~1k targets.
  const { data: data_targets, loading: loading_targets } =
    useFirestoreDelta<TargetModel>({
      key: "targetsDeltaCache",
      nameCollect: "targets",
      metaDoc: "targets",
    });
  const { data: data_skills, loading: loading_skills } =
    useFirestoreDelta<SkillModel>({
      key: "skillsDeltaCache",
      nameCollect: "skills",
      metaDoc: "skills",
    });
  const { data: data_interventions, loading: loading_interventions } =
    useFirestoreWithMeta({
      key: "interventions",
      query: query_interventions,
      metaDoc: "interventions",
    });
  const { data: data_plans, loading: loading_plans } =
    useFirestoreWithMetaCondition({
      key: hasFullChildAccess
        ? `plansCache_full_${childId}`
        : `plansCache_${user?.id}`,
      metaDoc: "plans",
      id: user?.id,
      nameCollect: "plans",
      condition: hasFullChildAccess
        ? [where("childId", "==", childId)]
        : [where("teacherIds", "array-contains", user?.id)],
    });

  const { data: data_carts, loading: loading_carts } =
    useFirestoreWithMetaCondition({
      key: hasFullChildAccess
        ? `cartsCache_full_${childId}`
        : `cartsCache_${user?.id}`,
      metaDoc: "carts",
      id: user?.id,
      nameCollect: "carts",
      condition: hasFullChildAccess
        ? [where("childId", "==", childId)]
        : [where("teacherIds", "array-contains", user?.id)],
    });
  const { data: data_reportSaveds, loading: loading_reportSaveds } =
    useFirestoreWithMetaCondition({
      key: hasFullChildAccess
        ? `reportSavedsCache_full_${childId}`
        : `reportSavedsCache_${user?.id}`,
      metaDoc: "reportSaveds",
      id: user?.id,
      nameCollect: "reportSaveds",
      condition: hasFullChildAccess
        ? [where("childId", "==", childId)]
        : [where("teacherIds", "array-contains", user?.id)],
    });
  const { data: data_reports, loading: loading_reports } =
    useFirestoreWithMetaCondition({
      key: hasFullChildAccess
        ? `reportsCache_full_${childId}`
        : `reportsCache_${user?.id}`,
      metaDoc: "reports",
      id: user?.id,
      nameCollect: "reports",
      condition: hasFullChildAccess
        ? [where("childId", "==", childId)]
        : [where("teacherIds", "array-contains", user?.id)],
    });
  const { data: data_comments, loading: loading_comments } =
    useFirestoreWithMetaCondition({
      key: `commentsCache_${hasFullChildAccess ? "full" : user?.id}_${childId}`,
      metaDoc: "comments",
      id: user?.id,
      nameCollect: "comments",
      condition: hasFullChildAccess
        ? [where("childId", "==", childId), orderBy("createAt", "desc")]
        : [
            where("teacherIds", "array-contains", user?.id),
            where("childId", "==", childId),
            orderBy("createAt", "desc"),
          ],
    });

  // All staff can read `users` (15 docs) and ChildrenPage already caches it under
  // the same key, so reuse it instead of querying per child.
  const { data: data_users, loading: loading_users } = useFirestoreWithMeta({
    key: "users",
    query: query_users,
    metaDoc: "users",
  });

  const { data: childrenForTeacher } = useFirestoreWithMetaCondition({
    // Same key/query as ChildrenPage so the result is shared.
    key: isAdmin ? "admin_childrenCache" : `${user?.id}_childrenCache`,
    metaDoc: "children",
    id: user?.id,
    nameCollect: "children",
    condition: isAdmin ? [] : [where("teacherIds", "array-contains", user?.id)],
  });

  useEffect(() => {
    if (!loading_comments) {
      setComments(data_comments as CommentModel[]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data_comments, loading_comments]);

  useEffect(() => {
    if (!loading_interventions) {
      setInterventions(data_interventions as InterventionModel[]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data_interventions, loading_interventions]);
  useEffect(() => {
    if (loading_reports) return;
    if (!childId) return;

    const items = (data_reports ?? []) as ReportModel[];

    setReports(items.filter((report) => report.childId === childId));
  }, [data_reports, loading_reports, childId, setReports]);

  useEffect(() => {
    if (loading_plans) return;
    if (!childId) return;

    const items = (data_plans ?? []) as PlanModel[];

    setPlans(items.filter((plan) => plan.childId === childId));
  }, [data_plans, loading_plans, childId, setPlans]);

  useEffect(() => {
    if (loading_carts) return;
    if (!childId) return;

    // While editing a plan the cart store holds that plan's tasks: never clobber it.
    if (cartEdit) return;
    const items = ((data_carts ?? []) as CartModel[]).filter(
      (cart) => cart.childId === childId,
    );
    // Keep unsaved local edits (intervention/content) of carts that still exist.
    const local = new Map(
      useCartStore.getState().carts.map((c) => [c.id, c] as [string, CartModel]),
    );
    setCarts(items.map((c) => local.get(c.id) ?? c));
    // Re-runs when cartEdit is cleared so the real carts come back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data_carts, loading_carts, childId, setCarts, cartEdit]);

   useEffect(() => {
    if (loading_reportSaveds) return;
    if (!childId) return;

    const items = (data_reportSaveds ?? []) as ReportSavedModel[];

    setReportSaveds(items.filter((item) => item.childId === childId));
  }, [data_reportSaveds, loading_reportSaveds, childId, setReportSaveds]);
  
  useEffect(() => {
    if (!loading) {
      setFields(data_fields as FieldModel[]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data_fields, loading]);
  useEffect(() => {
    if (!loading_targets) {
      setTargets(data_targets as TargetModel[]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data_targets, loading_targets]);
  useEffect(() => {
    if (!loading_skills) setSkills(data_skills);
  }, [data_skills, loading_skills, setSkills]);
  // Load the current child. Clear the previous child first so pages never show
  // (or act on) child A while child B is loading, and refetch live when
  // Meta/children changes (e.g. admin re-assigns teachers).
  useEffect(() => {
    if (!childId) return;
    let cancelled = false;
    const current = useChildStore.getState().child;
    if (current && current.id !== childId) {
      setChild(null);
      // An unfinished "edit plan" of the previous child must not leak into this one.
      useCartEditStore.getState().setCartEdit(null);
    }

    const load = async () => {
      try {
        const snap = await getDoc(doc(db, "children", childId));
        if (cancelled) return;
        if (snap.exists()) {
          setChild({ ...snap.data(), id: snap.id } as any);
        } else {
          setChild(null);
        }
      } catch (err) {
        console.error("[Dashboard] load child failed", err);
      }
    };
    load();
    const unsubscribe = subscribeMeta("children", load);
    return () => {
      cancelled = true;
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childId]);

  useEffect(() => {
    if (!child || child.id !== childId || loading_users) return;
    const users = data_users as UserModel[];
    if (isAdmin) {
      setTeachers(users);
      return;
    }
    // NOTE: user docs have no `id` field, so filter by document id here
    // (the old `where("id", "in", ids)` query always returned nothing).
    const relatedIds = new Set([
      ...(child.teacherIds || []),
      ...(child.managerIds || []),
    ]);
    setTeachers(users.filter((u) => relatedIds.has(u.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [child, childId, isAdmin, data_users, loading_users]);

  // planTasks / reportTasks have no Meta doc of their own: every write to them
  // goes through /api/fn, which touches Meta/plans resp. Meta/reports.
  const childLoaded = Boolean(child && child.id === childId && user?.id);
  const taskScope = hasFullChildAccess ? "full" : user?.id;
  const taskCondition = hasFullChildAccess
    ? [where("childId", "==", childId)]
    : [
        where("childId", "==", childId),
        where("teacherIds", "array-contains", user?.id),
      ];
  const { data: data_planTasks, loading: loading_planTasks } =
    useFirestoreWithMetaCondition({
      key: `planTasksCache_${taskScope}_${childId}`,
      metaDoc: "plans",
      id: childLoaded ? user?.id : undefined,
      nameCollect: "planTasks",
      condition: taskCondition,
    });
  const { data: data_reportTasks, loading: loading_reportTasks } =
    useFirestoreWithMetaCondition({
      key: `reportTasksCache_${taskScope}_${childId}`,
      metaDoc: "reports",
      id: childLoaded ? user?.id : undefined,
      nameCollect: "reportTasks",
      condition: taskCondition,
    });
  useEffect(() => {
    if (childLoaded && !loading_planTasks) setTotalPlanTasks(data_planTasks as any);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childLoaded, data_planTasks, loading_planTasks]);
  useEffect(() => {
    if (childLoaded && !loading_reportTasks) setTotalReportTasks(data_reportTasks as any);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childLoaded, data_reportTasks, loading_reportTasks]);

  const pathParts = location.pathname.split("/").filter(Boolean);
  // /home/:childId/<section>/<subId?>
  const currentSection = pathParts[2] || "general";
  const isChildHome = pathParts.length <= 3 && currentSection === "general";
  const isTargetListPage = currentSection === "bank" && pathParts.length >= 4;
  const isPlanDetailPage = currentSection === "plan" && pathParts.length >= 4;
  const isReportDetailPage = currentSection === "report" && pathParts.length >= 4;
  const isNestedSubPage = !isChildHome;
  const showTargetBottomBar = currentSection === "bank" && canTeachChild;

  const goToCart = () => {
    setSelectNavbar("cart");
    setTitleNavbar({
      title: "Giỏ mục tiêu",
      subTitle:
        "Danh sách mục tiêu đã chọn. Bạn có thể tạo kế hoạch can thiệp từ giỏ mục tiêu",
    });
    navigate("./cart");
  };

  const handleBackNavigation = () => {
    if (isChildHome) {
      navigate("/app");
      return;
    }
    if (isTargetListPage && pathParts.length >= 5) {
      // Step 3 (targets of a skill) -> step 2 (skills of the field).
      navigate(`./bank/${pathParts[3]}`);
      return;
    }
    if (isTargetListPage) {
      setSelectNavbar("bank");
      setTitleNavbar({
        title: "Ngân hàng mục tiêu",
        subTitle: "Kho mục tiêu theo từng lĩnh vực phát triển",
      });
      navigate("./bank");
      return;
    }
    if (isPlanDetailPage) {
      setSelectNavbar("plan");
      setTitleNavbar({
        title: "Kế hoạch can thiệp",
        subTitle: "Danh sách kế hoạch can thiệp theo từng tháng",
      });
      navigate("./plan");
      return;
    }
    if (isReportDetailPage) {
      setSelectNavbar("report");
      setTitleNavbar({
        title: "Báo cáo can thiệp",
        subTitle: "Danh sách báo cáo can thiệp theo từng tháng",
      });
      navigate("./report");
      return;
    }
    if (currentSection === "bank" && cartEdit) {
      goToCart();
      return;
    }
    setSelectNavbar("general");
    setTitleNavbar({
      title: "Xin chào, Giáo viên Trung tâm Demo",
      subTitle: "Chào mừng bạn trở lại hệ thống quản lý can thiệp.",
    });
    navigate("./general");
  };

  const backButtonLabel = isChildHome ? "DS trẻ" : "Quay lại";

  return (
    <div className={`ak-dashboard-page ${showTargetBottomBar ? "has-bottom-bar" : ""}`}>
      <div className="mobile-topbar">
        <div className="mobile-topbar-left">
          <button
            type="button"
            className="mobile-menu-btn"
            aria-label="Mở menu"
            onClick={() => setSidebarOpen(true)}
          >
            <i className="bi bi-list" />
          </button>
          <button
            type="button"
            className="mobile-back-btn"
            aria-label={backButtonLabel}
            onClick={handleBackNavigation}
          >
            <i className="bi bi-chevron-left" />
            <span>{backButtonLabel}</span>
          </button>
        </div>

        <div className="mobile-topbar-title">
          <strong>{child?.fullName || "Trung tâm Demo"}</strong>
          <span>{titleNavbar.title}</span>
        </div>

        <div className="mobile-topbar-right">
          {canTeachChild && (
            <button
              type="button"
              className={`mobile-cart-btn ${carts.length > 0 ? "has-items" : ""}`}
              aria-label="Giỏ mục tiêu"
              title={`Giỏ mục tiêu (${carts.length} mục tiêu đã chọn)`}
              onClick={goToCart}
            >
              <i className="bi bi-cart3" />
              <span>{carts.length}</span>
            </button>
          )}
          <img
            className="mobile-user"
            src={user?.avatar || icon512}
            alt="avatar"
            onClick={() => setShowUserMenu(true)}
          />
        </div>
      </div>

      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`ak-sidebar ${sidebarOpen ? "show" : ""}`}>
        <Link to="/app" className="logo-box">
          {/* <div className="logo-circle"><i className="bi bi-stars" /></div> */}
          <img src={icon512} alt="Trung tâm Demo" />
          <h2>TRUNG TÂM DEMO</h2>
          <span>EDUCATION</span>
        </Link>

        <nav className="ak-menu">
          {menuItems
            .filter((item) => !isManagerOnly || item.navigate !== "cart")
            .map((item) => {
            const handleQuantityPending = () => {
              const items = plans
                .concat(reports)
                .filter((_: any) => _.status === "pending");
              return items;
            };
            return (
              <Link
                to={`./${item.navigate}`}
                onClick={() => {
                  setSelectNavbar(item.navigate);
                  setTitleNavbar({
                    title: item.title,
                    subTitle: item.subTitle,
                  });
                  setSidebarOpen(false);
                }}
                key={item.label}
                className={`menu-item ${item.navigate === selectNavbar ? "active" : ""}`}
              >
                <i className={`bi ${item.icon}`} />
                <span>{item.label}</span>

                {item.navigate === "pending" &&
                  handleCommentTotal(plans.concat(reports)) && (
                    <Message color={"red"} size={26} variant="Bold" />
                  )}
                {item.navigate === "pending" && (
                  <span className="badge-pending">
                    {handleQuantityPending().length}
                  </span>
                )}
                {item.navigate === "cart" && (
                  <span className="navbar-bell">{carts.length}</span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-kids">
          <img src={dashboardMenu} alt="dashboard-menu" />
        </div>
      </aside>

      <main className="ak-dashboard-main">
        <header className="top-header">
          <div className="ak-dashboard-title-area">
            <button
              type="button"
              className="back-btn"
              aria-label={backButtonLabel}
              title={isNestedSubPage ? "Quay lại trang trước" : "Quay lại Danh sách trẻ"}
              onClick={handleBackNavigation}
            >
              <i className="bi bi-chevron-left" />
            </button>
            {isTargetListPage && titleNavbar.icon && (
              <img
                src={titleNavbar.icon}
                alt="dashboard-target"
                style={{ cursor: "pointer" }}
                onClick={handleBackNavigation}
              />
            )}
            <div className="ak-dashboard-heading-text">
              <h1>{titleNavbar.title}</h1>
              <p>{titleNavbar.subTitle}</p>
            </div>
          </div>

          <div className="user-area">
            {canTeachChild && (
              <button
                type="button"
                className={`desktop-cart-pill ${carts.length > 0 ? "has-items" : ""}`}
                title={`Giỏ mục tiêu (${carts.length} mục tiêu đã chọn)`}
                onClick={goToCart}
              >
                <i className="bi bi-cart3" />
                <span>{carts.length}</span>
              </button>
            )}
            <img src={user?.avatar || icon512} alt="avatar" />
            <div className="user-info" onClick={() => setShowUserMenu(true)}>
              <strong>{user?.fullName}</strong>
              <p>{user?.position}</p>
            </div>
            <i className="bi bi-chevron-down" />
          </div>
        </header>

        <section className="dashboard-scroll-area">
          <Suspense fallback={<div className="py-5 text-center"><div className="spinner-border" role="status" /></div>}>
            <Outlet />
          </Suspense>
          <div className="dashboard-slogan">
            <span>★</span> “Kết nối yêu thương – Kiến tạo tương lai”{" "}
            <span>★</span>
          </div>
        </section>

        {showTargetBottomBar && (
          <div className="target-cart-bottom-bar">
            <button
              type="button"
              className="tc-bar-cart"
              onClick={goToCart}
              title="Xem giỏ mục tiêu đã chọn"
            >
              <span className="tc-bar-cart-icon">
                <i className="bi bi-cart-check-fill" />
                <em>{carts.length}</em>
              </span>
              <div className="tc-bar-cart-text">
                <strong>Đã chọn {carts.length} mục tiêu</strong>
                <span>
                  {cartEdit
                    ? `Đang sửa kế hoạch · ${child?.fullName || ""}`
                    : `Cho bé ${child?.fullName || ""}`}
                </span>
              </div>
            </button>

            <button
              type="button"
              className={`tc-bar-finish-btn ${carts.length > 0 ? "ready" : ""}`}
              onClick={goToCart}
            >
              <i className="bi bi-check2-circle" />
              <span>
                {cartEdit
                  ? "Hoàn thành · Quay lại KH"
                  : carts.length > 0
                    ? "Hoàn thành · Lưu & Tạo KH"
                    : "Hoàn thành"}
              </span>
            </button>
          </div>
        )}
      </main>

      {user && (
        <UserDropdown
          show={showUserMenu}
          data={{ plans, reports, childrenForTeacher }}
          onClose={() => setShowUserMenu(false)}
          user={user}
          onProfile={() => navigate("./profile")}
          onChangePassword={() => navigate("./changepassword")}
          // onSetting={() => navigate("/")}
          // onHelp={() => navigate("/help")}
        />
      )}

      <ScrollButtons />
    </div>
  );
}
