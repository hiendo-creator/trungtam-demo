import { FormEvent, useMemo, useState } from "react";
import {
  ChildMediaItem,
  formatBytes,
  formatDateTime,
  formatDay,
  googleDriveIdOf,
  youtubeIdOf,
} from "./parentApi";
import "./mediaLibrary.css";

type Filter = "all" | "video" | "image" | "link";

const formatDuration = (sec: number) => {
  if (!sec || sec < 1) return "";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
};

const todayStr = () => new Date().toISOString().slice(0, 10);

function MediaStage({
  item,
  onOpenImage,
}: {
  item: ChildMediaItem;
  onOpenImage: (item: ChildMediaItem) => void;
}) {
  const [playing, setPlaying] = useState(false);

  if (item.kind === "image") {
    return (
      <div className="ml-stage">
        <button
          type="button"
          className="ml-stage-btn"
          onClick={() => onOpenImage(item)}
          aria-label={`Xem ảnh ${item.title || ""}`}
        >
          <img src={item.thumbUrl || item.url} alt={item.title || "Ảnh học tập"} loading="lazy" />
        </button>
        <span className="ml-kind-tag">
          <i className="bi bi-image" /> Ảnh
        </span>
      </div>
    );
  }

  if (item.kind === "youtube") {
    const ytId = youtubeIdOf(item.url);
    return (
      <div className="ml-stage">
        {playing && ytId ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&rel=0`}
            title={item.title || "Video YouTube"}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            className="ml-stage-btn"
            onClick={() => (ytId ? setPlaying(true) : window.open(item.url, "_blank", "noopener"))}
            aria-label="Phát video YouTube"
          >
            {ytId ? (
              <img src={`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`} alt="" loading="lazy" />
            ) : (
              <div className="ml-drive-cover">
                <i className="bi bi-youtube" />
                <span>Mở video YouTube</span>
              </div>
            )}
            <span className="ml-play-badge">
              <i className="bi bi-play-fill" />
            </span>
          </button>
        )}
        <span className="ml-kind-tag is-youtube">
          <i className="bi bi-youtube" /> YouTube
        </span>
      </div>
    );
  }

  if (item.kind === "gdrive") {
    const driveId = googleDriveIdOf(item.url);
    return (
      <div className="ml-stage">
        {playing && driveId ? (
          <iframe
            src={`https://drive.google.com/file/d/${driveId}/preview`}
            title={item.title || "Google Drive"}
            allow="autoplay; fullscreen"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            className="ml-stage-btn"
            onClick={() => (driveId ? setPlaying(true) : window.open(item.url, "_blank", "noopener"))}
            aria-label="Xem tài liệu / video Google Drive"
          >
            <div className="ml-drive-cover">
              <i className="bi bi-google" />
              <span>{driveId ? "Bấm để xem trực tiếp" : "Mở liên kết Google Drive"}</span>
            </div>
            <span className="ml-play-badge">
              <i className="bi bi-play-fill" />
            </span>
          </button>
        )}
        <span className="ml-kind-tag is-gdrive">
          <i className="bi bi-cloud-check" /> Drive
        </span>
      </div>
    );
  }

  // Uploaded video (Cloudinary 720p eco or Cloudflare R2)
  return (
    <div className="ml-stage">
      {playing ? (
        <video src={item.url} poster={item.thumbUrl || undefined} controls autoPlay playsInline preload="metadata" />
      ) : (
        <button type="button" className="ml-stage-btn" onClick={() => setPlaying(true)} aria-label="Phát video">
          {item.thumbUrl ? (
            <img src={item.thumbUrl} alt="" loading="lazy" />
          ) : (
            <div className="ml-drive-cover">
              <i className="bi bi-camera-video" />
              <span>Video học tập</span>
            </div>
          )}
          <span className="ml-play-badge">
            <i className="bi bi-play-fill" />
          </span>
        </button>
      )}
      <span className="ml-kind-tag is-video">
        <i className="bi bi-camera-video-fill" /> Video
      </span>
      {item.duration > 0 && <span className="ml-duration">{formatDuration(item.duration)}</span>}
    </div>
  );
}

type Props = {
  items: ChildMediaItem[];
  canEdit?: boolean;
  emptyText?: string;
  onEdit?: (item: ChildMediaItem, patch: { title: string; note: string; date: string }) => Promise<void>;
  onDelete?: (item: ChildMediaItem) => Promise<void>;
};

export default function MediaLibraryView({ items, canEdit, emptyText, onEdit, onDelete }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [lightbox, setLightbox] = useState<ChildMediaItem | null>(null);
  const [editing, setEditing] = useState<ChildMediaItem | null>(null);
  const [editForm, setEditForm] = useState({ title: "", note: "", date: "" });
  const [savingEdit, setSavingEdit] = useState(false);

  const counts = useMemo(() => {
    let video = 0;
    let image = 0;
    let link = 0;
    items.forEach((it) => {
      if (it.kind === "image") image++;
      else if (it.kind === "video") video++;
      else link++;
    });
    return { all: items.length, video, image, link };
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (filter === "image" && it.kind !== "image") return false;
      if (filter === "video" && it.kind !== "video") return false;
      if (filter === "link" && it.kind !== "youtube" && it.kind !== "gdrive") return false;
      if (!q) return true;
      return `${it.title} ${it.note} ${it.authorName} ${formatDay(it.date)}`.toLowerCase().includes(q);
    });
  }, [items, filter, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, ChildMediaItem[]>();
    filtered.forEach((it) => {
      const key = it.date || "khac";
      const list = map.get(key) || [];
      list.push(it);
      map.set(key, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const openEdit = (it: ChildMediaItem) => {
    setEditing(it);
    setEditForm({ title: it.title || "", note: it.note || "", date: it.date || todayStr() });
  };

  const submitEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !onEdit) return;
    setSavingEdit(true);
    try {
      await onEdit(editing, editForm);
      setEditing(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const today = todayStr();

  return (
    <div className="ml-wrap">
      {items.length > 0 && (
        <div className="ml-toolbar">
          <div className="ml-filters">
            <button type="button" className={`ml-pill ${filter === "all" ? "is-active" : ""}`} onClick={() => setFilter("all")}>
              Tất cả ({counts.all})
            </button>
            <button type="button" className={`ml-pill ${filter === "video" ? "is-active" : ""}`} onClick={() => setFilter("video")}>
              <i className="bi bi-camera-video" /> Video ({counts.video})
            </button>
            <button type="button" className={`ml-pill ${filter === "image" ? "is-active" : ""}`} onClick={() => setFilter("image")}>
              <i className="bi bi-image" /> Ảnh ({counts.image})
            </button>
            <button type="button" className={`ml-pill ${filter === "link" ? "is-active" : ""}`} onClick={() => setFilter("link")}>
              <i className="bi bi-link-45deg" /> Link ({counts.link})
            </button>
          </div>
          <label className="ml-search">
            <i className="bi bi-search" />
            <input
              type="search"
              placeholder="Tìm tiêu đề, ghi chú..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>
      )}

      {grouped.length === 0 ? (
        <div className="pp-empty">
          <i className="bi bi-collection-play" />
          <h3>{items.length === 0 ? "Chưa có hình ảnh hay video nào" : "Không có mục phù hợp"}</h3>
          <p>{items.length === 0 ? emptyText || "Các khoảnh khắc học tập của bé sẽ hiển thị tại đây." : "Thử đổi bộ lọc hoặc từ khoá tìm kiếm."}</p>
        </div>
      ) : (
        grouped.map(([day, list]) => (
          <section key={day} className="ml-day-group">
            <div className="ml-day-head">
              <i className="bi bi-calendar3" />
              {day === today ? `Hôm nay (${formatDay(day)})` : formatDay(day) || "Không rõ ngày"}
              <span>· {list.length} mục</span>
            </div>
            <div className="ml-grid">
              {list.map((it) => (
                <article key={it.id} className="ml-card">
                  <MediaStage item={it} onOpenImage={setLightbox} />
                  <div className="ml-body">
                    {it.title && <h4>{it.title}</h4>}
                    {it.note && <p className="ml-note">{it.note}</p>}
                    <div className="ml-meta">
                      <span>{it.authorName || "Giáo viên"}</span>
                      <span>
                        {it.bytes > 0 ? `${formatBytes(it.bytes)} · ` : ""}
                        {formatDateTime(it.createAt)}
                      </span>
                    </div>
                  </div>
                  <div className="ml-actions">
                    {it.source === "upload" ? (
                      <a
                        className="ml-btn-sm"
                        href={it.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        download
                      >
                        <i className="bi bi-download" /> Tải về
                      </a>
                    ) : (
                      <a className="ml-btn-sm" href={it.url} target="_blank" rel="noopener noreferrer">
                        <i className="bi bi-box-arrow-up-right" /> Mở link gốc
                      </a>
                    )}
                    {canEdit && onEdit && (
                      <button type="button" className="ml-btn-sm" onClick={() => openEdit(it)}>
                        <i className="bi bi-pencil" /> Sửa
                      </button>
                    )}
                    {canEdit && onDelete && (
                      <button type="button" className="ml-btn-sm is-danger" onClick={() => onDelete(it)}>
                        <i className="bi bi-trash" /> Xoá
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))
      )}

      {lightbox && (
        <div className="ml-lightbox" role="dialog" aria-modal="true" onClick={() => setLightbox(null)}>
          <button type="button" className="ml-lightbox-close" onClick={() => setLightbox(null)} aria-label="Đóng">
            <i className="bi bi-x-lg" />
          </button>
          <img src={lightbox.url} alt={lightbox.title || "Ảnh học tập"} onClick={(e) => e.stopPropagation()} />
          <div className="ml-lightbox-cap" onClick={(e) => e.stopPropagation()}>
            <strong>{lightbox.title || formatDay(lightbox.date)}</strong>
            {lightbox.note && <p>{lightbox.note}</p>}
          </div>
        </div>
      )}

      {editing && (
        <div className="ml-edit-modal" role="dialog" aria-modal="true" onClick={() => setEditing(null)}>
          <form className="ml-edit-card" onSubmit={submitEdit} onClick={(e) => e.stopPropagation()}>
            <h4>Chỉnh sửa thông tin</h4>
            <div className="ml-field">
              <label>Tiêu đề</label>
              <input
                value={editForm.title}
                onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                maxLength={200}
                placeholder="VD: Bé tập gọi tên đồ vật"
              />
            </div>
            <div className="ml-field">
              <label>Ngày học</label>
              <input
                type="date"
                value={editForm.date}
                onChange={(e) => setEditForm((f) => ({ ...f, date: e.target.value }))}
              />
            </div>
            <div className="ml-field">
              <label>Ghi chú cho phụ huynh</label>
              <textarea
                rows={3}
                value={editForm.note}
                onChange={(e) => setEditForm((f) => ({ ...f, note: e.target.value }))}
                maxLength={2000}
                placeholder="Nhận xét ngắn về buổi học của bé..."
              />
            </div>
            <div className="pp-row-actions">
              <button type="button" className="pp-btn pp-btn-ghost" onClick={() => setEditing(null)}>
                Huỷ
              </button>
              <button type="submit" className="pp-btn" disabled={savingEdit}>
                {savingEdit ? "Đang lưu..." : "Lưu thay đổi"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
