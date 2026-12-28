import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { handleToastError, handleToastSuccess } from "../constants/handleToast";
import { icon192 } from "../constants/info";
import { DEFAULT_INTERVENTIONS, levelScore } from "../constants/progress";
import { auth } from "../firebase.config";
import { EmailAuthProvider, reauthenticateWithCredential, signOut, updatePassword } from "../firebase/auth";
import HomeworkCard from "./HomeworkCard";
import MediaLibraryView from "./MediaLibraryView";
import MessageThread from "./MessageThread";
import {
  Announcement,
  errorText,
  fetchParentPortal,
  formatDate,
  formatDateTime,
  Homework,
  parentHomeworkDone,
  ParentPortalData,
  parentSendMessage,
  PortalPlan,
  PortalReport,
} from "./parentApi";
import ParentProgress, { usePortalProgress } from "./ParentProgress";
import "./parent.css";

type Tab = "home" | "plans" | "reports" | "progress" | "library" | "homework" | "chat";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "home", label: "Tổng quan", icon: "bi-house-heart" },
  { id: "library", label: "Thư viện", icon: "bi-collection-play" },
  { id: "reports", label: "Báo cáo", icon: "bi-clipboard2-data" },
  { id: "progress", label: "Tiến bộ", icon: "bi-graph-up-arrow" },
  { id: "plans", label: "Kế hoạch", icon: "bi-calendar2-check" },
  { id: "homework", label: "Bài tập", icon: "bi-house-check" },
  { id: "chat", label: "Trao đổi", icon: "bi-chat-heart" },
];

const levelNamesOf = (data: ParentPortalData | null) => {
  const names: Record<number, string> = {};
  DEFAULT_INTERVENTIONS.forEach((it) => (names[it.level] = it.name));
  Object.entries(data?.levelNames || {}).forEach(([lv, name]) => (names[Number(lv)] = name));
  return names;
};

/** Rows grouped by field, fields in bank order. */
function groupByField<T extends { fieldId: string }>(rows: T[], fields: ParentPortalData["fields"]) {
  const byId = new Map(fields.map((f) => [f.id, f]));
  const groups = new Map<string, T[]>();
  rows.forEach((r) => {
    const list = groups.get(r.fieldId) || [];
    list.push(r);
    groups.set(r.fieldId, list);
  });
  return Array.from(groups.entries())
    .map(([fieldId, items]) => {
      const f = byId.get(fieldId);
      return {
        fieldId,
        name: f ? (f.order ? `${f.order}. ${f.name}` : f.name) : "Lĩnh vực khác",
        order: f?.order || 999,
        items,
      };
    })
    .sort((a, b) => a.order - b.order);
}

/** Same formula as the progress tab (constants/progress.ts): mean of the field means. */
const reportScore = (r: PortalReport) => {
  const byField = new Map<string, number[]>();
  r.rows.forEach((x) => {
    if (!(x.resultLevel > 0)) return;
    const list = byField.get(x.fieldId) || [];
    list.push(Math.round(levelScore(x.resultLevel)));
    byField.set(x.fieldId, list);
  });
  const means = Array.from(byField.values()).map((l) => Math.round(l.reduce((a, b) => a + b, 0) / l.length));
  return means.length ? Math.round(means.reduce((a, b) => a + b, 0) / means.length) : undefined;
};

// ------------------------------------------------------------------ sections

function AnnouncementList({ items, limit }: { items: Announcement[]; limit?: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const shown = limit ? items.slice(0, limit) : items;
  if (!shown.length) return <p className="pp-muted">Chưa có thông báo nào từ trung tâm.</p>;
  return (
    <ul className="pp-ann">
      {shown.map((a) => {
        const isOpen = open === a.id || a.body.length < 180;
        return (
          <li key={a.id} className={a.pinned ? "is-pinned" : ""}>
            <div className="pp-ann-head">
              {a.pinned && (
                <span className="pp-pin">
                  <i className="bi bi-pin-angle-fill" /> Ghim
                </span>
              )}
              <strong>{a.title}</strong>
              <small>{formatDate(a.createAt)}</small>
            </div>
            {a.body && <p className={isOpen ? "" : "is-clamped"}>{a.body}</p>}
            {!isOpen && (
              <button type="button" className="pp-link" onClick={() => setOpen(a.id)}>
                Xem thêm
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function HomeTab({
  data,
  go,
}: {
  data: ParentPortalData;
  go: (tab: Tab, ref?: string) => void;
}) {
  const months = usePortalProgress(data);
  const latest = [...months].reverse().find((m) => m.scored > 0);
  const latestReport = data.reports[0];
  const todo = data.homeworks.filter((h) => !h.doneAt);
  const lastMsg = data.messages[data.messages.length - 1];
  return (
    <div className="pp-home">
      <div className="pp-tiles">
        <button type="button" className="pp-tile is-blue" onClick={() => go("library")}>
          <i className="bi bi-collection-play" />
          <span>Thư viện học tập</span>
          <strong>{(data.media || []).length ? `${(data.media || []).length} ảnh & video` : "Chưa có"}</strong>
          {(data.media || [])[0] && <em>Cập nhật {formatDate((data.media || [])[0].createAt)}</em>}
        </button>
        <button type="button" className="pp-tile is-blue" onClick={() => go(latestReport ? "reports" : "progress")}>
          <i className="bi bi-clipboard2-data" />
          <span>Báo cáo mới nhất</span>
          <strong>{latestReport ? `Tháng ${latestReport.title}` : "Chưa có"}</strong>
          {latestReport && reportScore(latestReport) !== undefined && <em>Kết quả chung {reportScore(latestReport)}%</em>}
        </button>
        <button type="button" className="pp-tile is-green" onClick={() => go("progress")}>
          <i className="bi bi-graph-up-arrow" />
          <span>Tiến bộ</span>
          <strong>{latest ? `${latest.overall ?? "–"}%` : "Chưa có"}</strong>
          {latest && <em>Tháng {latest.label}</em>}
        </button>
        <button type="button" className="pp-tile is-gold" onClick={() => go("homework")}>
          <i className="bi bi-house-check" />
          <span>Bài tập ở nhà</span>
          <strong>{todo.length ? `${todo.length} bài chưa làm` : "Đã làm hết"}</strong>
          {data.homeworks.length > 0 && <em>{data.homeworks.length} bài được giao</em>}
        </button>
        <button type="button" className="pp-tile is-pink" onClick={() => go("chat")}>
          <i className="bi bi-chat-heart" />
          <span>Trao đổi với giáo viên</span>
          <strong>{lastMsg ? (lastMsg.fromParent ? "Ba mẹ vừa nhắn" : `${lastMsg.authorName || "Giáo viên"} đã nhắn`) : "Gửi lời nhắn"}</strong>
          {lastMsg && <em>{formatDateTime(lastMsg.createAt)}</em>}
        </button>
      </div>

      <section className="pp-card">
        <h3>
          <i className="bi bi-megaphone" /> Thông báo từ trung tâm
        </h3>
        <AnnouncementList items={data.announcements} />
      </section>

      {data.teachers.length > 0 && (
        <section className="pp-card">
          <h3>
            <i className="bi bi-people" /> Giáo viên phụ trách
          </h3>
          <ul className="pp-teachers">
            {data.teachers.map((t) => (
              <li key={t.id}>
                <img src={t.avatar || icon192} alt="" loading="lazy" />
                <div>
                  <strong>{t.fullName}</strong>
                  <small>{t.position}</small>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function PlansTab({ data, onAsk }: { data: ParentPortalData; onAsk: (ref: string) => void }) {
  const [open, setOpen] = useState<string | null>(data.plans[0]?.id || null);
  if (!data.plans.length) {
    return (
      <div className="pp-empty">
        <i className="bi bi-calendar2-check" />
        <h3>Chưa có kế hoạch đã duyệt</h3>
        <p>Kế hoạch can thiệp hằng tháng sẽ hiện ở đây sau khi trung tâm duyệt.</p>
      </div>
    );
  }
  return (
    <div className="pp-docs">
      {data.plans.map((p: PortalPlan) => {
        const isOpen = open === p.id;
        return (
          <article key={p.id} className={`pp-doc ${isOpen ? "is-open" : ""}`}>
            <button type="button" className="pp-doc-head" onClick={() => setOpen(isOpen ? null : p.id)} aria-expanded={isOpen}>
              <span className="pp-doc-icon is-plan">
                <i className="bi bi-calendar2-check" />
              </span>
              <span className="pp-doc-title">
                <strong>Kế hoạch tháng {p.title}</strong>
                <small>
                  {p.rows.length} mục tiêu{p.authorName ? ` · ${p.authorName}` : ""}
                </small>
              </span>
              <i className={`bi bi-chevron-${isOpen ? "up" : "down"}`} />
            </button>
            {isOpen && (
              <div className="pp-doc-body">
                {p.note && (
                  <div className="pp-teacher-note">
                    <i className="bi bi-chat-square-quote" />
                    <div>
                      <strong>Ghi chú của giáo viên</strong>
                      <p>{p.note}</p>
                    </div>
                  </div>
                )}
                {groupByField(p.rows, data.fields).map((g) => (
                  <section key={g.fieldId} className="pp-field">
                    <h4>{g.name}</h4>
                    {g.items.map((row) => (
                      <div key={row.id} className="pp-row">
                        {row.skillName && <small className="pp-skill">{row.skillName}</small>}
                        <p className="pp-target">{row.targetName}</p>
                        <dl>
                          {row.intervention && (
                            <>
                              <dt>Mức hỗ trợ</dt>
                              <dd>{row.intervention}</dd>
                            </>
                          )}
                          {row.content && (
                            <>
                              <dt>Nội dung dạy</dt>
                              <dd>{row.content}</dd>
                            </>
                          )}
                          {row.note && (
                            <>
                              <dt>Nhận xét</dt>
                              <dd>{row.note}</dd>
                            </>
                          )}
                        </dl>
                      </div>
                    ))}
                  </section>
                ))}
                <button type="button" className="pp-btn pp-btn-ghost" onClick={() => onAsk(`plan:${p.id}`)}>
                  <i className="bi bi-chat-dots" /> Góp ý / hỏi về kế hoạch này
                </button>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

function ReportsTab({
  data,
  levelNames,
  onAsk,
}: {
  data: ParentPortalData;
  levelNames: Record<number, string>;
  onAsk: (ref: string) => void;
}) {
  const [open, setOpen] = useState<string | null>(data.reports[0]?.id || null);
  if (!data.reports.length) {
    return (
      <div className="pp-empty">
        <i className="bi bi-clipboard2-data" />
        <h3>Chưa có báo cáo đã duyệt</h3>
        <p>Báo cáo kết quả can thiệp cuối mỗi tháng sẽ hiện ở đây sau khi trung tâm duyệt.</p>
      </div>
    );
  }
  return (
    <div className="pp-docs">
      {data.reports.map((r) => {
        const isOpen = open === r.id;
        const score = reportScore(r);
        return (
          <article key={r.id} className={`pp-doc ${isOpen ? "is-open" : ""}`}>
            <button type="button" className="pp-doc-head" onClick={() => setOpen(isOpen ? null : r.id)} aria-expanded={isOpen}>
              <span className="pp-doc-icon is-report">
                <i className="bi bi-clipboard2-data" />
              </span>
              <span className="pp-doc-title">
                <strong>Báo cáo tháng {r.title}</strong>
                <small>
                  {r.rows.length} mục tiêu{r.authorName ? ` · ${r.authorName}` : ""}
                </small>
              </span>
              {score !== undefined && <span className="pp-score">{score}%</span>}
              <i className={`bi bi-chevron-${isOpen ? "up" : "down"}`} />
            </button>
            {isOpen && (
              <div className="pp-doc-body">
                {groupByField(r.rows, data.fields).map((g) => (
                  <section key={g.fieldId} className="pp-field">
                    <h4>{g.name}</h4>
                    {g.items.map((row) => (
                      <div key={row.id} className="pp-row">
                        {row.skillName && <small className="pp-skill">{row.skillName}</small>}
                        <p className="pp-target">{row.targetName}</p>
                        {row.resultLevel > 0 && (
                          <span className={`pp-level lv-${row.resultLevel}`}>
                            <i className="bi bi-star-fill" /> {levelScore(row.resultLevel)}% · {levelNames[row.resultLevel]}
                          </span>
                        )}
                        <dl>
                          {row.planContent && (
                            <>
                              <dt>Nội dung dạy</dt>
                              <dd>{row.planContent}</dd>
                            </>
                          )}
                          {row.summary && (
                            <>
                              <dt>Tổng kết</dt>
                              <dd>{row.summary}</dd>
                            </>
                          )}
                        </dl>
                      </div>
                    ))}
                  </section>
                ))}
                <button type="button" className="pp-btn pp-btn-ghost" onClick={() => onAsk(`report:${r.id}`)}>
                  <i className="bi bi-chat-dots" /> Góp ý / hỏi về báo cáo này
                </button>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

function HomeworkTab({ items, onChange }: { items: Homework[]; onChange: (hw: Homework) => void }) {
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const sorted = useMemo(
    () => [...items].sort((a, b) => Number(Boolean(a.doneAt)) - Number(Boolean(b.doneAt)) || b.createAt - a.createAt),
    [items],
  );
  const mark = async (hw: Homework, done: boolean, text: string) => {
    setBusy(hw.id);
    try {
      const res = await parentHomeworkDone({ id: hw.id, done, note: text });
      onChange(res.homework);
      setNoteFor(null);
      if (done) handleToastSuccess("Đã báo cô: bé đã làm bài tập. Cảm ơn ba mẹ!");
    } catch (err) {
      handleToastError(errorText(err, "Không lưu được, ba mẹ thử lại nhé."));
    } finally {
      setBusy(null);
    }
  };
  if (!items.length) {
    return (
      <div className="pp-empty">
        <i className="bi bi-house-check" />
        <h3>Chưa có bài tập ở nhà</h3>
        <p>Khi giáo viên giao bài tập hoặc video hướng dẫn tập cùng bé, bài sẽ hiện ở đây.</p>
      </div>
    );
  }
  return (
    <div className="hw-list">
      {sorted.map((hw) => (
        <HomeworkCard
          key={hw.id}
          hw={hw}
          actions={
            noteFor === hw.id ? (
              <div className="hw-note-form">
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={note}
                  placeholder="Bé làm thế nào? (không bắt buộc) — ví dụ: bé làm được 3/5 lần, cần nhắc..."
                  onChange={(e) => setNote(e.target.value)}
                />
                <div>
                  <button type="button" className="pp-btn pp-btn-ghost" onClick={() => setNoteFor(null)}>
                    Huỷ
                  </button>
                  <button type="button" className="pp-btn" disabled={busy === hw.id} onClick={() => mark(hw, true, note)}>
                    <i className="bi bi-check2" /> Xác nhận đã làm
                  </button>
                </div>
              </div>
            ) : hw.doneAt ? (
              <button type="button" className="pp-btn pp-btn-ghost" disabled={busy === hw.id} onClick={() => mark(hw, false, "")}>
                Bỏ đánh dấu đã làm
              </button>
            ) : (
              <button
                type="button"
                className="pp-btn"
                onClick={() => {
                  setNote(hw.parentNote || "");
                  setNoteFor(hw.id);
                }}
              >
                <i className="bi bi-check2-circle" /> Bé đã làm bài này
              </button>
            )
          }
        />
      ))}
    </div>
  );
}

function PasswordDialog({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.next.length < 6) return handleToastError("Mật khẩu mới cần ít nhất 6 ký tự.");
    if (form.next !== form.confirm) return handleToastError("Hai lần nhập mật khẩu mới chưa giống nhau.");
    const user: any = auth.currentUser;
    if (!user) return;
    setBusy(true);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, form.current));
      await updatePassword(user, form.next);
      handleToastSuccess("Đã đổi mật khẩu.");
      onClose();
    } catch (err: any) {
      handleToastError(
        err?.code === "auth/wrong-password" || err?.code === "auth/invalid-credential"
          ? "Mật khẩu hiện tại chưa đúng."
          : "Đổi mật khẩu thất bại, ba mẹ thử lại nhé.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="pp-modal" role="dialog" aria-modal="true" aria-label="Đổi mật khẩu" onClick={onClose}>
      <form className="pp-modal-box" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <h3>Đổi mật khẩu</h3>
        <label>
          Mật khẩu hiện tại
          <input type="password" autoComplete="current-password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} />
        </label>
        <label>
          Mật khẩu mới
          <input type="password" autoComplete="new-password" value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} />
        </label>
        <label>
          Nhập lại mật khẩu mới
          <input type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
        </label>
        <div className="pp-modal-actions">
          <button type="button" className="pp-btn pp-btn-ghost" onClick={onClose}>
            Huỷ
          </button>
          <button type="submit" className="pp-btn" disabled={busy}>
            {busy ? "Đang lưu..." : "Lưu mật khẩu"}
          </button>
        </div>
      </form>
    </div>
  );
}

// ------------------------------------------------------------------ page

export default function ParentPortalPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.id === params.get("tab")) ? params.get("tab") : "home") as Tab;
  const [data, setData] = useState<ParentPortalData | null>(null);
  const [error, setError] = useState("");
  const [chatRef, setChatRef] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetchParentPortal();
      setData(res);
      setError("");
    } catch (err) {
      setError(errorText(err, "Không tải được dữ liệu."));
    }
  }, []);

  // Load, then refresh whenever the family comes back to the tab (new reports, replies).
  useEffect(() => {
    load();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  useEffect(() => {
    document.title = data ? `${data.child.fullName} | Cổng phụ huynh Trung tâm Demo` : "Cổng phụ huynh | Trung tâm Demo";
  }, [data]);

  const levelNames = useMemo(() => levelNamesOf(data), [data]);

  const go = (next: Tab, ref?: string) => {
    if (ref !== undefined) setChatRef(ref);
    setParams(next === "home" ? {} : { tab: next });
    window.scrollTo({ top: 0 });
  };

  const logout = async () => {
    await signOut(auth);
  };

  if (!data) {
    return (
      <div className="pp-page pp-center">
        {error ? (
          <div className="pp-empty">
            <i className="bi bi-wifi-off" />
            <h3>Chưa tải được trang</h3>
            <p>{error}</p>
            <div className="pp-row-actions">
              <button type="button" className="pp-btn" onClick={load}>
                Thử lại
              </button>
              <button type="button" className="pp-btn pp-btn-ghost" onClick={logout}>
                Đăng xuất
              </button>
            </div>
          </div>
        ) : (
          <div className="pp-loading">
            <span className="pt-spin" /> Đang tải thông tin của bé...
          </div>
        )}
      </div>
    );
  }

  const refOptions = [
    ...data.reports.map((r) => ({ value: `report:${r.id}`, label: `Báo cáo tháng ${r.title}` })),
    ...data.plans.map((p) => ({ value: `plan:${p.id}`, label: `Kế hoạch tháng ${p.title}` })),
  ];
  const todoCount = data.homeworks.filter((h) => !h.doneAt).length;

  return (
    <div className="pp-page">
      <header className="pp-header">
        <div className="pp-header-row">
          <div className="pp-header-title">
            <small>Cổng phụ huynh · Trung tâm Demo</small>
            <strong>{data.account.displayName || "Phụ huynh"}</strong>
          </div>
          <div className="pp-menu">
            <button type="button" className="pp-icon-btn" aria-label="Tài khoản" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
              <i className="bi bi-person-circle" />
            </button>
            {menuOpen && (
              <div className="pp-menu-pop" onMouseLeave={() => setMenuOpen(false)}>
                <span className="pp-menu-user">
                  Tên đăng nhập: <b>{data.account.username}</b>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setPwOpen(true);
                  }}
                >
                  <i className="bi bi-key" /> Đổi mật khẩu
                </button>
                <a href="/">
                  <i className="bi bi-globe2" /> Trang chủ trung tâm
                </a>
                <button type="button" onClick={logout}>
                  <i className="bi bi-box-arrow-right" /> Đăng xuất
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="pp-child">
          <img src={data.child.avatar || icon192} alt="" />
          <div>
            <h1>{data.child.fullName}</h1>
            <p>
              {data.teachers.length > 0 && <>GV phụ trách: {data.teachers.map((t) => t.fullName).join(", ")}</>}
              {data.child.status === "paused" && <span className="pp-chip">Tạm ngưng</span>}
            </p>
          </div>
        </div>

        <nav className="pp-tabs" aria-label="Mục">
          {TABS.map((t) => (
            <button key={t.id} type="button" className={tab === t.id ? "is-active" : ""} onClick={() => go(t.id)}>
              <i className={`bi ${t.icon}`} />
              <span>{t.label}</span>
              {t.id === "homework" && todoCount > 0 && <b className="pp-badge">{todoCount}</b>}
            </button>
          ))}
        </nav>
      </header>

      <main className="pp-main">
        {tab === "home" && <HomeTab data={data} go={go} />}
        {tab === "library" && (
          <section className="pp-card">
            <h3>
              <i className="bi bi-collection-play" /> Thư viện học tập của bé
            </h3>
            <p className="pp-muted" style={{ marginBottom: 14 }}>
              Hình ảnh và video các buổi học hằng ngày do giáo viên chia sẻ riêng cho gia đình.
            </p>
            <MediaLibraryView
              items={data.media || []}
              emptyText="Giáo viên chưa đăng hình ảnh hay video nào. Khi có khoảnh khắc học tập mới, ba mẹ sẽ xem được ngay tại đây!"
            />
          </section>
        )}
        {tab === "plans" && <PlansTab data={data} onAsk={(ref) => go("chat", ref)} />}
        {tab === "reports" && <ReportsTab data={data} levelNames={levelNames} onAsk={(ref) => go("chat", ref)} />}
        {tab === "progress" && <ParentProgress data={data} levelNames={levelNames} />}
        {tab === "homework" && (
          <HomeworkTab
            items={data.homeworks}
            onChange={(hw) => setData((d) => d && { ...d, homeworks: d.homeworks.map((h) => (h.id === hw.id ? hw : h)) })}
          />
        )}
        {tab === "chat" && (
          <section className="pp-card pp-chat">
            <h3>
              <i className="bi bi-chat-heart" /> Trao đổi với giáo viên
            </h3>
            <p className="pp-muted">
              Ba mẹ có thể hỏi, góp ý hoặc kể tình hình của bé ở nhà. Giáo viên phụ trách sẽ trả lời tại đây.
            </p>
            <MessageThread
              messages={data.messages}
              viewerIsParent
              refOptions={refOptions}
              initialRef={chatRef}
              canSend
              placeholder="Nhập lời nhắn cho giáo viên..."
              emptyText="Chưa có tin nhắn. Ba mẹ gửi lời nhắn đầu tiên nhé!"
              onSend={async (text, refType, refId) => {
                try {
                  const res = await parentSendMessage({ text, refType, refId });
                  setData((d) => d && { ...d, messages: [...d.messages, res.message] });
                } catch (err) {
                  handleToastError(errorText(err, "Chưa gửi được tin nhắn."));
                  throw err;
                }
              }}
            />
          </section>
        )}
      </main>

      {pwOpen && <PasswordDialog onClose={() => setPwOpen(false)} />}
    </div>
  );
}
