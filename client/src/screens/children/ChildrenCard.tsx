import { memo } from "react";
import { Link } from "react-router-dom";
import { useSelectNavbarStore, useTitleNavbarStore, useUserStore } from "../../zustand";
import { getRandomAvatar, icon512 } from "../../constants/info";

function ChildrenCard({
  child,
  teacherMap,
  isNotification,
  onEditChild,
  viewers,
}: any) {
  // Narrow selectors: re-render only when these values change, not on any store update.
  const setSelectNavbar = useSelectNavbarStore((s) => s.setSelectNavbar);
  const setTitleNavbar = useTitleNavbarStore((s) => s.setTitleNavbar);
  const isAdmin = useUserStore((s) => s.user?.role === "admin");
  const isPaused = child.status === "paused";

  const assignedTeachers = isAdmin
    ? (child.teacherIds || [])
        .map((id: string) => teacherMap[id])
        .filter((t: any) => t && (t.role !== "admin" || t.position !== "Giám đốc"))
    : [];

  const assignedManagers = (child.managerIds || [])
    .map((id: string) => teacherMap[id])
    .filter(Boolean);

  const activeViewers = (viewers || []).filter((v: any) => v.role !== "admin");

  return (
    <Link
      to={`/home/${child.id}/general`}
      onClick={(e) => {
        if (isPaused) {
          e.preventDefault();
          return;
        }
        setSelectNavbar("general");
        setTitleNavbar({
          title: "Xin chào, Giáo viên Trung tâm Demo",
          subTitle: "Chào mừng bạn trở lại hệ thống quản lý can thiệp.",
        });
      }}
      className={`ak-child-card ${isPaused ? "is-paused" : ""}`}
    >
      <div className="child-avatar-col">
        <div className="child-photo-wrap">
          <img
            className="child-photo"
            src={child.avatar || getRandomAvatar(child.id).icon}
            alt={child.fullName}
          />
          {isPaused && (
            <span className="child-lock-badge" title="Tạm dừng">
              <i className="bi bi-lock-fill" />
            </span>
          )}
          {isNotification && (
            <span className="student-bell" title="Có mục chờ xử lý">
              <i className="bi bi-bell-fill" />
            </span>
          )}
        </div>
      </div>

      <div className="child-body">
        <div className="child-head-row">
          <h3>{child.fullName}</h3>
          <span className={`child-status ${isPaused ? "paused" : "active"}`}>
            {isPaused ? "Tạm dừng" : "Đang can thiệp"}
          </span>
        </div>

        <div className="child-meta">
          <span>
            <i className="bi bi-calendar3" /> {child.birth || "Chưa rõ"}
          </span>
          <span>
            <i className="bi bi-gender-ambiguous" /> {child.gender || "—"}
          </span>
        </div>

        {(assignedTeachers.length > 0 ||
          assignedManagers.length > 0 ||
          (isPaused && isAdmin && onEditChild)) && (
          <div className="child-tags-row">
            {assignedTeachers.map((t: any) => (
              <span className="child-teacher-pill" key={t.id}>
                <img
                  src={t.avatar || getRandomAvatar(t.id).icon}
                  alt={t.fullName}
                />
                <span>Cô {t.shortName || t.fullName}</span>
              </span>
            ))}

            {assignedManagers.map((mgr: any) => (
              <span
                key={`mgr-${mgr.id}`}
                className="child-manager-pill"
                title="Giáo viên quản lý duyệt KH/BC"
              >
                <i className="bi bi-shield-check" /> QL: {mgr.shortName || mgr.fullName}
              </span>
            ))}

            {isPaused && isAdmin && onEditChild && (
              <button
                type="button"
                className="child-quick-edit-btn"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onEditChild(child);
                }}
              >
                <i className="bi bi-pencil-square" /> Cập nhật
              </button>
            )}
          </div>
        )}

        {activeViewers.length > 0 && (
          <div className="viewing-row">
            <span className="viewing-label">Đang xem</span>
            <div className="viewing-avatars">
              {activeViewers.slice(0, 4).map((viewer: any, index: number) => (
                <img
                  key={`${viewer.uid}-${index}`}
                  src={viewer.avatar || icon512}
                  className="viewing-avatar"
                  title={`${viewer.fullName} đang xem`}
                  alt={viewer.fullName}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </Link>
  );
}

const viewersKey = (viewers: any[] | undefined) =>
  (viewers || [])
    .map((v: any) => `${v?.fullName || ""}|${v?.avatar || ""}|${v?.role || ""}`)
    .join(",");

/**
 * 74 cards re-rendered on every RTDB presence event (someone opening any child).
 * Skip the re-render unless this card's own data changed.
 */
export default memo(
  ChildrenCard,
  (prev: any, next: any) =>
    prev.child === next.child &&
    prev.teacherMap === next.teacherMap &&
    prev.isNotification === next.isNotification &&
    prev.onEditChild === next.onEditChild &&
    viewersKey(prev.viewers) === viewersKey(next.viewers),
);
