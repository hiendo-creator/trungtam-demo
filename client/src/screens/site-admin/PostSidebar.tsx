import { KeyboardEvent, useMemo, useState } from "react";
import { PostStatus } from "../../site/siteTypes";
import { cdnImg, formatDateVi, normalizeTag } from "../../site/siteUtils";

export interface PostForm {
  title: string;
  slug: string;
  slugTouched: boolean;
  excerpt: string;
  coverUrl: string;
  tags: string[];
  status: PostStatus;
  featured: boolean;
  seoTitle: string;
  seoDescription: string;
}

export const MAX_TAGS = 12;

function Counter({ n, max }: { n: number; max: number }) {
  return <span className={`sa-count ${n > max ? "over" : ""}`}>{n}/{max}</span>;
}

// ---------------------------------------------------------------- publish card

export function PublishCard({
  status,
  isNew,
  dirty,
  saving,
  publishedAt,
  slug,
  onSave,
}: {
  status: PostStatus;
  isNew: boolean;
  dirty: boolean;
  saving: boolean;
  publishedAt: number;
  slug: string;
  onSave: (status: PostStatus) => void;
}) {
  const published = status === "published";
  return (
    <div className="sa-card">
      <div className="sa-status-line">
        <span className={`sa-chip ${status}`}>{published ? "Đã đăng" : "Nháp"}</span>
        <span>
          {saving
            ? "Đang lưu…"
            : dirty
            ? "Có thay đổi chưa lưu"
            : isNew
            ? "Chưa lưu"
            : published && publishedAt
            ? `Đăng ngày ${formatDateVi(publishedAt)}`
            : "Đã lưu"}
        </span>
      </div>
      <div className="sa-side-actions">
        {published ? (
          <>
            <button type="button" className="sa-btn primary full" disabled={saving} onClick={() => onSave("published")}>
              <i className="bi bi-arrow-repeat" /> Cập nhật
            </button>
            <button type="button" className="sa-btn" disabled={saving} onClick={() => onSave("draft")}>
              <i className="bi bi-eye-slash" /> Gỡ xuống
            </button>
            <a className="sa-btn" href={`/blog/${slug}`} target="_blank" rel="noreferrer">
              <i className="bi bi-box-arrow-up-right" /> Xem bài
            </a>
          </>
        ) : (
          <>
            <button type="button" className="sa-btn" disabled={saving} onClick={() => onSave("draft")}>
              <i className="bi bi-save" /> Lưu nháp
            </button>
            <button type="button" className="sa-btn primary" disabled={saving} onClick={() => onSave("published")}>
              <i className="bi bi-send" /> Đăng bài
            </button>
          </>
        )}
      </div>
      <div className="sa-hint" style={{ marginTop: 8 }}>
        Mẹo: nhấn Ctrl+S để lưu nhanh.
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- cover

export function CoverCard({
  coverUrl,
  onBrowse,
  onRemove,
}: {
  coverUrl: string;
  onBrowse: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="sa-card">
      <h3 className="sa-card-title">Ảnh bìa</h3>
      <div
        className="sa-cover"
        role="button"
        tabIndex={0}
        onClick={onBrowse}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onBrowse()}
      >
        {coverUrl ? (
          <img src={cdnImg(coverUrl, 700)} alt="Ảnh bìa" />
        ) : (
          <>
            <i className="bi bi-image" style={{ fontSize: "1.6rem" }} />
            Chọn ảnh bìa
          </>
        )}
      </div>
      {coverUrl && (
        <div className="sa-cover-actions">
          <button type="button" className="sa-btn sm" onClick={onBrowse}>
            Đổi ảnh
          </button>
          <button type="button" className="sa-btn sm danger" onClick={onRemove}>
            Bỏ ảnh bìa
          </button>
        </div>
      )}
      <div className="sa-hint" style={{ marginTop: 6 }}>
        Tỉ lệ đẹp nhất 1200×630, cũng là ảnh hiện khi chia sẻ lên Facebook, Zalo.
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- tags

export function TagInput({
  tags,
  onChange,
  known,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
  known: string[];
}) {
  const [text, setText] = useState("");

  const add = (raw: string) => {
    const t = normalizeTag(raw.replace(/,/g, " "));
    if (!t) return;
    if (tags.length >= MAX_TAGS) return;
    if (tags.some((x) => x.toLowerCase() === t.toLowerCase())) return;
    onChange([...tags, t]);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add(text);
      setText("");
    } else if (e.key === "Backspace" && !text && tags.length) {
      onChange(tags.slice(0, -1));
    }
  };

  const suggestions = useMemo(() => {
    const q = text.trim().toLowerCase();
    const lower = new Set(tags.map((t) => t.toLowerCase()));
    return known.filter((k) => !lower.has(k.toLowerCase()) && (!q || k.toLowerCase().includes(q))).slice(0, 10);
  }, [known, tags, text]);

  return (
    <div>
      <div className="sa-tags">
        {tags.map((t) => (
          <span key={t} className="sa-tag">
            {t}
            <button type="button" onClick={() => onChange(tags.filter((x) => x !== t))} aria-label={`Bỏ thẻ ${t}`}>
              ×
            </button>
          </span>
        ))}
        <input
          value={text}
          onChange={(e) => {
            const v = e.target.value;
            if (v.endsWith(",")) {
              add(v.slice(0, -1));
              setText("");
            } else setText(v);
          }}
          onKeyDown={onKey}
          onBlur={() => {
            if (text.trim()) {
              add(text);
              setText("");
            }
          }}
          placeholder={tags.length >= MAX_TAGS ? "Đã đủ 12 thẻ" : "Nhập thẻ rồi nhấn Enter"}
          disabled={tags.length >= MAX_TAGS}
          aria-label="Thêm thẻ"
        />
      </div>
      {suggestions.length > 0 && tags.length < MAX_TAGS && (
        <div className="sa-tag-suggest">
          {suggestions.map((s) => (
            <button key={s} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(s)}>
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- details

export function DetailsCard({
  form,
  set,
  onSlugChange,
  knownTags,
}: {
  form: PostForm;
  set: (patch: Partial<PostForm>) => void;
  onSlugChange: (v: string) => void;
  knownTags: string[];
}) {
  return (
    <div className="sa-card">
      <h3 className="sa-card-title">Thông tin bài</h3>
      <div className="sa-field">
        <label>
          <span>Tóm tắt</span>
          <Counter n={form.excerpt.length} max={200} />
        </label>
        <textarea
          className="sa-textarea"
          rows={3}
          maxLength={400}
          value={form.excerpt}
          onChange={(e) => set({ excerpt: e.target.value })}
          placeholder="2–3 câu giới thiệu bài, hiện trên thẻ bài viết. Để trống sẽ tự lấy đoạn đầu."
        />
      </div>
      <div className="sa-field">
        <label>
          <span>Thẻ</span>
          <span className="sa-count">
            {form.tags.length}/{MAX_TAGS}
          </span>
        </label>
        <TagInput tags={form.tags} onChange={(tags) => set({ tags })} known={knownTags} />
      </div>
      <div className="sa-field">
        <label>
          <span>Đường dẫn</span>
        </label>
        <div className="sa-slug">
          <span>/blog/</span>
          <input value={form.slug} onChange={(e) => onSlugChange(e.target.value)} aria-label="Đường dẫn bài viết" />
        </div>
        <span className="sa-hint">Tự tạo từ tiêu đề. Nếu trùng bài khác, hệ thống tự thêm số.</span>
      </div>
      <label className="sa-switch" style={{ marginTop: 4 }}>
        <input type="checkbox" checked={form.featured} onChange={(e) => set({ featured: e.target.checked })} />
        <span className="track" />
        Ghim bài nổi bật
      </label>
    </div>
  );
}

// ---------------------------------------------------------------- SEO

export function SeoCard({ form, set }: { form: PostForm; set: (patch: Partial<PostForm>) => void }) {
  const host = window.location.host || "trungtamdemo.vercel.app";
  const title = form.seoTitle || form.title || "Tiêu đề bài viết";
  const desc = form.seoDescription || form.excerpt || "Mô tả ngắn của bài viết sẽ hiện ở đây.";
  return (
    <div className="sa-card">
      <h3 className="sa-card-title">
        SEO & chia sẻ <span className="sa-hint">(tuỳ chọn)</span>
      </h3>
      <div className="sa-field">
        <label>
          <span>Tiêu đề SEO</span>
          <Counter n={form.seoTitle.length} max={60} />
        </label>
        <input
          className="sa-input"
          maxLength={120}
          value={form.seoTitle}
          onChange={(e) => set({ seoTitle: e.target.value })}
          placeholder="Để trống: dùng tiêu đề bài"
        />
      </div>
      <div className="sa-field">
        <label>
          <span>Mô tả SEO</span>
          <Counter n={form.seoDescription.length} max={160} />
        </label>
        <textarea
          className="sa-textarea"
          rows={3}
          maxLength={300}
          value={form.seoDescription}
          onChange={(e) => set({ seoDescription: e.target.value })}
          placeholder="Để trống: dùng phần tóm tắt"
        />
      </div>
      <div className="sa-label" style={{ marginBottom: 4 }}>
        Xem trước trên Google
      </div>
      <div className="sa-serp">
        <div className="sa-serp-url">
          {host} › blog › {form.slug || "duong-dan"}
        </div>
        <div className="sa-serp-title">{title}</div>
        <div className="sa-serp-desc">{desc}</div>
      </div>
      <div className="sa-label" style={{ margin: "12px 0 4px" }}>
        Xem trước khi chia sẻ Facebook / Zalo
      </div>
      <div className="sa-fb">
        <div className="sa-fb-img">
          {form.coverUrl ? <img src={cdnImg(form.coverUrl, 600)} alt="" /> : <i className="bi bi-image" />}
        </div>
        <div className="sa-fb-body">
          <div className="sa-fb-host">{host}</div>
          <div className="sa-fb-title">{title}</div>
          <div className="sa-fb-desc">{desc}</div>
        </div>
      </div>
    </div>
  );
}
