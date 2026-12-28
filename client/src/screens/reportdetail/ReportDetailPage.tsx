import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
} from "../../firebase/firestore";
import { httpsCallable } from "../../firebase/functions";
import moment from "moment";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { describeRow, sortRowsByBank, useBankIndex } from "../../constants/bankOrder";
import { handleTimeStampFirestore } from "../../constants/convertTimeStamp";
import { addDocData } from "../../constants/firebase/addDocData";
import { updateDocData } from "../../constants/firebase/updateDocData";
import {
  handleToastError,
  handleToastSuccess,
} from "../../constants/handleToast";
import { calculateAgeText, icon512 } from "../../constants/info";
import { db, functions } from "../../firebase.config";
import { PlanTaskModel, ReportTaskModel } from "../../models";
import {
  useChildStore,
  useCommentStore,
  useFieldStore,
  useLoadingOverLayStore,
  useReportStore,
  useSelectNavbarStore,
  useTargetStore,
  useTeacherStore,
  useUserStore,
} from "../../zustand";
import CommentModal from "../modal/comment/CommentModal";
import "./ReportDetailPage.css";
import ReportTaskRow from "./ReportTaskRow";

export default function ReportDetailPage() {
  const [showComment, setShowComment] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const { id: reportIdParam } = useParams();
  const [reportTasks, setReportTasks] = useState<ReportTaskModel[]>([]);
  const { setLoadingOverLay } = useLoadingOverLayStore();
  const { targets } = useTargetStore();
  const { fields } = useFieldStore();
  const { child } = useChildStore();
  const { user } = useUserStore();
  const isAdmin = user?.role === "admin";
  const { reports, editReport, removeReport } = useReportStore();
  // Prefer the live store copy (kept fresh by Dashboard) over the router state,
  // which is only a snapshot taken when the card was clicked.
  const report: any =
    reports.find((r) => r.id === reportIdParam) || location.state?.report;
  const reportId: string | undefined = report?.id;
  const reportPlanId: string | undefined = report?.planId;
  const childManagerIds = child?.managerIds || report?.managerIds || [];
  const childTeacherIds = child?.teacherIds || report?.teacherIds || [];
  const isChildManager = Boolean(
    user?.id && childManagerIds.includes(user.id),
  );
  const isAssignedTeacher = Boolean(
    user?.id && childTeacherIds.includes(user.id),
  );
  const canEditOrDeleteReport = Boolean(isAdmin || isAssignedTeacher);
  const canApprove = isChildManager || isAdmin;
  const canComment =
    isChildManager ||
    isAdmin ||
    ["Phó Giám đốc", "Giám đốc"].includes(user?.position as string);
  const [planTasks, setPlanTasks] = useState<PlanTaskModel[]>([]);
  const { teachers } = useTeacherStore();
  const { setSelectNavbar } = useSelectNavbarStore();
  const isPending = report?.status === "pending";
  const [showDelete, setShowDelete] = useState(false);
  const { addComment, comments } = useCommentStore();

  const myComments = useMemo(() => {
    if (!report) return [];
    return comments.filter((cmt) => cmt._id === report.id);
  }, [comments, report]);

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
  const planTaskMap = useMemo(() => {
    const map: any = {};
    planTasks.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [planTasks]);

  const hasFullAccess = isAdmin || isChildManager;

  // Report rows: fetched once per report (not on every store refresh).
  useEffect(() => {
    if (!reportId) return;
    let cancelled = false;
    const constraints = hasFullAccess
      ? [where("reportId", "==", reportId)]
      : [
          where("teacherIds", "array-contains", user?.id),
          where("reportId", "==", reportId),
        ];
    getDocs(query(collection(db, "reportTasks"), ...constraints))
      .then((snap) => {
        if (cancelled) return;
        setReportTasks(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })) as ReportTaskModel[],
        );
      })
      .catch((err) => console.error("[ReportDetail] reportTasks", err));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportId, hasFullAccess]);

  // Plan rows (content + intervention): ONE query by planId. Previously this ran
  // one getDoc per row on every keystroke in the report textareas.
  useEffect(() => {
    if (!reportPlanId) return;
    let cancelled = false;
    const constraints = hasFullAccess
      ? [where("planId", "==", reportPlanId)]
      : [
          where("teacherIds", "array-contains", user?.id),
          where("planId", "==", reportPlanId),
        ];
    getDocs(query(collection(db, "planTasks"), ...constraints))
      .then((snap) => {
        if (cancelled) return;
        setPlanTasks(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })) as PlanTaskModel[],
        );
      })
      .catch((err) => console.error("[ReportDetail] planTasks", err));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportPlanId, hasFullAccess]);

  // Rows in the same field order as the exported .docx.
  // Bank v2: snapshot (report row, else its plan row) first, bank as fallback.
  const bankIndex = useBankIndex();
  const reportTaskInfo = useMemo(() => {
    const map = new Map<string, ReturnType<typeof describeRow>>();
    (reportTasks || []).forEach((rt) => {
      const pt: any = planTaskMap[rt.planTaskId] || {};
      map.set(
        rt.id,
        describeRow(
          {
            targetId: rt.targetId || pt.targetId,
            targetName: rt.targetName || pt.targetName,
            skillId: rt.skillId || pt.skillId,
            skillName: rt.skillName || pt.skillName,
            fieldId: rt.fieldId || pt.fieldId,
          },
          bankIndex,
        ),
      );
    });
    return map;
  }, [reportTasks, planTaskMap, bankIndex]);
  const groupedReportTasks = useMemo(() => {
    if (!reportTasks?.length) return [];
    // Sort on keys resolved via the plan row, but keep the report rows untouched.
    const keyed = reportTasks.map((rt) => ({
      rt,
      targetId: rt.targetId || planTaskMap[rt.planTaskId]?.targetId,
      skillId: reportTaskInfo.get(rt.id)?.skillId,
      fieldId: reportTaskInfo.get(rt.id)?.fieldId,
    }));
    return sortRowsByBank(keyed, bankIndex).map((k) => k.rt) as ReportTaskModel[];
  }, [reportTasks, reportTaskInfo, planTaskMap, bankIndex]);

  const handleExportWordBC = async () => {
    setLoadingOverLay(true);
    try {
      const rows = groupedReportTasks
        .map((reportTask) => {
          const pt = planTaskMap[reportTask.planTaskId];
          const targetId = pt?.targetId || reportTask.targetId;
          if (!targetId) return null;
          const info = reportTaskInfo.get(reportTask.id) || describeRow({ targetId }, bankIndex);
          return {
            intervention: pt?.intervention || "",
            content: pt?.content || "",
            field: info.fieldName,
            target: info.skillName ? `Kỹ năng: ${info.skillName}\n${info.targetName}` : info.targetName,
            total: reportTask.content,
          };
        })
        .filter(Boolean);

      // Lazy-load docx/file-saver only when exporting.
      const { exportReportDocx } = await import("../../constants/exportReportDocx");
      await exportReportDocx({
        rows: rows as any,
        title: (report.title || "").trim(),
        child: child?.fullName,
        // Sign with the report author, not whoever clicks export.
        teacher: teacherMap[report.authorId]?.fullName || user?.fullName,
      });
    } catch (err) {
      console.error(err);
      handleToastError("Xuất file Word thất bại !");
    } finally {
      setLoadingOverLay(false);
    }
  };
  const handleApproved = () => {
    setLoadingOverLay(true);
    updateDocData({
      nameCollect: "reports",
      id: report.id,
      valueUpdate: { status: "approved", updateById: user?.id },
      metaDoc: "reports",
    })
      .then(() => {
        // Update the store only once the server accepted the change.
        editReport(report.id, { status: "approved" });
        setLoadingOverLay(false);
        navigate("../pending");
        setSelectNavbar("pending");
        handleToastSuccess("Báo cáo được duyệt thành công !");
      })
      .catch((error) => {
        setLoadingOverLay(false);
        handleToastError("Duyệt báo cáo thất bại !");
        console.log(error);
      });
  };
  const handleDeleteReport = async () => {
    if (!report) return;

    setShowDelete(false);
    setLoadingOverLay(true);

    try {
      const res: any = await httpsCallable(
        functions,
        "deleteReport",
      )({
        reportId: report.id,
      });

      removeReport(report.id);

      handleToastSuccess(
        `Xóa báo cáo thành công cùng ${res.data.deletedCount} mục chi tiết báo cáo.`,
      );

      navigate("../pending");
      setSelectNavbar("pending");
    } catch (err: any) {
      console.error(err);

      if (err.code === "functions/permission-denied") {
        handleToastError("Bạn không có quyền xoá báo cáo");
      } else if (err.code === "functions/failed-precondition") {
        handleToastError("Không được xoá báo cáo đã duyệt");
      } else {
        handleToastError("Không thể xoá báo cáo");
      }
    } finally {
      setLoadingOverLay(false);
    }
  };
  const handleSaveReportTask = async () => {
    setLoadingOverLay(true);

    try {
      const res: any = await httpsCallable(
        functions,
        "updateReportTasks",
      )({
        reportId: report.id,
        reportTasks,
      });

      handleToastSuccess(
        `Đã cập nhật ${res.data.updatedCount} mục chi tiết báo cáo`,
      );
    } catch (error: any) {
      console.log(error);

      if (error.code === "functions/failed-precondition") {
        handleToastError("Báo cáo đã duyệt, không thể chỉnh sửa");
      } else {
        handleToastError("Chỉnh sửa báo cáo thất bại !");
      }
    } finally {
      setLoadingOverLay(false);
    }
  };
  const handleChangeResult = (id: string, level?: number) => {
    setReportTasks((prev: any[]) =>
      prev.map((item) => (item.id === id ? { ...item, resultLevel: level } : item)),
    );
  };
  const handleChangeTotal = (id: string, value: string) => {
    setReportTasks((prev: any[]) =>
      prev.map((item) => (item.id === id ? { ...item, content: value } : item)),
    );
  };
  const handleSaveComment = async (val: string) => {
    setLoadingOverLay(true);
    try {
      const ref = doc(collection(db, "comments"));
      const newComment = {
        _id: report.id,
        authorId: user?.id || "",
        childId: child?.id || "",
        content: val,
        createAt: Date.now(),
        id: ref.id,
        teacherIds: report.teacherIds,
        managerIds: childManagerIds,
        type: "BC",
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
        nameCollect: "reports",
        id: report.id,
        metaDoc: "reports",
        valueUpdate: {
          comment: val,
          updateById: user?.id,
        },
      });
      editReport(report.id, { comment: val });
    } catch (err) {
      console.error(err);
      handleToastError("Gửi góp ý thất bại !");
    } finally {
      setLoadingOverLay(false);
    }
  };
  if (!report) {
    return (
      <section className="detail-card student-card">
        <p style={{ margin: 0 }}>Đang tải hoặc không tìm thấy báo cáo.</p>
      </section>
    );
  }

  return (
    <>
      <section className="detail-card student-card">
        <div className="student-left">
          <img className="child-avatar" src={child?.avatar || icon512} alt="child" />
          <div>
            <div className="student-name-row">
              <h2>{child?.fullName}</h2>
              <span
                className={`status-badge ${isPending ? "pending" : "approved"}`}
              >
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

              {canEditOrDeleteReport && (
                <>
                  <button
                    className="outline-btn red"
                    onClick={() => setShowDelete(true)}
                  >
                    <i className="bi bi-trash" /> Xóa
                  </button>
                  <button
                    className="outline-btn yellow"
                    onClick={handleSaveReportTask}
                  >
                    <i className="bi bi-floppy" /> Lưu chỉnh sửa
                  </button>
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
            <button className="export-btn" onClick={handleExportWordBC}>
              <i className="bi bi-download" /> Xuất file
            </button>
          )}
        </div>

        <div className="plan-info-grid">
          <div>
            <b>Báo cáo:</b>
            <span>Báo cáo can thiệp cá nhân tháng {report.title}</span>
          </div>
          <div>
            <b>Ngày tạo:</b>
            <span>
              {typeof report?.createAt === "number"
                ? moment(report?.createAt).format("HH:mm:ss DD/MM/YYYY")
                : moment(handleTimeStampFirestore(report?.createAt)).format(
                    "HH:mm:ss DD/MM/YYYY",
                  )}
            </span>
          </div>
          <div>
            <b>GV thực hiện:</b>
            <span>
              <img src={teacherMap[report.authorId]?.avatar || icon512} alt="teacher" />
              {teacherMap[report.authorId]?.fullName}
            </span>
          </div>
        </div>
      </section>

      <section className="detail-card task-card">
        <h3 className="section-title">Chi tiết báo cáo</h3>
        <div className="plan-table">
          <div className="report-table-head">
            <span>STT</span>
            <span>Lĩnh vực / Mục tiêu</span>
            <span>Nội dung can thiệp</span>
            <span>Mức độ hỗ trợ</span>
            <span>Tổng kết</span>
          </div>
          <div className="plan-table-body">
            {groupedReportTasks.map((item, index) => (
              <ReportTaskRow
                key={item.id}
                item={item}
                index={index}
                info={reportTaskInfo.get(item.id)}
                targetMap={targetMap}
                fieldMap={fieldMap}
                planTaskMap={planTaskMap}
                onChangeTotal={handleChangeTotal}
                onChangeResult={handleChangeResult}
                isPending={isPending && canEditOrDeleteReport}
              />
            ))}
          </div>
        </div>
      </section>

      {/* <section className="detail-card summary-card">
        <h3 className="section-title">Tổng kết chung</h3>
        <p>
          Trẻ có tiến bộ ở lĩnh vực giao tiếp và vận động tinh. Cần tăng cường
          hỗ trợ kỹ năng xã hội và duy trì luyện tập các kỹ năng đã đạt được để
          ổn định và phát triển tiếp.
        </p>
      </section> */}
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
                    src={teacherMap[myComments[0]?.authorId]?.avatar}
                    alt="reviewer"
                  />
                  <div>
                    <strong>
                      Cô {teacherMap[myComments[0]?.authorId]?.fullName}
                    </strong>
                    <span>{teacherMap[myComments[0]?.authorId]?.position}</span>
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
                <p>{myComments[0].content} </p>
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

      <CommentModal
        show={showComment}
        onClose={() => setShowComment(false)}
        report={report}
        handleSaveComment={(val) => handleSaveComment(val)}
        comments={myComments}
        teacherMap={teacherMap}
        title="Danh sách góp ý"
        type="BC"
      />

      {showDelete && (
        <div className="custom-modal-backdrop">
          <div className="custom-modal">
            {/* Title */}
            <h5 className="fw-black text-danger mb-2">Xác nhận xoá báo cáo</h5>

            {/* Description */}
            <p className="text-green-muted small">
              Hành động này sẽ xoá toàn bộ nội dung báo cáo và không thể khôi
              phục.
            </p>

            {/* Plan info */}
            <div className="plan-delete-box mt-2">
              <div className="small">
                <strong>Tháng:</strong> {report.title}
              </div>
              <div className="small">
                <strong>Mã báo cáo:</strong> {report.id}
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
                onClick={handleDeleteReport}
              >
                <i className="bi bi-trash me-2" />
                Xoá báo cáo
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
