import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { handleToastError, handleToastSuccess } from "../../constants/handleToast";
import HomeworkCard from "../../parent/HomeworkCard";
import MessageThread from "../../parent/MessageThread";
import { generateParentPassword, PARENT_USERNAME_RE, suggestParentUsername } from "../../parent/parentAccount";
import {
  deleteHomework,
  deleteParentAccount,
  errorText,
  fetchParentHub,
  formatDateTime,
  Homework,
  ParentHubData,
  saveHomework,
  saveParentAccount,
  staffSendParentMessage,
} from "../../parent/parentApi";
import "../../parent/parent.css";
import { useChildStore, usePlanStore, useReportStore, useTitleNavbarStore, useUserStore } from "../../zustand";

type Credentials = { username: string; password: string };

/** Text the admin sends to the family (Zalo/SMS) after creating or resetting the login. */
const credentialText = (c: Credentials, childName: string) =>
  [
    `Cổng phụ huynh Trung tâm Demo — bé ${childName}`,
    `Trang đăng nhập: ${window.location.origin}/login`,
    `Tên đăng nhập: ${c.username}`,
    `Mật khẩu: ${c.password}`,
    "Ba mẹ có thể đổi mật khẩu sau khi đăng nhập.",
  ].join("\n");

function AccountCard({
  childId,
  childName,
  data,
  onChange,
}: {
  childId: string;
  childName: string;
  data: ParentHubData;
  onChange: (account: ParentHubData["account"]) => void;
}) {
  const account = data.account;
  const [mode, setMode] = useState<"view" | "create" | "edit">("view");
  const [form, setForm] = useState({ username: "", password: "", displayName: "" });
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<Credentials | null>(null);

  const startCreate = () => {
    setForm({
      username: suggestParentUsername(childName),
      password: generateParentPassword(),
      displayName: `Phụ huynh bé ${childName}`,
    });
    setMode("create");
  };
  const startEdit = () => {
    setForm({ username: account?.username || "", password: "", displayName: account?.displayName || "" });
    setMode("edit");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const username = form.username.trim().toLowerCase();
    if (!PARENT_USERNAME_RE.test(username)) {
      return handleToastError("Tên đăng nhập 3–30 ký tự, bắt đầu bằng chữ, chỉ gồm chữ thường không dấu, số, dấu . _ -");
    }
    if ((mode === "create" || form.password) && form.password.length < 6) {
      return handleToastError("Mật khẩu cần ít nhất 6 ký tự.");
    }
    setBusy(true);
    try {
      const res = await saveParentAccount({
        childId,
        username,
        password: form.password || undefined,
        displayName: form.displayName,
      });
      onChange(res.account);
      if (res.created || res.passwordChanged) setShown({ username: res.account.username, password: form.password });
      handleToastSuccess(res.created ? "Đã tạo tài khoản phụ huynh." : "Đã lưu tài khoản phụ huynh.");
      setMode("view");
    } catch (err) {
      handleToastError(errorText(err, "Lưu tài khoản thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Xoá tài khoản phụ huynh này? Phụ huynh sẽ không đăng nhập được nữa (tin nhắn và bài tập vẫn giữ).")) return;
    setBusy(true);
    try {
      await deleteParentAccount(childId);
      onChange(null);
      setShown(null);
      handleToastSuccess("Đã xoá tài khoản phụ huynh.");
    } catch (err) {
      handleToastError(errorText(err, "Xoá tài khoản thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const copy = async (c: Credentials) => {
    try {
      await navigator.clipboard.writeText(credentialText(c, childName));
      handleToastSuccess("Đã chép thông tin đăng nhập — dán vào Zalo gửi phụ huynh.");
    } catch {
      handleToastError("Không chép được, hãy bôi đen và chép tay.");
    }
  };

  return (
    <section className="pp-card ph-account">
      <h3>
        <i className="bi bi-person-badge" /> Tài khoản phụ huynh
      </h3>

      {shown && (
        <div className="ph-cred">
          <p>
            <b>Gửi thông tin này cho phụ huynh</b> (mật khẩu chỉ hiện một lần):
          </p>
          <pre>{credentialText(shown, childName)}</pre>
          <div className="ph-actions">
            <button type="button" className="pp-btn" onClick={() => copy(shown)}>
              <i className="bi bi-clipboard" /> Chép để gửi Zalo
            </button>
            <button type="button" className="pp-btn pp-btn-ghost" onClick={() => setShown(null)}>
              Đã gửi xong
            </button>
          </div>
        </div>
      )}

      {mode === "view" &&
        (account ? (
          <>
            <dl className="ph-dl">
              <dt>Tên đăng nhập</dt>
              <dd>
                <b>{account.username}</b>
              </dd>
              <dt>Tên hiển thị</dt>
              <dd>{account.displayName}</dd>
              <dt>Tạo lúc</dt>
              <dd>{formatDateTime(account.createAt) || "–"}</dd>
              <dt>Mở gần nhất</dt>
              <dd>{account.lastSeenAt ? formatDateTime(account.lastSeenAt) : "Chưa đăng nhập lần nào"}</dd>
            </dl>
            {data.canManageAccount ? (
              <div className="ph-actions">
                <button type="button" className="pp-btn pp-btn-ghost" onClick={startEdit} disabled={busy}>
                  <i className="bi bi-pencil" /> Sửa / đặt lại mật khẩu
                </button>
                <button type="button" className="pp-btn pp-btn-danger" onClick={remove} disabled={busy}>
                  <i className="bi bi-trash" /> Xoá tài khoản
                </button>
              </div>
            ) : (
              <p className="pp-muted">Phụ huynh quên mật khẩu? Liên hệ admin để đặt lại.</p>
            )}
          </>
        ) : data.canManageAccount ? (
          <>
            <p className="pp-muted">
              Bé chưa có tài khoản cho phụ huynh. Tạo tài khoản để ba mẹ xem kế hoạch, báo cáo đã duyệt, tiến bộ, bài tập và
              nhắn với giáo viên.
            </p>
            <button type="button" className="pp-btn" onClick={startCreate}>
              <i className="bi bi-person-plus" /> Tạo tài khoản phụ huynh
            </button>
          </>
        ) : (
          <p className="pp-muted">Bé chưa có tài khoản phụ huynh. Admin tạo tài khoản ở trang này.</p>
        ))}

      {mode !== "view" && (
        <form className="ph-form" onSubmit={submit}>
          <label>
            Tên đăng nhập
            <input
              value={form.username}
              maxLength={30}
              autoCapitalize="none"
              spellCheck={false}
              onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase().replace(/\s/g, "") })}
            />
            <small>Chữ thường không dấu, số, dấu . _ - (ví dụ giaanh.nguyen)</small>
          </label>
          <label>
            {mode === "create" ? "Mật khẩu" : "Mật khẩu mới (để trống nếu không đổi)"}
            <div className="ph-inline">
              <input
                value={form.password}
                maxLength={64}
                autoComplete="new-password"
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <button type="button" className="pp-btn pp-btn-ghost" onClick={() => setForm({ ...form, password: generateParentPassword() })}>
                <i className="bi bi-shuffle" /> Tạo ngẫu nhiên
              </button>
            </div>
          </label>
          <label>
            Tên hiển thị
            <input value={form.displayName} maxLength={120} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
          </label>
          <div className="ph-actions">
            <button type="button" className="pp-btn pp-btn-ghost" onClick={() => setMode("view")} disabled={busy}>
              Huỷ
            </button>
            <button type="submit" className="pp-btn" disabled={busy}>
              {busy ? "Đang lưu..." : mode === "create" ? "Tạo tài khoản" : "Lưu"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

const emptyHw = { id: "", title: "", description: "", videoUrl: "", dueDate: "" };

function HomeworkSection({
  childId,
  data,
  onChange,
}: {
  childId: string;
  data: ParentHubData;
  onChange: (list: Homework[]) => void;
}) {
  const [form, setForm] = useState<typeof emptyHw | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    if (!form.title.trim()) return handleToastError("Bài tập cần có tiêu đề.");
    setBusy(true);
    try {
      const res = await saveHomework({ childId, ...form, id: form.id || undefined });
      const others = data.homeworks.filter((h) => h.id !== res.homework.id);
      onChange([res.homework, ...others]);
      handleToastSuccess(form.id ? "Đã lưu bài tập." : "Đã giao bài tập cho phụ huynh.");
      setForm(null);
    } catch (err) {
      handleToastError(errorText(err, "Lưu bài tập thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (hw: Homework) => {
    if (!window.confirm(`Xoá bài tập "${hw.title}"?`)) return;
    try {
      await deleteHomework(hw.id);
      onChange(data.homeworks.filter((h) => h.id !== hw.id));
      handleToastSuccess("Đã xoá bài tập.");
    } catch (err) {
      handleToastError(errorText(err, "Xoá bài tập thất bại."));
    }
  };

  return (
    <section className="pp-card">
      <div className="ph-head">
        <h3>
          <i className="bi bi-house-check" /> Bài tập về nhà
        </h3>
        {data.canEditHomework && !form && (
          <button type="button" className="pp-btn" onClick={() => setForm({ ...emptyHw })}>
            <i className="bi bi-plus-lg" /> Giao bài tập
          </button>
        )}
      </div>

      {form && (
        <form className="ph-form ph-hw-form" onSubmit={submit}>
          <label>
            Tiêu đề
            <input value={form.title} maxLength={200} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ví dụ: Tập chỉ tay đòi đồ vật" />
          </label>
          <label>
            Hướng dẫn cho ba mẹ
            <textarea
              rows={4}
              maxLength={4000}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Cách tập, số lần mỗi ngày, lưu ý..."
            />
          </label>
          <div className="ph-grid2">
            <label>
              Link video (YouTube, Drive...)
              <input value={form.videoUrl} maxLength={500} onChange={(e) => setForm({ ...form, videoUrl: e.target.value })} placeholder="https://youtu.be/..." />
            </label>
            <label>
              Hạn làm (không bắt buộc)
              <input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </label>
          </div>
          <div className="ph-actions">
            <button type="button" className="pp-btn pp-btn-ghost" onClick={() => setForm(null)} disabled={busy}>
              Huỷ
            </button>
            <button type="submit" className="pp-btn" disabled={busy}>
              {busy ? "Đang lưu..." : form.id ? "Lưu bài tập" : "Giao bài tập"}
            </button>
          </div>
        </form>
      )}

      {data.homeworks.length === 0 && !form ? (
        <p className="pp-muted">Chưa giao bài tập nào cho bé.</p>
      ) : (
        <div className="hw-list">
          {data.homeworks.map((hw) => (
            <HomeworkCard
              key={hw.id}
              hw={hw}
              actions={
                data.canEditHomework && (
                  <>
                    <button
                      type="button"
                      className="pp-btn pp-btn-ghost"
                      onClick={() =>
                        setForm({ id: hw.id, title: hw.title, description: hw.description, videoUrl: hw.videoUrl, dueDate: hw.dueDate })
                      }
                    >
                      <i className="bi bi-pencil" /> Sửa
                    </button>
                    <button type="button" className="pp-btn pp-btn-danger" onClick={() => remove(hw)}>
                      <i className="bi bi-trash" /> Xoá
                    </button>
                  </>
                )
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * "Phụ huynh" tab of a child: the parent login (admin manages it), homework
 * for the family (teachers of the child + admin) and the chat with the family
 * (everyone who can open the child, managers included).
 */
export default function ParentHubPage() {
  const { childId } = useParams();
  const storeChild = useChildStore((s) => s.child);
  const child = storeChild?.id === childId ? storeChild : null;
  const user = useUserStore((s) => s.user);
  const plans = usePlanStore((s) => s.plans);
  const reports = useReportStore((s) => s.reports);
  const setTitleNavbar = useTitleNavbarStore((s) => s.setTitleNavbar);
  const [data, setData] = useState<ParentHubData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setTitleNavbar({
      title: "Phụ huynh",
      subTitle: child ? `${child.fullName} · tài khoản, bài tập về nhà và trao đổi với gia đình` : "Tài khoản, bài tập về nhà và trao đổi với gia đình",
    });
  }, [child, setTitleNavbar]);

  const load = useCallback(async () => {
    if (!childId) return;
    try {
      const res = await fetchParentHub(childId);
      setData(res);
      setError("");
    } catch (err) {
      setError(errorText(err, "Không tải được dữ liệu phụ huynh."));
    }
  }, [childId]);

  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  const refOptions = useMemo(
    () => [
      ...(reports || [])
        .filter((r) => r.childId === childId && r.status === "approved")
        .map((r) => ({ value: `report:${r.id}`, label: `Báo cáo ${r.title}` })),
      ...(plans || [])
        .filter((p) => p.childId === childId && p.status === "approved")
        .map((p) => ({ value: `plan:${p.id}`, label: `Kế hoạch ${p.title}` })),
    ],
    [plans, reports, childId],
  );

  if (!childId) return null;
  if (error) {
    return (
      <section className="ph-page">
        <div className="pp-empty">
          <i className="bi bi-exclamation-triangle" />
          <h3>Không tải được</h3>
          <p>{error}</p>
          <button type="button" className="pp-btn" onClick={load}>
            Thử lại
          </button>
        </div>
      </section>
    );
  }
  if (!data) {
    return (
      <section className="ph-page">
        <div className="pp-loading">
          <span className="pt-spin" /> Đang tải...
        </div>
      </section>
    );
  }

  const childName = child?.fullName || "";

  return (
    <section className="ph-page">
      <div className="ph-grid">
        <div className="ph-col">
          <AccountCard
            childId={childId}
            childName={childName}
            data={data}
            onChange={(account) => setData((d) => d && { ...d, account })}
          />
          {user?.role === "admin" && (
            <Link to="/app/thong-bao" className="pp-card ph-link-card">
              <i className="bi bi-megaphone" />
              <span>
                <strong>Thông báo của trung tâm</strong>
                <small>Đăng thông báo cho tất cả phụ huynh hoặc từng bé</small>
              </span>
              <i className="bi bi-chevron-right" />
            </Link>
          )}
          <section className="pp-card">
            <div className="ph-head">
              <h3>
                <i className="bi bi-chat-heart" /> Trao đổi với phụ huynh
              </h3>
              <button type="button" className="pp-link" onClick={load}>
                <i className="bi bi-arrow-clockwise" /> Làm mới
              </button>
            </div>
            <MessageThread
              messages={data.messages}
              viewerIsParent={false}
              refOptions={refOptions}
              canSend
              placeholder="Trả lời phụ huynh..."
              emptyText={data.account ? "Chưa có tin nhắn nào với phụ huynh." : "Phụ huynh chưa có tài khoản, nhưng cô vẫn có thể để lại lời nhắn."}
              onSend={async (text, refType, refId) => {
                try {
                  const res = await staffSendParentMessage({ childId, text, refType, refId });
                  setData((d) => d && { ...d, messages: [...d.messages, res.message] });
                } catch (err) {
                  handleToastError(errorText(err, "Chưa gửi được tin nhắn."));
                  throw err;
                }
              }}
            />
          </section>
        </div>
        <div className="ph-col">
          <HomeworkSection childId={childId} data={data} onChange={(homeworks) => setData((d) => d && { ...d, homeworks })} />
        </div>
      </div>
    </section>
  );
}
