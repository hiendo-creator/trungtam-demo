import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { handleToastError, handleToastSuccess } from "../../constants/handleToast";
import { icon192 } from "../../constants/info";
import { useFirestoreWithMetaCondition } from "../../constants/useFirestoreWithMetaCondition";
import { ChildrenModel } from "../../models";
import {
  Announcement,
  deleteAnnouncement,
  errorText,
  formatDateTime,
  listAnnouncements,
  saveAnnouncement,
} from "../../parent/parentApi";
import "../../parent/parent.css";
import { useUserStore } from "../../zustand";

type Form = {
  id: string;
  title: string;
  body: string;
  audience: "all" | "children";
  childIds: string[];
  pinned: boolean;
};

const emptyForm: Form = { id: "", title: "", body: "", audience: "all", childIds: [], pinned: false };

/** Admin: notices shown on the parent portal, to every family or to chosen children. */
export default function AnnouncementsPage() {
  const user = useUserStore((s) => s.user);
  const isAdmin = user?.role === "admin";
  const [items, setItems] = useState<Announcement[] | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");

  // Same query + key as the admin children list (shared cache).
  const { data: children } = useFirestoreWithMetaCondition<ChildrenModel>({
    key: "admin_childrenCache",
    id: isAdmin ? user?.id : undefined,
    metaDoc: "children",
    nameCollect: "children",
    condition: [],
  });
  const childName = useMemo(
    () => new Map((children || []).map((c: ChildrenModel) => [c.id, c.fullName])),
    [children],
  );

  useEffect(() => {
    document.title = "Thông báo phụ huynh | Trung tâm Demo";
    if (!isAdmin) return;
    listAnnouncements()
      .then((res) => setItems(res.announcements))
      .catch((err) => {
        handleToastError(errorText(err, "Không tải được thông báo."));
        setItems([]);
      });
  }, [isAdmin]);

  if (user && !isAdmin) return <Navigate to="/app" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    if (!form.title.trim()) return handleToastError("Thông báo cần có tiêu đề.");
    if (form.audience === "children" && !form.childIds.length) return handleToastError("Hãy chọn ít nhất một bé.");
    setBusy(true);
    try {
      const res = await saveAnnouncement({ ...form, id: form.id || undefined });
      setItems((list) => {
        const rest = (list || []).filter((a) => a.id !== res.announcement.id);
        return [res.announcement, ...rest].sort((a, b) =>
          a.pinned === b.pinned ? b.createAt - a.createAt : a.pinned ? -1 : 1,
        );
      });
      handleToastSuccess(form.id ? "Đã lưu thông báo." : "Đã đăng thông báo cho phụ huynh.");
      setForm(null);
    } catch (err) {
      handleToastError(errorText(err, "Lưu thông báo thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (a: Announcement) => {
    if (!window.confirm(`Xoá thông báo "${a.title}"?`)) return;
    try {
      await deleteAnnouncement(a.id);
      setItems((list) => (list || []).filter((x) => x.id !== a.id));
      handleToastSuccess("Đã xoá thông báo.");
    } catch (err) {
      handleToastError(errorText(err, "Xoá thông báo thất bại."));
    }
  };

  const toggleChild = (id: string) =>
    setForm((f) => f && { ...f, childIds: f.childIds.includes(id) ? f.childIds.filter((x) => x !== id) : [...f.childIds, id] });

  const visibleChildren = (children || [])
    .filter((c: ChildrenModel) => !search.trim() || c.fullName.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a: ChildrenModel, b: ChildrenModel) => a.fullName.localeCompare(b.fullName, "vi"));

  return (
    <div className="an-page pp-page">
      <header className="an-header">
        <Link to="/app" className="an-back" aria-label="Về trang quản lý">
          <i className="bi bi-arrow-left" />
        </Link>
        <img src={icon192} alt="" width={36} height={36} />
        <div>
          <h1>Thông báo cho phụ huynh</h1>
          <p>Hiện ở trang "Tổng quan" của cổng phụ huynh. Ghim để luôn ở đầu.</p>
        </div>
        {!form && (
          <button type="button" className="pp-btn" onClick={() => setForm({ ...emptyForm })}>
            <i className="bi bi-plus-lg" /> Thông báo mới
          </button>
        )}
      </header>

      <main className="an-main">
        {form && (
          <form className="pp-card an-form" onSubmit={submit}>
            <h3>{form.id ? "Sửa thông báo" : "Thông báo mới"}</h3>
            <label>
              Tiêu đề
              <input value={form.title} maxLength={200} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ví dụ: Lịch nghỉ Tết Nguyên đán" />
            </label>
            <label>
              Nội dung
              <textarea rows={6} maxLength={5000} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
            </label>
            <fieldset className="an-audience">
              <legend>Gửi đến</legend>
              <label className="an-radio">
                <input type="radio" checked={form.audience === "all"} onChange={() => setForm({ ...form, audience: "all" })} /> Tất cả phụ huynh
              </label>
              <label className="an-radio">
                <input type="radio" checked={form.audience === "children"} onChange={() => setForm({ ...form, audience: "children" })} /> Phụ huynh
                của các bé được chọn
              </label>
            </fieldset>
            {form.audience === "children" && (
              <div className="an-children">
                <input placeholder="Tìm tên bé..." value={search} onChange={(e) => setSearch(e.target.value)} />
                <p className="pp-muted">Đã chọn {form.childIds.length} bé</p>
                <div className="an-child-list">
                  {visibleChildren.map((c: ChildrenModel) => (
                    <label key={c.id} className="an-check">
                      <input type="checkbox" checked={form.childIds.includes(c.id)} onChange={() => toggleChild(c.id)} /> {c.fullName}
                    </label>
                  ))}
                </div>
              </div>
            )}
            <label className="an-check">
              <input type="checkbox" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} /> Ghim lên đầu
            </label>
            <div className="ph-actions">
              <button type="button" className="pp-btn pp-btn-ghost" onClick={() => setForm(null)} disabled={busy}>
                Huỷ
              </button>
              <button type="submit" className="pp-btn" disabled={busy}>
                {busy ? "Đang lưu..." : form.id ? "Lưu" : "Đăng thông báo"}
              </button>
            </div>
          </form>
        )}

        {items === null ? (
          <div className="pp-loading">
            <span className="pt-spin" /> Đang tải...
          </div>
        ) : items.length === 0 ? (
          <div className="pp-empty">
            <i className="bi bi-megaphone" />
            <h3>Chưa có thông báo</h3>
            <p>Đăng thông báo nghỉ lễ, học phí, sự kiện... để phụ huynh thấy khi mở cổng phụ huynh.</p>
          </div>
        ) : (
          <ul className="an-list">
            {items.map((a) => (
              <li key={a.id} className={`pp-card ${a.pinned ? "is-pinned" : ""}`}>
                <div className="an-item-head">
                  <div>
                    {a.pinned && (
                      <span className="pp-pin">
                        <i className="bi bi-pin-angle-fill" /> Ghim
                      </span>
                    )}
                    <strong>{a.title}</strong>
                    <small>
                      {formatDateTime(a.createAt)}
                      {a.authorName ? ` · ${a.authorName}` : ""} ·{" "}
                      {a.audience === "all"
                        ? "Tất cả phụ huynh"
                        : `${(a.childIds || []).length} bé: ${(a.childIds || [])
                            .slice(0, 4)
                            .map((id) => childName.get(id) || "?")
                            .join(", ")}${(a.childIds || []).length > 4 ? "…" : ""}`}
                    </small>
                  </div>
                  <div className="ph-actions">
                    <button
                      type="button"
                      className="pp-btn pp-btn-ghost"
                      onClick={() =>
                        setForm({
                          id: a.id,
                          title: a.title,
                          body: a.body,
                          audience: a.audience,
                          childIds: a.childIds || [],
                          pinned: a.pinned,
                        })
                      }
                    >
                      <i className="bi bi-pencil" /> Sửa
                    </button>
                    <button type="button" className="pp-btn pp-btn-danger" onClick={() => remove(a)}>
                      <i className="bi bi-trash" />
                    </button>
                  </div>
                </div>
                {a.body && <p className="an-body">{a.body}</p>}
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
