import { FormEvent, useEffect, useRef, useState } from "react";
import { formatDateTime, ParentMessage } from "./parentApi";

const timeOf = (ms: number) =>
  ms ? new Date(ms).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "";

export type RefOption = { value: string; label: string };

type Props = {
  messages: ParentMessage[];
  /** the side the viewer is on: their messages are drawn on the right */
  viewerIsParent: boolean;
  /** "plan:<id>" / "report:<id>" options; "" = general */
  refOptions?: RefOption[];
  /** preselected ref (e.g. "Góp ý" from a report) */
  initialRef?: string;
  canSend: boolean;
  placeholder?: string;
  emptyText?: string;
  onSend: (text: string, refType: string, refId: string) => Promise<void>;
};

/** Chat between the family and the center about one child. */
export default function MessageThread({
  messages,
  viewerIsParent,
  refOptions = [],
  initialRef = "",
  canSend,
  placeholder = "Nhập tin nhắn...",
  emptyText = "Chưa có tin nhắn nào.",
  onSend,
}: Props) {
  const [text, setText] = useState("");
  const [ref, setRef] = useState(initialRef);
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => setRef(initialRef), [initialRef]);

  // Keep the newest message in view.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value || sending) return;
    const [refType = "", refId = ""] = ref ? ref.split(":") : [];
    setSending(true);
    try {
      await onSend(value, refType, refId);
      setText("");
    } catch {
      /* the caller already showed the error; keep the text so it can be resent */
    } finally {
      setSending(false);
    }
  };

  let lastDay = "";
  return (
    <div className="pt-thread">
      <div className="pt-list" ref={listRef}>
        {messages.length === 0 && <p className="pt-empty">{emptyText}</p>}
        {messages.map((m) => {
          const mine = m.fromParent === viewerIsParent;
          const day = m.createAt ? new Date(m.createAt).toLocaleDateString("vi-VN") : "";
          const showDay = day && day !== lastDay;
          lastDay = day || lastDay;
          return (
            <div key={m.id}>
              {showDay && <div className="pt-day">{day}</div>}
              <div className={`pt-msg ${mine ? "mine" : "theirs"} ${m.fromParent ? "from-parent" : "from-staff"}`}>
                <div className="pt-meta">
                  <strong>{m.authorName || (m.fromParent ? "Phụ huynh" : "Giáo viên")}</strong>
                  <span title={formatDateTime(m.createAt)}>{timeOf(m.createAt)}</span>
                </div>
                {m.refLabel && (
                  <div className="pt-ref">
                    <i className="bi bi-link-45deg" /> {m.refLabel}
                  </div>
                )}
                <p>{m.text}</p>
              </div>
            </div>
          );
        })}
      </div>

      {canSend && (
        <form className="pt-compose" onSubmit={submit}>
          {refOptions.length > 0 && (
            <select value={ref} onChange={(e) => setRef(e.target.value)} aria-label="Tin nhắn về">
              <option value="">Trao đổi chung</option>
              {refOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          )}
          <div className="pt-compose-row">
            <textarea
              value={text}
              maxLength={2000}
              rows={2}
              placeholder={placeholder}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit(e as any);
              }}
            />
            <button type="submit" disabled={sending || !text.trim()} aria-label="Gửi">
              {sending ? <span className="pt-spin" /> : <i className="bi bi-send-fill" />}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
