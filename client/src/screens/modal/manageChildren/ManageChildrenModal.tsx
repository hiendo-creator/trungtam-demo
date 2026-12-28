import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { httpsCallable } from "../../../firebase/functions";
import { functions } from "../../../firebase.config";
import {
  handleToastError,
  handleToastSuccess,
} from "../../../constants/handleToast";
import { exportChildrenExcel } from "../../../constants/exportExcel";
import { getRandomAvatar } from "../../../constants/info";
import {
  compareVietnameseName,
  matchesSearch,
} from "../../../constants/searchHelper";
import { ChildrenModel, UserModel } from "../../../models";
import {
  useChildrenStore,
  useLoadingOverLayStore,
  useSelectNavbarStore,
  useTitleNavbarStore,
} from "../../../zustand";
import "./ManageChildrenModal.css";

type ManageChildrenModalProps = {
  show: boolean;
  onClose: () => void;
  teachers: UserModel[];
  onAddNew: () => void;
  onEditChild: (child: ChildrenModel) => void;
};

export default function ManageChildrenModal({
  show,
  onClose,
  teachers,
  onAddNew,
  onEditChild,
}: ManageChildrenModalProps) {
  const navigate = useNavigate();
  const { children, editChild, removeChild } = useChildrenStore();
  const { setLoadingOverLay } = useLoadingOverLayStore();
  const { setSelectNavbar } = useSelectNavbarStore();
  const { setTitleNavbar } = useTitleNavbarStore();

  const handleOpenChildPlan = (child: ChildrenModel) => {
    setSelectNavbar("plan");
    setTitleNavbar({
      title: "Kế hoạch can thiệp",
      subTitle: "Danh sách kế hoạch can thiệp theo từng tháng",
    });
    onClose();
    navigate(`/home/${child.id}/plan`);
  };

  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "studying" | "paused">("all");
  const [teacherFilter, setTeacherFilter] = useState("all");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const teacherMap = useMemo(() => {
    const map: Record<string, UserModel> = {};
    teachers.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [teachers]);

  const sortedTeachers = useMemo(() => {
    return [...teachers].sort((a, b) =>
      (a.fullName || "").localeCompare(b.fullName || "", "vi"),
    );
  }, [teachers]);

  const stats = useMemo(() => {
    const total = children.length;
    const studying = children.filter(
      (c) => (c.status || "studying") === "studying",
    ).length;
    const paused = children.filter((c) => c.status === "paused").length;
    return { total, studying, paused };
  }, [children]);

  const filteredChildren = useMemo(() => {
    return [...children]
      .filter((child) => {
        const status = child.status || "studying";
        if (statusFilter !== "all" && status !== statusFilter) {
          return false;
        }
        if (
          teacherFilter !== "all" &&
          !(child.teacherIds || []).includes(teacherFilter) &&
          !(child.managerIds || []).includes(teacherFilter)
        ) {
          return false;
        }
        if (!keyword.trim()) return true;

        const teacherNames = [
          ...(child.teacherIds || []),
          ...(child.managerIds || []),
        ]
          .map((id) => teacherMap[id]?.fullName || "")
          .join(" ");
        const searchable = `${child.fullName || ""} ${child.shortName || ""} ${child.birth || ""} ${teacherNames}`;
        return matchesSearch(searchable, keyword);
      })
      .sort((a, b) => compareVietnameseName(a.fullName, b.fullName));
  }, [children, keyword, statusFilter, teacherFilter, teacherMap]);

  useEffect(() => {
    if (!show) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [show, onClose]);

  if (!show) return null;

  const handleToggleStatus = async (
    child: ChildrenModel,
    nextStatus: "studying" | "paused",
  ) => {
    if ((child.status || "studying") === nextStatus || updatingId) return;

    setUpdatingId(child.id);
    try {
      await httpsCallable(functions, "updateChild")({
        childId: child.id,
        fullName: child.fullName,
        avatar: child.avatar || "",
        status: nextStatus,
        shortName: child.shortName || "",
        birth: child.birth || "",
        gender: child.gender || "",
        teacherIds: child.teacherIds || [],
        managerIds: child.managerIds || [],
      });

      editChild(child.id, {
        ...child,
        status: nextStatus,
        updateAt: Date.now(),
      });

      handleToastSuccess(
        `Đã chuyển bé ${child.fullName} sang trạng thái "${
          nextStatus === "studying" ? "Đang can thiệp" : "Tạm dừng"
        }"`,
      );
    } catch (err: any) {
      console.error("Update child status error:", err);
      if (err.code === "functions/permission-denied") {
        handleToastError("Chỉ admin mới có quyền cập nhật trạng thái trẻ");
      } else {
        handleToastError("Cập nhật trạng thái trẻ thất bại!");
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteChild = async (child: ChildrenModel) => {
    const confirmed = window.confirm(
      `Bạn chắc chắn muốn xóa trẻ "${child.fullName}"?\n\nToàn bộ kế hoạch, báo cáo và giỏ mục tiêu của trẻ sẽ bị xóa và không thể khôi phục.`,
    );
    if (!confirmed) return;

    setLoadingOverLay(true);
    try {
      await httpsCallable(functions, "deleteChildDeep")({
        childId: child.id,
      });
      removeChild(child.id);
      handleToastSuccess(`Đã xóa trẻ ${child.fullName} thành công!`);
    } catch (err: any) {
      console.error("Delete child error:", err);
      handleToastError("Xóa trẻ thất bại!");
    } finally {
      setLoadingOverLay(false);
    }
  };

  const handleExportExcel = () => {
    if (filteredChildren.length === 0) {
      handleToastError("Không có trẻ nào để xuất Excel.");
      return;
    }
    exportChildrenExcel(filteredChildren, teacherMap);
    handleToastSuccess(
      `Đã xuất danh sách ${filteredChildren.length} trẻ ra file Excel!`,
    );
  };

  return (
    <div
      className="mc-overlay"
      role="presentation"
      onMouseDown={onClose}
    >
      <section
        className="mc-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mc-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="mc-header">
          <div className="mc-header-left">
            <button
              type="button"
              className="mc-back-btn"
              onClick={onClose}
              aria-label="Quay lại"
            >
              <i className="bi bi-chevron-left" />
            </button>
            <div>
              <h2 id="mc-title">Quản lý danh sách trẻ</h2>
              <p>Cập nhật nhanh trạng thái can thiệp, giáo viên phụ trách và hồ sơ trẻ</p>
            </div>
          </div>

          <div className="mc-header-actions">
            <button
              type="button"
              className="mc-export-btn"
              onClick={handleExportExcel}
              title="Xuất danh sách trẻ ra file Excel (.xlsx)"
            >
              <i className="bi bi-file-earmark-excel-fill" />
              <span>Xuất Excel</span>
            </button>
            <button
              type="button"
              className="mc-add-btn"
              onClick={() => {
                onClose();
                onAddNew();
              }}
            >
              <i className="bi bi-person-plus-fill" />
              <span>Thêm trẻ mới</span>
            </button>
            <button
              type="button"
              className="mc-close-btn"
              onClick={onClose}
              aria-label="Đóng"
            >
              <i className="bi bi-x-lg" />
            </button>
          </div>
        </header>

        <div className="mc-stats">
          <button
            type="button"
            className={`mc-stat-pill ${statusFilter === "all" ? "active" : ""}`}
            onClick={() => setStatusFilter("all")}
          >
            <span>Tất cả trẻ</span>
            <strong>{stats.total}</strong>
          </button>
          <button
            type="button"
            className={`mc-stat-pill studying ${statusFilter === "studying" ? "active" : ""}`}
            onClick={() => setStatusFilter("studying")}
          >
            <span>Đang can thiệp</span>
            <strong>{stats.studying}</strong>
          </button>
          <button
            type="button"
            className={`mc-stat-pill paused ${statusFilter === "paused" ? "active" : ""}`}
            onClick={() => setStatusFilter("paused")}
          >
            <span>Tạm dừng</span>
            <strong>{stats.paused}</strong>
          </button>
        </div>

        <div className="mc-toolbar">
          <div className="mc-search">
            <i className="bi bi-search" />
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm tên trẻ, biệt danh, giáo viên..."
            />
            {keyword && (
              <button
                type="button"
                className="mc-clear-input"
                onClick={() => setKeyword("")}
                aria-label="Xóa từ khóa"
              >
                <i className="bi bi-x-circle-fill" />
              </button>
            )}
          </div>

          <select
            className="mc-select"
            value={teacherFilter}
            onChange={(e) => setTeacherFilter(e.target.value)}
          >
            <option value="all">Tất cả giáo viên</option>
            {sortedTeachers.map((t) => (
              <option key={t.id} value={t.id}>
                Cô {t.fullName}
                {t.role === "admin" ? " (Admin)" : ""}
              </option>
            ))}
          </select>

          <select
            className="mc-select"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | "studying" | "paused")
            }
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="studying">Đang can thiệp</option>
            <option value="paused">Tạm dừng</option>
          </select>
        </div>

        <div className="mc-body">
          {filteredChildren.length === 0 ? (
            <div className="mc-empty">
              <i className="bi bi-inbox" />
              <strong>Không tìm thấy trẻ phù hợp</strong>
              <p>Thử đổi từ khóa hoặc chọn lại bộ lọc giáo viên / trạng thái.</p>
            </div>
          ) : (
            <div className="mc-list">
              {filteredChildren.map((child, idx) => {
                const isStudying = (child.status || "studying") === "studying";
                const isBusy = updatingId === child.id;
                const assignedTeachers = (child.teacherIds || [])
                  .map((id) => teacherMap[id])
                  .filter((t) => t && (t.role !== "admin" || t.position !== "Giám đốc"));
                const assignedManagers = (child.managerIds || [])
                  .map((id) => teacherMap[id])
                  .filter(Boolean);

                return (
                  <div
                    key={child.id}
                    className={`mc-row ${isStudying ? "row-studying" : "row-paused"}`}
                  >
                    <div className="mc-row-index">{idx + 1}</div>

                    <div className="mc-row-head">
                      <button
                        type="button"
                        className="mc-child-info mc-child-link"
                        title={`Xem kế hoạch can thiệp của ${child.fullName}`}
                        onClick={() => handleOpenChildPlan(child)}
                      >
                        <img
                          src={child.avatar || getRandomAvatar(child.id).icon}
                          alt={child.fullName}
                        />
                        <div className="mc-child-text">
                          <strong>
                            <span>
                              {child.fullName}
                              {child.shortName ? ` (${child.shortName})` : ""}
                            </span>
                            <i className="bi bi-chevron-right mc-name-arrow" />
                          </strong>
                          <span>
                            <i className="bi bi-calendar3" /> {child.birth || "Chưa rõ"}
                            {" · "}
                            <i className="bi bi-gender-ambiguous" /> {child.gender || "—"}
                          </span>
                        </div>
                      </button>

                      <div className="mc-row-actions mc-actions-mobile">
                        <button
                          type="button"
                          className="mc-icon-btn edit"
                          title="Chỉnh sửa thông tin trẻ"
                          onClick={() => {
                            onClose();
                            onEditChild(child);
                          }}
                        >
                          <i className="bi bi-pencil-square" />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          className="mc-icon-btn delete"
                          title="Xóa trẻ"
                          onClick={() => handleDeleteChild(child)}
                        >
                          <i className="bi bi-trash3" />
                        </button>
                      </div>
                    </div>

                    <div className="mc-teachers">
                      {assignedTeachers.length > 0 ? (
                        assignedTeachers.map((t) => (
                          <span key={t.id} className="mc-teacher-chip">
                            Cô {t.shortName || t.fullName}
                          </span>
                        ))
                      ) : (
                        <span className="mc-teacher-chip empty">Chưa gán GV</span>
                      )}
                      {assignedManagers.map((m) => (
                        <span
                          key={`mgr-${m.id}`}
                          className="mc-teacher-chip manager"
                          title="Giáo viên quản lý duyệt KH/BC"
                        >
                          <i className="bi bi-shield-check" /> QL: {m.shortName || m.fullName}
                        </span>
                      ))}
                    </div>

                    <div className="mc-status-control">
                      <select
                        className={`mc-status-select ${isStudying ? "studying" : "paused"}`}
                        value={isStudying ? "studying" : "paused"}
                        disabled={isBusy}
                        aria-label={`Trạng thái của ${child.fullName}`}
                        onChange={(e) =>
                          handleToggleStatus(
                            child,
                            e.target.value as "studying" | "paused",
                          )
                        }
                      >
                        <option value="studying">🟢 Đang can thiệp</option>
                        <option value="paused">🔒 Tạm dừng</option>
                      </select>
                    </div>

                    <div className="mc-row-actions mc-actions-desktop">
                      <button
                        type="button"
                        className="mc-icon-btn edit"
                        title="Chỉnh sửa thông tin trẻ"
                        onClick={() => {
                          onClose();
                          onEditChild(child);
                        }}
                      >
                        <i className="bi bi-pencil-square" />
                        <span>Sửa</span>
                      </button>
                      <button
                        type="button"
                        className="mc-icon-btn delete"
                        title="Xóa trẻ"
                        onClick={() => handleDeleteChild(child)}
                      >
                        <i className="bi bi-trash3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <footer className="mc-footer">
          <span>
            Đang hiển thị <strong>{filteredChildren.length}</strong> /{" "}
            <strong>{children.length}</strong> trẻ
          </span>
          <button type="button" className="mc-done-btn" onClick={onClose}>
            Đóng
          </button>
        </footer>
      </section>
    </div>
  );
}
