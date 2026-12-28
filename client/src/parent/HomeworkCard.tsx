import { ReactNode, useState } from "react";
import { formatDateTime, formatDay, Homework, youtubeIdOf } from "./parentApi";

const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Video of a homework: YouTube plays inline (after a tap), other links open in a new tab. */
function HomeworkVideo({ url }: { url: string }) {
  const [play, setPlay] = useState(false);
  const id = youtubeIdOf(url);
  if (!id) {
    return (
      <a className="hw-video-link" href={url} target="_blank" rel="noopener noreferrer">
        <i className="bi bi-play-btn-fill" /> Mở video hướng dẫn
      </a>
    );
  }
  return (
    <div className="hw-video">
      {play ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
          title="Video hướng dẫn"
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <button type="button" onClick={() => setPlay(true)} aria-label="Xem video hướng dẫn">
          <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" />
          <span className="hw-play">
            <i className="bi bi-play-fill" />
          </span>
        </button>
      )}
    </div>
  );
}

type Props = {
  hw: Homework;
  /** extra controls (done toggle for parents, edit/delete for staff) */
  actions?: ReactNode;
};

export default function HomeworkCard({ hw, actions }: Props) {
  const done = hw.doneAt > 0;
  const overdue = !done && hw.dueDate && hw.dueDate < todayKey();
  return (
    <article className={`hw-card ${done ? "is-done" : ""}`}>
      <header>
        <span className={`hw-status ${done ? "done" : overdue ? "late" : "todo"}`}>
          <i className={`bi ${done ? "bi-check-circle-fill" : overdue ? "bi-exclamation-circle" : "bi-hourglass-split"}`} />
          {done ? "Đã làm" : overdue ? "Quá hạn" : "Chưa làm"}
        </span>
        {hw.dueDate && (
          <span className="hw-due">
            <i className="bi bi-calendar-event" /> Hạn {formatDay(hw.dueDate)}
          </span>
        )}
      </header>
      <h4>{hw.title}</h4>
      {hw.description && <p className="hw-desc">{hw.description}</p>}
      {hw.videoUrl && <HomeworkVideo url={hw.videoUrl} />}
      <footer>
        <span className="hw-author">
          {hw.authorName || "Giáo viên"} · {formatDateTime(hw.createAt)}
        </span>
        {done && (
          <span className="hw-done-at">
            <i className="bi bi-check2-all" /> Phụ huynh báo đã làm {formatDateTime(hw.doneAt)}
          </span>
        )}
      </footer>
      {hw.parentNote && (
        <blockquote className="hw-note">
          <i className="bi bi-chat-left-quote" /> {hw.parentNote}
        </blockquote>
      )}
      {actions && <div className="hw-actions">{actions}</div>}
    </article>
  );
}
