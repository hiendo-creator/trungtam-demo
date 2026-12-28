import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "../../firebase/firestore";
import { httpsCallable } from "../../firebase/functions";
import moment from "moment";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { describeRow, sortRowsByBank, useBankIndex } from "../../constants/bankOrder";
import { handleTimeStampFirestore } from "../../constants/convertTimeStamp";
import { addDocData } from "../../constants/firebase/addDocData";
import { touchMeta } from "../../constants/firebase/touchMeta";
import { updateDocData } from "../../constants/firebase/updateDocData";
import {
  handleToastError,
  handleToastSuccess,
} from "../../constants/handleToast";
import { calculateAgeText, icon512 } from "../../constants/info";
import { db, functions } from "../../firebase.config";
import { PlanTaskModel } from "../../models";
import {
  useCartEditStore,
  useCartStore,
  useChildStore,
  useCommentStore,
  useFieldStore,
  useLoadingOverLayStore,
  usePlanStore,
  useSelectNavbarStore,
  useTargetStore,
  useTeacherStore,
  useUserStore,
} from "../../zustand";
import CommentModal from "../modal/comment/CommentModal";
import "./PlanDetailPage.css";
import PlanTaskRow from "./PlanTaskRow";

export default function PlanDetailPage() {
  const [showComment, setShowComment] = useState(false);

  const { setLoadingOverLay } = useLoadingOverLayStore();

  const location = useLocation();
  const { id: planIdParam } = useParams();
  const { targets } = useTargetStore();
  const { fields } = useFieldStore();
  const { child } = useChildStore();
  const { user } = useUserStore();
  const isAdmin = user?.role === "admin";
  const [planTasks, setPlanTasks] = useState<PlanTaskModel[]>([]);
  const { teachers } = useTeacherStore();
  const { plans, editPlan, removePlan } = usePlanStore();
  // Prefer the live store copy (kept fresh by Dashboard) over the router state.
  const plan: any = plans.find((p) => p.id === planIdParam) || location.state?.plan;
  const planId: string | undefined = plan?.id;
  const childManagerIds = child?.managerIds || plan?.managerIds || [];
  const childTeacherIds = child?.teacherIds || plan?.teacherIds || [];
  const isChildManager = Boolean(
    user?.id && childManagerIds.includes(user.id),
  );
  const isAssignedTeacher = Boolean(
    user?.id && childTeacherIds.includes(user.id),
  );
  const canEditOrDeletePlan = Boolean(isAdmin || isAssignedTeacher);
  const canApprove = isChildManager || isAdmin;
  const canComment =
    isChildManager ||
    isAdmin ||
    ["Phó Giám đốc", "Giám đốc"].includes(user?.position as string);
  const navigate = useNavigate();
  const { setSelectNavbar } = useSelectNavbarStore();
  const isPending = plan?.status === "pending";
  const { setCarts } = useCartStore();
  const { setCartEdit } = useCartEditStore();
  const [showDelete, setShowDelete] = useState(false);
  const { addComment, comments } = useCommentStore();
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [savingNotes, setSavingNotes] = useState(false);

  useEffect(() => {
    const initial: Record<string, string> = {};
    planTasks.forEach((pt) => {
      initial[pt.id] = pt.note || "";
    });
    setNoteMap(initial);
  }, [planTasks]);

  const dirtyTaskIds = useMemo(() => {
    return planTasks
      .filter((pt) => (noteMap[pt.id] ?? pt.note ?? "").trim() !== (pt.note || "").trim())
      .map((pt) => pt.id);
  }, [planTasks, noteMap]);

  const myComments = useMemo(() => {
    if (!plan) return [];
    return comments.filter((cmt) => cmt._id === plan.id);
  }, [comments, plan]);

  const teacherMap = useMemo(() => {
    const map: any = {};
    teachers.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [teachers]);
  const targetMap = useMemo(() => {
    const map: any = {};
    targets.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [targets]);
  const fieldMap = useMemo(() => {
    const map: any = {};
    fields.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [fields]);

  const hasFullAccess = isAdmin || isChildManager;

  // Fetch rows once per plan id (not every time the plan object is refreshed).
  useEffect(() => {
    if (!planId) return;
    let cancelled = false;
    const constraints = hasFullAccess
      ? [where("planId", "==", planId)]
      : [
          where("teacherIds", "array-contains", user?.id),
          where("planId", "==", planId),
        ];
    getDocs(query(collection(db, "planTasks"), ...constraints))
      .then((snap) => {
        if (cancelled) return;
        setPlanTasks(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })) as PlanTaskModel[],
        );
      })
      .catch((err) => console.error("[PlanDetail] planTasks", err));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId, hasFullAccess]);

  // Bank v2: rows in field -> skill -> target order; names from the snapshot
  // saved on the plan (older rows fall back to the bank).
  const bankIndex = useBankIndex();
  const groupedPlanTasks = useMemo(
    () => sortRowsByBank(planTasks, bankIndex) as PlanTaskModel[],
    [planTasks, bankIndex],
  );
  const planTaskInfo = useMemo(() => {
    const map = new Map<string, ReturnType<typeof describeRow>>();
    planTasks.forEach((pt) => map.set(pt.id, describeRow(pt, bankIndex)));
    return map;
  }, [planTasks, bankIndex]);

  // ----------------
  const handleExportWordKH = async () => {
    setLoadingOverLay(true);
    try {
      const items = groupedPlanTasks.map((planTask: PlanTaskModel) => {
        const info = planTaskInfo.get(planTask.id) || describeRow(planTask, bankIndex);
        return {
          field: info.fieldName,
          target: info.skillName ? `Kỹ năng: ${info.skillName}\n${info.targetName}` : info.targetName,
          intervention: planTask.intervention,
          content: planTask.content,
          note: (canEditOrDeletePlan ? noteMap[planTask.id] ?? planTask.note : planTask.note) || "",
        };
      });
      // Lazy-load docx/file-saver only when exporting.
      const { exportPlanDocx } = await import("../../constants/exportPlanDocx");
      await exportPlanDocx({
        rows: items,
        title: (plan.title || "").trim(),
        child: child?.fullName,
        // Sign with the plan author, not whoever clicks export.
        teacher: teacherMap[plan.authorId]?.fullName || user?.fullName,
      });
    } catch (err) {
      console.error(err);
      handleToastError("Xuất file Word thất bại !");
    } finally {
      setLoadingOverLay(false);
    }
  };
  const handleDeletePlan = async () => {
    if (!plan) return;

    setShowDelete(false);
    setLoadingOverLay(true);

    try {
      const res: any = await httpsCallable(
        functions,
        "deletePlan",
      )({
        planId: plan.id,
      });

      const deleted = res.data?.deleted || {};

      removePlan(plan.id);

      handleToastSuccess(
        `Đã xoá kế hoạch thành công cùng ${deleted.planTasks ?? 0} chi tiết kế hoạch, ` +
          `${deleted.reports ?? 0} báo cáo, ${deleted.reportTasks ?? 0} chi tiết báo cáo, ` +
          `${deleted.reportSaveds ?? 0} bản lưu báo cáo, ${deleted.comments ?? 0} góp ý`,
      );

      navigate("../pending");
      setSelectNavbar("pending");
    } catch (err: any) {
      console.error(err);

      if (err.code === "functions/permission-denied") {
        handleToastError("Bạn không có quyền xoá kế hoạch");
      } else {
        handleToastError("Không thể xoá kế hoạch");
      }
    } finally {
      setLoadingOverLay(false);
    }
  };
  const handleApproved = () => {
    setLoadingOverLay(true);
    updateDocData({
      nameCollect: "plans",
      id: plan.id,
      valueUpdate: { status: "approved", updateById: user?.id },
      metaDoc: "plans",
    })
      .then(() => {
        // Update the store only once the server accepted the change.
        editPlan(plan.id, { status: "approved" });
        setLoadingOverLay(false);
        navigate("../pending");
        setSelectNavbar("pending");
        handleToastSuccess("Kế hoạch được duyệt thành công !");
      })
      .catch((error) => {
        setLoadingOverLay(false);
        handleToastError("Duyệt kế hoạch thất bại !");
        console.log(error);
      });
  };
  const handleEditPlan = () => {
    const convertPlanTasksToCarts = planTasks.map((_) => {
      const { targetId, planId, ...newPlanTask } = _;
      return {
        ...newPlanTask,
        targetId: _.targetId,
        fieldId: planTaskInfo.get(_.id)?.fieldId || "",
        name: planTaskInfo.get(_.id)?.targetName || "",
      };
    });
    setCarts(convertPlanTasksToCarts);
    setCartEdit(plan.id);
    setSelectNavbar("cart");
  };
  const handleSaveTaskNotes = async () => {
    if (!plan || !canEditOrDeletePlan || dirtyTaskIds.length === 0) return;
    setSavingNotes(true);
    try {
      await Promise.all(
        dirtyTaskIds.map((taskId) => {
          const trimmed = (noteMap[taskId] || "").trim().slice(0, 2000);
          return updateDoc(doc(db, "planTasks", taskId), {
            note: trimmed,
            updateAt: serverTimestamp(),
          });
        }),
      );
      await touchMeta("plans");
      setPlanTasks((prev) =>
        prev.map((pt) =>
          dirtyTaskIds.includes(pt.id)
            ? { ...pt, note: (noteMap[pt.id] || "").trim().slice(0, 2000) }
            : pt,
        ),
      );
      handleToastSuccess("Đã lưu nhận xét các mục tiêu!");
    } catch (err) {
      console.error(err);
      handleToastError("Lưu nhận xét thất bại!");
    } finally {
      setSavingNotes(false);
    }
  };

  const handleSaveComment = async (val: string) => {
    setLoadingOverLay(true);
    try {
      const ref = doc(collection(db, "comments"));
      const newComment = {
        _id: plan.id,
        authorId: user?.id || "",
        childId: child?.id || "",
        content: val,
        createAt: Date.now(),
        id: ref.id,
        teacherIds: plan.teacherIds,
        managerIds: childManagerIds,
        type: "KH",
        updateAt: Date.now(),
      };

      // customId keeps the stored `id` equal to the real document id.
      await addDocData({
        nameCollect: "comments",
        customId: ref.id,
        value: {
          ...newComment,
          createAt: serverTimestamp(),
          updateAt: serverTimestamp(),
        },
        metaDoc: "comments",
      });
      addComment(newComment);

      await updateDocData({
        nameCollect: "plans",
        id: plan.id,
        metaDoc: "plans",
        valueUpdate: {
          comment: val,
          updateById: user?.id,
        },
      });
      editPlan(plan.id, { comment: val });
    } catch (err) {
      console.error(err);
      handleToastError("Gửi góp ý thất bại !");
    } finally {
      setLoadingOverLay(false);
    }
  };
  if (!plan) {
    return (
      <section className="detail-card student-card">
        <p style={{ margin: 0 }}>Đang tải hoặc không tìm thấy kế hoạch.</p>
      </section>
    );
  }

  return (
    <>
      <section className="detail-card student-card">
        <div className="student-left">
          <img className="child-avatar" src={child?.avatar  || icon512} alt="child" />
          <div>
            <div className="student-name-row">
              <h2>{child?.fullName}</h2>
              <span className={`status-badge ${plan?.status}`}>
                {isPending ? "Chờ duyệt" : "Đã duyệt"}
              </span>
            </div>
            <div className="child-meta">
              <span>
                <i className="bi bi-calendar2-week" /> {child?.birth}
              </span>
              <span>
                <i className="bi bi-gender-male" /> {child?.gender}
              </span>
              <span>
                <i className="bi bi-people" /> {calculateAgeText(child?.birth)}
              </span>
            </div>
          </div>
        </div>

        <div className="detail-actions">
          {isPending && (
            <>
              {canComment && (
                <button
                  className="outline-btn blue"
                  onClick={() => setShowComment(true)}
                >
                  <i className="bi bi-chat-square-text" /> Góp ý
                </button>
              )}
              {canEditOrDeletePlan && (
                <>
                  <button
                    className="outline-btn red"
                    onClick={() => setShowDelete(true)}
                  >
                    <i className="bi bi-trash" /> Xóa
                  </button>
                  <Link
                    to={"../cart"}
                    className="outline-btn yellow"
                    style={{ textDecoration: "none" }}
                    onClick={handleEditPlan}
                  >
                    <i className="bi bi-pencil" /> Chỉnh sửa
                  </Link>
                </>
              )}
              {canApprove && (
                <button
                  className="outline-btn pink"
                  style={{ textDecoration: "none" }}
                  onClick={handleApproved}
                >
                  <i className="bi-patch-check-fill" /> Duyệt
                </button>
              )}
            </>
          )}
          {!isPending && (
            <button className="export-btn" onClick={handleExportWordKH}>
              <i className="bi bi-download" /> Xuất file
            </button>
          )}
        </div>

        <div className="plan-info-grid">
          <div>
            <b>Kế hoạch:</b>
            <span>Kế hoạch can thiệp cá nhân tháng {plan?.title}</span>
          </div>
          <div>
            <b>Ngày tạo:</b>
            <span>
              {typeof plan?.createAt === "number"
                ? moment(plan?.createAt).format("HH:mm:ss DD/MM/YYYY")
                : moment(handleTimeStampFirestore(plan?.createAt)).format(
                    "HH:mm:ss DD/MM/YYYY",
                  )}
            </span>
          </div>
          {/* <div>
            <b>Tần suất</b>
            <span>3 buổi/tuần</span>
          </div> */}
          <div>
            <b>GV thực hiện:</b>
            <span>
              <img src={teacherMap[plan?.authorId]?.avatar || icon512} alt="teacher" />
              {teacherMap[plan?.authorId]?.fullName}
            </span>
          </div>
          {childManagerIds.length > 0 && (
            <div>
              <b>GV quản lý duyệt:</b>
              <span>
                {childManagerIds
                  .map((id: string) => teacherMap[id]?.fullName)
                  .filter(Boolean)
                  .join(", ") || "Đã phân công"}
              </span>
            </div>
          )}
        </div>
      </section>

      <section className="detail-card task-card">
        <div className="plan-section-head">
          <h3 className="section-title" style={{ margin: 0 }}>Danh sách mục tiêu</h3>
          {canEditOrDeletePlan && dirtyTaskIds.length > 0 && (
            <button
              type="button"
              className="plan-note-save"
              disabled={savingNotes}
              onClick={handleSaveTaskNotes}
            >
              <i className="bi bi-check2" />
              {savingNotes ? "Đang lưu..." : `Lưu nhận xét (${dirtyTaskIds.length})`}
            </button>
          )}
        </div>
        <div className="plan-table">
          <div className="plan-table-head">
            <span>STT</span>
            <span>Mục tiêu</span>
            <span>Lĩnh vực</span>
            <span>Mức độ hỗ trợ</span>
            <span>Nội dung can thiệp</span>
            <span>Nhận xét</span>
          </div>
          <div className="plan-table-body">
            {groupedPlanTasks.map((item, index) => (
              <PlanTaskRow
                key={item.id}
                item={item}
                index={index}
                info={planTaskInfo.get(item.id)}
                targetMap={targetMap}
                fieldMap={fieldMap}
                noteValue={noteMap[item.id] ?? item.note ?? ""}
                canEditNote={canEditOrDeletePlan}
                onChangeNote={(taskId: string, val: string) =>
                  setNoteMap((prev) => ({ ...prev, [taskId]: val }))
                }
              />
            ))}
          </div>
        </div>
      </section>

      {isPending && myComments.length > 0 && (
        <section className="review-grid">
          <div className="detail-card review-card">
            <div className="review-head">
              <h3>Góp ý gần nhất</h3>
              {/* <span className="status-badge approved">Đã duyệt</span> */}
            </div>
            {myComments[0] && (
              <>
                <div className="review-person">
                  <img
                    src={teacherMap[myComments[0].authorId]?.avatar || icon512}
                    alt="reviewer"
                  />
                  <div>
                    <strong>
                      Cô {teacherMap[myComments[0].authorId]?.fullName}{" "}
                    </strong>
                    <span>{teacherMap[myComments[0].authorId]?.position}</span>
                  </div>
                  <time>
                    {typeof myComments[0]?.createAt === "number"
                      ? moment(myComments[0]?.createAt).format(
                          "HH:mm:ss DD/MM/YYYY",
                        )
                      : moment(
                          handleTimeStampFirestore(myComments[0]?.createAt),
                        ).format("HH:mm:ss DD/MM/YYYY")}
                  </time>
                </div>
                <p>{myComments[0].content}</p>
              </>
            )}
          </div>
          <div className="detail-card history-card">
            <div className="review-head">
              <h3>Lịch sử góp ý</h3>
              <button onClick={() => setShowComment(true)}>
                Danh sách góp ý
              </button>
            </div>
            <ul>
              <li>
                <i className="bi bi-chat-square-text blue-text" /> Tất cả góp ý{" "}
                <b>{myComments.length}</b>
              </li>
              {/* <li>
              <i className="bi bi-check2-circle green-text" /> Đã duyệt <b>1</b>
            </li>
            <li>
              <i className="bi bi-pencil-square yellow-text" /> Yêu cầu chỉnh
              sửa <b>2</b>
            </li>
            <li>
              <i className="bi bi-chat-left-dots orange-text" /> Đang chờ phản
              hồi <b>0</b>
            </li> */}
            </ul>
          </div>
        </section>
      )}

      {showDelete && (
        <div className="custom-modal-backdrop">
          <div className="custom-modal">
            {/* Title */}
            <h5 className="fw-black text-danger mb-2">Xác nhận xoá kế hoạch</h5>

            {/* Description */}
            <p className="text-green-muted small">
              Hành động này sẽ xoá toàn bộ nội dung kế hoạch và không thể khôi
              phục.
            </p>

            {/* Plan info */}
            <div className="plan-delete-box mt-2">
              <div className="small">
                <strong>Tháng:</strong> {plan.title}
              </div>
              <div className="small">
                <strong>Mã kế hoạch:</strong> {plan.id}
              </div>
            </div>

            {/* Actions */}
            <div className="d-flex gap-2 justify-content-end mt-3">
              <button
                className="btn action-btn-soft"
                onClick={() => setShowDelete(false)}
              >
                Huỷ
              </button>

              <button
                className="btn action-btn-danger"
                onClick={handleDeletePlan}
              >
                <i className="bi bi-trash me-2" />
                Xoá kế hoạch
              </button>
            </div>
          </div>
        </div>
      )}

      <CommentModal
        show={showComment}
        onClose={() => setShowComment(false)}
        plan={plan}
        handleSaveComment={(val) => handleSaveComment(val)}
        comments={myComments}
        teacherMap={teacherMap}
        title="Danh sách góp ý"
        type="KH"
      />
    </>
  );
}
