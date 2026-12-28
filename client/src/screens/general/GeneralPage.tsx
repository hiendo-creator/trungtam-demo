import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { calculateAgeText, icon512 } from "../../constants/info";
import {
  useCartStore,
  useChildStore,
  usePlanStore,
  useReportStore,
  useTargetStore,
  useUserStore,
} from "../../zustand";
import EditChildInfoModal from "../modal/editChildInfo/EditChildInfoModal";
import GeneralCard from "./GeneralCard";
import "./GeneralPage.css";

export default function GeneralPage() {
  const { user } = useUserStore();
  const { childId } = useParams();
  const storeChild = useChildStore((s) => s.child);
  // Never show (or grant edit rights from) the previously opened child.
  const child = storeChild?.id === childId ? storeChild : null;
  const { targets } = useTargetStore();
  const { plans } = usePlanStore();
  const { reports } = useReportStore();
  const { carts } = useCartStore();
  const [showEditModal, setShowEditModal] = useState(false);

  const isAdmin = user?.role === "admin";
  const isAssignedTeacher = Boolean(
    user && child && (child.teacherIds || []).includes(user.id),
  );
  const isChildManager = Boolean(
    user && child && (child.managerIds || []).includes(user.id),
  );
  const canEditChild = Boolean(user && child && (isAdmin || isAssignedTeacher));
  const isManagerOnly = isChildManager && !isAdmin && !isAssignedTeacher;

  const approvedPlans = useMemo(
    () => plans.filter((item) => item.status === "approved"),
    [plans],
  );
  const approvedReports = useMemo(
    () => reports.filter((item) => item.status === "approved"),
    [reports],
  );
  const pendingTotals = useMemo(
    () => plans.concat(reports).filter((item) => item.status === "pending"),
    [plans, reports],
  );

  const dashboardCards = [
    {
      id: 1,
      title: "Ngân hàng mục tiêu",
      desc: "Kho mục tiêu theo từng lĩnh vực phát triển.",
      value: targets.length,
      icon: "bi-bullseye",
      type: "blue",
      navigate: "bank",
      subTitle: "Kho mục tiêu theo từng lĩnh vực phát triển",
    },
    {
      id: 2,
      title: "Kế hoạch can thiệp",
      desc: "Danh sách kế hoạch can thiệp đã tạo.",
      value: approvedPlans.length,
      icon: "bi-calendar3",
      type: "yellow",
      navigate: "plan",
      subTitle: "Danh sách kế hoạch can thiệp theo từng tháng",
    },
    {
      id: 3,
      title: "Báo cáo can thiệp",
      desc: "Danh sách báo cáo đã thực hiện.",
      value: approvedReports.length,
      icon: "bi-file-earmark-bar-graph-fill",
      type: "blue",
      navigate: "report",
      subTitle: "Danh sách báo cáo can thiệp theo từng tháng",
    },
    {
      id: 4,
      title: "Chờ duyệt",
      desc: "Kế hoạch và báo cáo đang chờ duyệt.",
      value: pendingTotals.length,
      icon: "bi-clock",
      type: "yellow",
      navigate: "pending",
      subTitle: "Các kế hoạch và báo cáo đang chờ Giáo viên quản lý duyệt",
    },
    {
      id: 5,
      title: "Giỏ mục tiêu",
      desc: "Các mục tiêu đã chọn chờ tạo kế hoạch.",
      value: carts.length,
      icon: "bi-cart3",
      type: "blue",
      navigate: "cart",
      subTitle:
        "Danh sách mục tiêu đã chọn. Bạn có thể tạo kế hoạch can thiệp từ giỏ mục tiêu",
    },
  ];
  const hasNickNameNotInFullName = Boolean(
    child?.shortName &&
      !(child.fullName || "")
        .toLowerCase()
        .includes(child.shortName.trim().toLowerCase()),
  );

  return (
    <>
      <section className="child-info-card">
        <div className="child-title-row">
          <div className="child-title-left">
            <span className="child-title-icon">
              <i className="bi bi-person-bounding-box" />
            </span>
            <h2>Thông tin trẻ</h2>
          </div>

          {canEditChild && (
            <button
              type="button"
              className="child-edit-btn"
              onClick={() => setShowEditModal(true)}
            >
              <i className="bi bi-pencil-square" />
              <span>Sửa</span>
            </button>
          )}
        </div>

        <div className="child-content">
          <img
            className="child-avatar"
            src={child?.avatar || icon512}
            alt="child-avatar"
          />
          <div className="child-detail">
            <div className="child-name-line">
              <h3>
                {child?.fullName}
                {hasNickNameNotInFullName ? ` (${child?.shortName})` : ""}
              </h3>
              {child?.gender && <span>{child.gender}</span>}
            </div>
            <div className="child-meta-list">
              <p>
                <i className="bi bi-calendar2-week" /> Ngày sinh: {child?.birth || "Chưa rõ"}
              </p>
              <p>
                <i className="bi bi-cake2" /> {calculateAgeText(child?.birth)}
              </p>
              {child?.parentName && (
                <p>
                  <i className="bi bi-people" /> PH: {child.parentName}
                  {child.parentPhone ? ` · ${child.parentPhone}` : ""}
                </p>
              )}
              {!child?.parentName && child?.parentPhone && (
                <p>
                  <i className="bi bi-telephone" /> {child.parentPhone}
                </p>
              )}
              {child?.address && (
                <p>
                  <i className="bi bi-geo-alt" /> {child.address}
                </p>
              )}
            </div>
            {child?.note && (
              <p className="child-note-text">
                <i className="bi bi-journal-text" /> {child.note}
              </p>
            )}
          </div>

          <div className="child-art">
            <i className="bi bi-puzzle-fill puzzle p1" />
            <i className="bi bi-person-arms-up figure" />
            <i className="bi bi-puzzle-fill puzzle p2" />
          </div>
        </div>
      </section>

      <section className="general-grid">
        {dashboardCards
          .filter((item) => !isManagerOnly || item.navigate !== "cart")
          .map((item) => (
            <GeneralCard key={item.id} item={item} />
          ))}
      </section>

      <EditChildInfoModal
        show={showEditModal}
        child={child}
        onClose={() => setShowEditModal(false)}
      />
    </>
  );
}
