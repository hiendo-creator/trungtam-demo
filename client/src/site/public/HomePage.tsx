import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { icon192 } from "../../constants/info";
import { SiteGalleryItem, SiteHome, SiteTeamMember, SiteVideo } from "../siteTypes";
import { cdnImg, youtubeId, youtubeThumb } from "../siteUtils";
import PostCard from "./PostCard";
import PublicLayout from "./PublicLayout";
import { telHref, usePageMeta, usePublishedPosts, useReveal, useSiteHome, zaloHref } from "./useSite";

const img = (url: string, w: number) => cdnImg(url, w);

function Hero({ home }: { home: SiteHome }) {
  const { hero, team, contact } = home;
  const faces = team.filter((t) => t.photoUrl).slice(0, 3);
  const hasSocial = Boolean(contact.facebook || contact.tiktok || contact.youtube);
  return (
    <section className="pub-hero">
      <div className="pub-hero-bg" aria-hidden="true">
        <span className="pub-blob pub-blob-a" />
        <span className="pub-blob pub-blob-b" />
        <span className="pub-blob pub-blob-c" />
        <span className="pub-sparkle pub-sparkle-1" />
        <span className="pub-sparkle pub-sparkle-2" />
        <span className="pub-sparkle pub-sparkle-3" />
      </div>
      <div className="pub-container pub-hero-grid">
        <div className="pub-hero-copy">
          <p className="pub-eyebrow pub-in" style={{ ["--d" as any]: "0ms" }}>
            <span className="pub-eyebrow-dot" /> {hero.eyebrow}
          </p>
          <h1 className="pub-in" style={{ ["--d" as any]: "90ms" }}>
            {hero.title}{" "}
            <span className="pub-highlight">
              {hero.highlight}
              <svg viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden="true">
                <path d="M4 17 C 70 6, 150 4, 296 12" />
              </svg>
            </span>
          </h1>
          <p className="pub-hero-sub pub-in" style={{ ["--d" as any]: "180ms" }}>
            {hero.subtitle}
          </p>
          <div className="pub-hero-ctas pub-in" style={{ ["--d" as any]: "270ms" }}>
            <a href="#lien-he" className="pub-btn pub-btn-primary">
              <i className="bi bi-chat-heart" /> Đăng ký tư vấn
            </a>
            <a href="#chuong-trinh" className="pub-btn pub-btn-ghost">
              Xem chương trình <i className="bi bi-arrow-down" />
            </a>
          </div>
          {team.length > 0 && (
            <div className="pub-hero-trust pub-in" style={{ ["--d" as any]: "360ms" }}>
              <div className="pub-face-stack" aria-hidden="true">
                {team
                  .filter((t) => t.photoUrl)
                  .slice(0, 5)
                  .map((t) => (
                    <img key={t.name} src={img(t.photoUrl, 120)} alt="" width={40} height={40} />
                  ))}
              </div>
              <span>
                <strong>{team.length} giáo viên</strong> được tập huấn ABLLS-R và DENVER
              </span>
            </div>
          )}
          {hasSocial && (
            <div className="pub-hero-social pub-in" style={{ ["--d" as any]: "440ms" }} aria-label="Kênh mạng xã hội">
              <span className="pub-hero-social-lbl">Theo dõi:</span>
              {contact.facebook && (
                <a
                  href={contact.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pub-social-pill is-fb"
                >
                  <i className="bi bi-facebook" /> Facebook
                </a>
              )}
              {contact.tiktok && (
                <a
                  href={contact.tiktok}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pub-social-pill is-tt"
                >
                  <i className="bi bi-tiktok" /> TikTok
                </a>
              )}
              {contact.youtube && (
                <a
                  href={contact.youtube}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pub-social-pill is-yt"
                >
                  <i className="bi bi-youtube" /> YouTube
                </a>
              )}
            </div>
          )}
        </div>

        <div className="pub-hero-art" aria-hidden={!hero.imageUrl}>
          {hero.imageUrl ? (
            <img className="pub-hero-photo pub-in" src={img(hero.imageUrl, 1100)} alt={hero.eyebrow} fetchPriority="high" />
          ) : (
            <div className="pub-arches">
              {faces.map((t, i) => (
                <figure key={t.name} className={`pub-arch pub-arch-${i}`}>
                  <img src={img(t.photoUrl, 520)} alt="" fetchPriority={i === 0 ? "high" : "auto"} />
                </figure>
              ))}
            </div>
          )}
          <div className="pub-chip pub-chip-a">
            <span className="pub-chip-icon"><i className="bi bi-clipboard2-check" /></span>
            <span>
              <strong>Kế hoạch riêng</strong>
              <small>cho từng trẻ</small>
            </span>
          </div>
          <div className="pub-chip pub-chip-b">
            <svg viewBox="0 0 64 64" className="pub-mini-radar">
              <polygon points="32,6 56,24 48,54 16,54 8,24" className="r-ring" />
              <polygon points="32,18 46,27 41,45 22,47 17,28" className="r-ring" />
              <polygon points="32,12 50,26 40,48 21,44 14,27" className="r-shape" />
            </svg>
            <span>
              <strong>Báo cáo tiến bộ</strong>
              <small>hằng tháng, theo lĩnh vực</small>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

function Stats({ home }: { home: SiteHome }) {
  if (!home.stats.length) return null;
  return (
    <section className="pub-stats" aria-label="Con số nổi bật">
      <div className="pub-container pub-stats-grid">
        {home.stats.map((s, i) => (
          <div key={i} className="pub-stat" data-reveal="" style={{ ["--d" as any]: `${i * 80}ms` }}>
            <strong>{s.value}</strong>
            <span>{s.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function About({ home }: { home: SiteHome }) {
  const { about } = home;
  return (
    <section id="gioi-thieu" className="pub-section pub-about">
      <div className="pub-container pub-about-grid">
        <div className="pub-about-art" data-reveal="">
          <div className="pub-about-circle">
            {about.imageUrl && <img src={img(about.imageUrl, 700)} alt="" loading="lazy" />}
          </div>
          <div className="pub-about-note">
            <i className="bi bi-heart-fill" />
            <span>Mỗi con một lộ trình, không so sánh con với bạn khác.</span>
          </div>
        </div>
        <div>
          <p className="pub-kicker" data-reveal="">Về Trung tâm Demo</p>
          <h2 className="pub-h2" data-reveal="">{about.title}</h2>
          <p className="pub-lead" data-reveal="">{about.body}</p>
          <ul className="pub-checks">
            {about.points.filter(Boolean).map((p, i) => (
              <li key={i} data-reveal="" style={{ ["--d" as any]: `${i * 70}ms` }}>
                <i className="bi bi-check2" /> {p}
              </li>
            ))}
          </ul>
          <div className="pub-about-cta" data-reveal="">
            <Link to="/gioi-thieu" className="pub-btn pub-btn-ghost">
              Tìm hiểu thêm về Trung tâm <i className="bi bi-arrow-right" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function Programs({ home }: { home: SiteHome }) {
  if (!home.programs.length) return null;
  return (
    <section id="chuong-trinh" className="pub-section pub-programs">
      <div className="pub-container">
        <div className="pub-section-head" data-reveal="">
          <p className="pub-kicker">Chương trình</p>
          <h2 className="pub-h2">Con được hỗ trợ những gì?</h2>
          <p className="pub-lead">
            Chương trình được ghép từ các mục tiêu phù hợp với khả năng hiện tại của con, và thay đổi theo
            tiến bộ của con mỗi tháng.
          </p>
        </div>
        <div className="pub-program-grid">
          {home.programs.map((p, i) => (
            <article
              key={i}
              className={`pub-program tint-${i % 4}`}
              data-reveal=""
              style={{ ["--d" as any]: `${(i % 3) * 90}ms` }}
            >
              <div className="pub-program-art">
                {p.imageUrl && <img src={img(p.imageUrl, 420)} alt="" loading="lazy" />}
              </div>
              <h3>{p.title}</h3>
              <p>{p.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Steps({ home }: { home: SiteHome }) {
  if (!home.steps.length) return null;
  return (
    <section className="pub-section pub-steps">
      <div className="pub-container">
        <div className="pub-section-head" data-reveal="">
          <p className="pub-kicker">Quy trình</p>
          <h2 className="pub-h2">Hành trình cùng con tại Trung tâm Demo</h2>
        </div>
        <ol className="pub-step-list" data-reveal="">
          {home.steps.map((s, i) => (
            <li key={i} style={{ ["--d" as any]: `${i * 140}ms` }}>
              <span className="pub-step-num">{i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function TeamDialog({ member, onClose }: { member: SiteTeamMember; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="pub-dialog-backdrop" onClick={onClose}>
      <div
        className="pub-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`Hồ sơ ${member.name}`}
        onClick={(e) => e.stopPropagation()}
      >
        <button ref={closeRef} type="button" className="pub-dialog-close" onClick={onClose} aria-label="Đóng">
          <i className="bi bi-x-lg" />
        </button>
        <div className="pub-dialog-head">
          {member.photoUrl && <img src={img(member.photoUrl, 240)} alt="" />}
          <div>
            <h3>{member.name}</h3>
            <p>{member.title}</p>
            {member.years && <span className="pub-pill">{member.years}</span>}
          </div>
        </div>
        <h4>Bằng cấp & chứng nhận</h4>
        <ul className="pub-cred-list">
          {member.credentials.filter(Boolean).map((c, i) => (
            <li key={i}>
              <i className="bi bi-patch-check-fill" /> {c}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Team({ home }: { home: SiteHome }) {
  const [open, setOpen] = useState<SiteTeamMember | null>(null);
  if (!home.team.length) return null;
  return (
    <section id="doi-ngu" className="pub-section pub-team">
      <div className="pub-container">
        <div className="pub-section-head" data-reveal="">
          <p className="pub-kicker">Đội ngũ</p>
          <h2 className="pub-h2">Những người đồng hành cùng con</h2>
          <p className="pub-lead">
            Tất cả giáo viên đều có chứng chỉ Nghiệp vụ sư phạm Giáo dục hòa nhập và được tập huấn chương
            trình ABLLS-R, DENVER trong can thiệp trẻ rối loạn phổ tự kỷ.
          </p>
        </div>
        <div className="pub-team-grid">
          {home.team.map((m, i) => (
            <article
              key={m.name + i}
              className="pub-member"
              data-reveal=""
              style={{ ["--d" as any]: `${(i % 4) * 80}ms` }}
            >
              <div className="pub-member-photo">
                {m.photoUrl ? (
                  <img src={img(m.photoUrl, 520)} alt={m.name} loading="lazy" />
                ) : (
                  <i className="bi bi-person" />
                )}
              </div>
              <h3>{m.name}</h3>
              <p>{m.title}</p>
              <div className="pub-member-foot">
                {m.years && <span className="pub-pill">{m.years}</span>}
                {m.credentials.filter(Boolean).length > 0 && (
                  <button type="button" className="pub-link-btn" onClick={() => setOpen(m)}>
                    {m.credentials.filter(Boolean).length} chứng nhận <i className="bi bi-chevron-right" />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
      {open && <TeamDialog member={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

function TeacherShares({ home }: { home: SiteHome }) {
  const list = (home.teacherShares || []).filter((t) => t.quote.trim());
  if (!list.length) return null;
  return (
    <section className="pub-section pub-tshares">
      <div className="pub-container">
        <div className="pub-section-head" data-reveal="">
          <p className="pub-kicker">Góc giáo viên</p>
          <h2 className="pub-h2">Chia sẻ từ đội ngũ giáo viên</h2>
          <p className="pub-lead">
            Tâm huyết nghề giáo và những khoảnh khắc ý nghĩa trên hành trình đồng hành cùng từng bước tiến nhỏ của trẻ.
          </p>
        </div>
        <div className="pub-tshare-grid">
          {list.map((t, i) => (
            <article key={i} className="pub-tshare-card" data-reveal="" style={{ ["--d" as any]: `${(i % 3) * 80}ms` }}>
              <i className="bi bi-quote pub-tshare-q" aria-hidden="true" />
              <p className="pub-tshare-body">{t.quote}</p>
              <div className="pub-tshare-author">
                {t.photoUrl ? (
                  <img src={img(t.photoUrl, 160)} alt={t.author} loading="lazy" />
                ) : (
                  <span className="pub-tshare-avatar" aria-hidden="true">
                    <i className="bi bi-person-heart" />
                  </span>
                )}
                <div>
                  <strong>{t.author || "Giáo viên Trung tâm Demo"}</strong>
                  {t.role && <small>{t.role}</small>}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function ParentGalleryDialog({
  items,
  initialIndex,
  onClose,
}: {
  items: SiteGalleryItem[];
  initialIndex: number;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const total = items.length;
  const [idx, setIdx] = useState(Math.max(0, Math.min(total - 1, initialIndex)));

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") setIdx((p) => (p - 1 + total) % total);
      if (e.key === "ArrowRight") setIdx((p) => (p + 1) % total);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, total]);

  const current = items[idx];

  return (
    <div className="pub-dialog-backdrop pub-pg-backdrop" onClick={onClose}>
      <div
        className="pub-pg-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Xem ảnh chia sẻ từ phụ huynh"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pub-pg-dialog-bar">
          <div className="pub-pg-dialog-title">
            <i className="bi bi-chat-heart-fill" />
            <span>
              Chia sẻ từ phụ huynh · <strong>{idx + 1}</strong> / {total}
            </span>
          </div>
          <button ref={closeRef} type="button" className="pub-doc-close" onClick={onClose} aria-label="Đóng">
            <i className="bi bi-x-lg" />
          </button>
        </div>

        <div className="pub-pg-dialog-stage">
          {total > 1 && (
            <button
              type="button"
              className="pub-doc-side-nav is-prev"
              onClick={() => setIdx((p) => (p - 1 + total) % total)}
              aria-label="Ảnh trước"
            >
              <i className="bi bi-chevron-left" />
            </button>
          )}
          <div className="pub-pg-dialog-view">
            <img key={current.imageUrl} src={img(current.imageUrl, 1080)} alt={current.caption || "Chia sẻ từ phụ huynh"} />
          </div>
          {total > 1 && (
            <button
              type="button"
              className="pub-doc-side-nav is-next"
              onClick={() => setIdx((p) => (p + 1) % total)}
              aria-label="Ảnh sau"
            >
              <i className="bi bi-chevron-right" />
            </button>
          )}
        </div>

        <div className="pub-pg-dialog-foot">
          <button
            type="button"
            className="pub-doc-nav-btn"
            onClick={() => setIdx((p) => (p - 1 + total) % total)}
            disabled={total <= 1}
          >
            <i className="bi bi-chevron-left" /> Trước
          </button>
          <p className="pub-pg-dialog-cap">{current.caption || `Ảnh chia sẻ #${idx + 1}`}</p>
          <button
            type="button"
            className="pub-doc-nav-btn"
            onClick={() => setIdx((p) => (p + 1) % total)}
            disabled={total <= 1}
          >
            Sau <i className="bi bi-chevron-right" />
          </button>
        </div>
      </div>
    </div>
  );
}

function ParentGallery({ home }: { home: SiteHome }) {
  const gallery = home.parentGallery;
  const items = (gallery?.items || []).filter((x) => x.imageUrl.trim());
  const [expanded, setExpanded] = useState(false);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  if (!items.length) return null;

  const INITIAL_COUNT = 4;
  const visible = expanded ? items : items.slice(0, INITIAL_COUNT);
  const paragraphs = (gallery.intro || "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <section id="chia-se-phu-huynh" className="pub-section pub-pg-section">
      <div className="pub-container">
        <div className="pub-pg-head" data-reveal="">
          <h2 className="pub-h2 pub-pg-title">
            {gallery.title || "Mỗi tiến bộ nhỏ của con là một niềm hạnh phúc lớn"}
          </h2>
          {paragraphs.length > 0 && (
            <div className="pub-pg-story">
              {paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          )}
        </div>

        <div className="pub-pg-grid">
          {visible.map((item, idx) => (
            <button
              key={item.imageUrl + idx}
              type="button"
              className="pub-pg-card"
              onClick={() => setActiveIdx(idx)}
              aria-label={item.caption || `Xem ảnh chia sẻ ${idx + 1}`}
            >
              <div className="pub-pg-frame">
                <img
                  src={img(item.imageUrl, 480)}
                  alt={item.caption || `Chia sẻ từ phụ huynh ${idx + 1}`}
                  width={360}
                  height={600}
                  loading="lazy"
                  decoding="async"
                />
                <span className="pub-pg-zoom" aria-hidden="true">
                  <i className="bi bi-arrows-fullscreen" />
                </span>
              </div>
              {item.caption && <span className="pub-pg-cap">{item.caption}</span>}
            </button>
          ))}
        </div>

        {items.length > INITIAL_COUNT && (
          <div className="pub-pg-more">
            <button
              type="button"
              className="pub-btn pub-btn-ghost"
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? (
                <>
                  Thu gọn bớt <i className="bi bi-chevron-up" />
                </>
              ) : (
                <>
                  Xem tất cả {items.length} chia sẻ <i className="bi bi-chevron-down" />
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {activeIdx !== null && (
        <ParentGalleryDialog
          items={items}
          initialIndex={activeIdx}
          onClose={() => setActiveIdx(null)}
        />
      )}
    </section>
  );
}

function Testimonials({ home }: { home: SiteHome }) {
  const list = home.testimonials.filter((t) => t.quote.trim() || (t.imageUrl || "").trim());
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);
  if (!list.length) return null;

  const attached: SiteGalleryItem[] = list
    .filter((t) => (t.imageUrl || "").trim())
    .map((t) => ({
      imageUrl: t.imageUrl as string,
      caption: [t.author, t.relation].filter(Boolean).join(" · ") || t.quote.slice(0, 120),
    }));

  return (
    <section className="pub-section pub-quotes">
      <div className="pub-container">
        <div className="pub-section-head" data-reveal="">
          <p className="pub-kicker">Phụ huynh chia sẻ</p>
          <h2 className="pub-h2">Điều gia đình cảm nhận</h2>
        </div>
        <div className="pub-quote-grid">
          {list.map((t, i) => {
            const shotUrl = (t.imageUrl || "").trim();
            const shotPos = shotUrl ? attached.findIndex((a) => a.imageUrl === shotUrl) : -1;
            return (
              <figure key={i} className="pub-quote" data-reveal="" style={{ ["--d" as any]: `${i * 90}ms` }}>
                {t.quote.trim() && (
                  <>
                    <i className="bi bi-quote" aria-hidden="true" />
                    <blockquote>{t.quote}</blockquote>
                  </>
                )}
                {shotUrl && (
                  <button
                    type="button"
                    className="pub-quote-shot"
                    onClick={() => setPreviewIdx(shotPos >= 0 ? shotPos : 0)}
                    aria-label={`Xem ảnh chụp chia sẻ của ${t.author || "phụ huynh"}`}
                  >
                    <img src={img(shotUrl, 480)} alt={t.author || "Ảnh chụp cảm nhận"} loading="lazy" decoding="async" />
                    <span className="pub-quote-shot-hint">
                      <i className="bi bi-zoom-in" /> Xem ảnh chụp
                    </span>
                  </button>
                )}
                {(t.author || t.relation) && (
                  <figcaption>
                    <strong>{t.author}</strong>
                    {t.relation && <span>{t.relation}</span>}
                  </figcaption>
                )}
              </figure>
            );
          })}
        </div>
      </div>
      {previewIdx !== null && attached.length > 0 && (
        <ParentGalleryDialog
          items={attached}
          initialIndex={previewIdx}
          onClose={() => setPreviewIdx(null)}
        />
      )}
    </section>
  );
}

function VideoCard({ video }: { video: SiteVideo }) {
  const [play, setPlay] = useState(false);
  const id = youtubeId(video.url);
  if (!id) return null;
  return (
    <figure className="pub-video" data-reveal="">
      <div className="pub-video-frame">
        {play ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
            title={video.title || "Video"}
            allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <button type="button" className="hv-yt-btn" onClick={() => setPlay(true)} aria-label={`Phát video ${video.title}`}>
            <img src={youtubeThumb(id)} alt="" loading="lazy" />
            <span className="hv-yt-play" aria-hidden="true" />
          </button>
        )}
      </div>
      {video.title && <figcaption>{video.title}</figcaption>}
    </figure>
  );
}

function Videos({ home }: { home: SiteHome }) {
  const list = home.videos.filter((v) => youtubeId(v.url));
  if (!list.length) return null;
  return (
    <section className="pub-section pub-videos">
      <div className="pub-container">
        <div className="pub-section-head" data-reveal="">
          <p className="pub-kicker">Kênh kiến thức</p>
          <h2 className="pub-h2">Video cho cha mẹ</h2>
          {home.contact.youtube && (
            <a className="pub-link-btn" href={home.contact.youtube} target="_blank" rel="noopener noreferrer">
              Xem kênh YouTube <i className="bi bi-box-arrow-up-right" />
            </a>
          )}
        </div>
        <div className="pub-video-grid">
          {list.map((v, i) => (
            <VideoCard key={i} video={v} />
          ))}
        </div>
      </div>
    </section>
  );
}

function LatestPosts() {
  const { posts, loading } = usePublishedPosts(60);
  const list = posts.slice(0, 3);
  const root = useRef<HTMLElement>(null);
  useReveal(root, [list.length]);
  if (loading || !list.length) return null;
  return (
    <section ref={root} className="pub-section pub-latest">
      <div className="pub-container">
        <div className="pub-section-head pub-section-head-row" data-reveal="">
          <div>
            <p className="pub-kicker">Góc kiến thức</p>
            <h2 className="pub-h2">Bài viết mới</h2>
          </div>
          <Link to="/blog" className="pub-btn pub-btn-ghost">
            Xem tất cả bài viết <i className="bi bi-arrow-right" />
          </Link>
        </div>
        <div className="pub-post-grid">
          {list.map((p, i) => (
            <PostCard key={p.id} post={p} delay={i * 90} />
          ))}
        </div>
      </div>
    </section>
  );
}

function SocialChannels({ home }: { home: SiteHome }) {
  const { facebook, tiktok, youtube } = home.contact;
  if (!facebook && !tiktok && !youtube) return null;
  const teacherPhoto = home.team.find((t) => t.photoUrl)?.photoUrl || "/site/art-giaotiep.webp";
  return (
    <section id="ket-noi" className="pub-section pub-social-hub">
      <div className="pub-social-bg" aria-hidden="true">
        <span className="pub-blob pub-sblob-a" />
        <span className="pub-blob pub-sblob-b" />
      </div>
      <div className="pub-container" style={{ position: "relative" }}>
        <div className="pub-section-head" data-reveal="">
          <p className="pub-kicker">Kết nối cùng Trung tâm Demo</p>
          <h2 className="pub-h2">Theo dõi hành trình mỗi ngày của các con</h2>
          <p className="pub-lead">
            Cập nhật khoảnh khắc lớp học, video mẹo dạy con ngắn gọn và bài chia sẻ chuyên môn trên các kênh chính
            thức của Trung tâm Demo.
          </p>
        </div>

        <div className="pub-channel-grid">
          {facebook && (
            <a
              href={facebook}
              target="_blank"
              rel="noopener noreferrer"
              className="pub-channel is-fb"
              data-reveal=""
              style={{ ["--d" as any]: "0ms" }}
            >
              <div className="pub-ch-top">
                <span className="pub-ch-icon">
                  <i className="bi bi-facebook" />
                </span>
                <div className="pub-ch-meta">
                  <strong>Facebook</strong>
                  <small>Fanpage chính thức</small>
                </div>
                <span className="pub-ch-ext" aria-hidden="true">
                  <i className="bi bi-arrow-up-right" />
                </span>
              </div>

              <div className="pub-ch-preview is-fb-preview" aria-hidden="true">
                <div className="pub-ch-mini-head">
                  <img src={icon192} alt="" width={36} height={36} />
                  <div>
                    <strong>Trung tâm Demo</strong>
                    <span>
                      <i className="bi bi-patch-check-fill" /> Giáo dục Hòa nhập
                    </span>
                  </div>
                </div>
                <div className="pub-ch-collage">
                  <img src={img(teacherPhoto, 320)} alt="" loading="lazy" />
                  <img src="/site/art-canthiepnhomnho.webp" alt="" loading="lazy" />
                  <img src="/site/art-giaotiep.webp" alt="" loading="lazy" />
                </div>
                <div className="pub-ch-reactions">
                  <span className="pub-react-pills">
                    <i className="bi bi-hand-thumbs-up-fill" />
                    <i className="bi bi-heart-fill" />
                  </span>
                  <span>Hoạt động lớp học & tin mới hằng tuần</span>
                </div>
              </div>

              <p className="pub-ch-desc">
                Theo dõi hình ảnh sinh hoạt tại lớp, sự kiện của trung tâm và các bài chia sẻ đồng hành cùng gia đình.
              </p>
              <span className="pub-ch-cta">
                Theo dõi Fanpage <i className="bi bi-arrow-right" />
              </span>
            </a>
          )}

          {tiktok && (
            <a
              href={tiktok}
              target="_blank"
              rel="noopener noreferrer"
              className="pub-channel is-tt"
              data-reveal=""
              style={{ ["--d" as any]: "100ms" }}
            >
              <div className="pub-ch-top">
                <span className="pub-ch-icon">
                  <i className="bi bi-tiktok" />
                </span>
                <div className="pub-ch-meta">
                  <strong>TikTok</strong>
                  <small>@trungtam_demo</small>
                </div>
                <span className="pub-eq" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              </div>

              <div className="pub-ch-preview is-tt-preview" aria-hidden="true">
                <div className="pub-tt-stage">
                  <img src="/site/art-kynangbatchuoc.webp" alt="" loading="lazy" />
                  <span className="pub-tt-play">
                    <i className="bi bi-play-fill" />
                  </span>
                  <div className="pub-tt-overlay">
                    <span className="pub-tt-handle">@trungtam_demo</span>
                    <span className="pub-tt-sound">
                      <i className="bi bi-music-note-beamed" /> Mẹo nhỏ dạy con mỗi ngày
                    </span>
                  </div>
                </div>
              </div>

              <p className="pub-ch-desc">
                Video ngắn sinh động về khoảnh khắc lớp học và cách chơi tương tác giúp ba mẹ áp dụng ngay tại nhà.
              </p>
              <span className="pub-ch-cta">
                Xem kênh TikTok <i className="bi bi-arrow-right" />
              </span>
            </a>
          )}

          {youtube && (
            <a
              href={youtube}
              target="_blank"
              rel="noopener noreferrer"
              className="pub-channel is-yt"
              data-reveal=""
              style={{ ["--d" as any]: "200ms" }}
            >
              <div className="pub-ch-top">
                <span className="pub-ch-icon">
                  <i className="bi bi-youtube" />
                </span>
                <div className="pub-ch-meta">
                  <strong>YouTube</strong>
                  <small>@trungtam_demo</small>
                </div>
                <span className="pub-ch-ext" aria-hidden="true">
                  <i className="bi bi-arrow-up-right" />
                </span>
              </div>

              <div className="pub-ch-preview is-yt-preview" aria-hidden="true">
                <div className="pub-yt-stage">
                  <img src="/site/art-ngonngudiendat.webp" alt="" loading="lazy" />
                  <span className="pub-yt-badge">
                    <i className="bi bi-play-fill" />
                  </span>
                  <span className="pub-yt-bar">
                    <i />
                  </span>
                </div>
                <div className="pub-ch-mini-head">
                  <img src={icon192} alt="" width={32} height={32} />
                  <div>
                    <strong>Trung tâm Demo</strong>
                    <span>Kênh video hướng dẫn & kiến thức</span>
                  </div>
                </div>
              </div>

              <p className="pub-ch-desc">
                Video hướng dẫn chi tiết kỹ năng giao tiếp, nhận thức và can thiệp cá nhân dành cho phụ huynh.
              </p>
              <span className="pub-ch-cta">
                Đăng ký kênh YouTube <i className="bi bi-arrow-right" />
              </span>
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

function Contact({ home }: { home: SiteHome }) {
  const c = home.contact;
  const zalo = c.zalo ? zaloHref(c.zalo) : "";
  const hasAny = c.address || c.phone || zalo || c.email || c.hours || c.facebook || c.tiktok || c.youtube;
  return (
    <section id="lien-he" className="pub-section pub-contact">
      <div className="pub-container pub-contact-grid">
        <div className="pub-contact-card" data-reveal="">
          <p className="pub-kicker">Liên hệ</p>
          <h2 className="pub-h2">Cha mẹ đang băn khoăn về con?</h2>
          <p className="pub-lead">
            Hãy kể cho chúng tôi nghe về con. Giáo viên sẽ lắng nghe, trao đổi và gợi ý bước tiếp theo phù hợp
            với gia đình.
          </p>
          {hasAny ? (
            <ul className="pub-contact-list">
              {c.phone && (
                <li>
                  <span className="pub-contact-ic"><i className="bi bi-telephone" /></span>
                  <span><small>Điện thoại</small><a href={telHref(c.phone)}>{c.phone}</a></span>
                </li>
              )}
              {zalo && (
                <li>
                  <span className="pub-contact-ic"><i className="bi bi-chat-dots" /></span>
                  <span><small>Zalo</small><a href={zalo} target="_blank" rel="noopener noreferrer">Nhắn tin qua Zalo</a></span>
                </li>
              )}
              {c.address && (
                <li>
                  <span className="pub-contact-ic"><i className="bi bi-geo-alt" /></span>
                  <span><small>Địa chỉ</small>{c.address}</span>
                </li>
              )}
              {c.email && (
                <li>
                  <span className="pub-contact-ic"><i className="bi bi-envelope" /></span>
                  <span><small>Email</small><a href={`mailto:${c.email}`}>{c.email}</a></span>
                </li>
              )}
              {c.hours && (
                <li>
                  <span className="pub-contact-ic"><i className="bi bi-clock" /></span>
                  <span><small>Giờ làm việc</small>{c.hours}</span>
                </li>
              )}
              {c.facebook && (
                <li>
                  <span className="pub-contact-ic is-fb"><i className="bi bi-facebook" /></span>
                  <span><small>Facebook</small><a href={c.facebook} target="_blank" rel="noopener noreferrer">Fanpage Trung tâm Demo</a></span>
                </li>
              )}
              {c.tiktok && (
                <li>
                  <span className="pub-contact-ic is-tt"><i className="bi bi-tiktok" /></span>
                  <span><small>TikTok</small><a href={c.tiktok} target="_blank" rel="noopener noreferrer">Kênh TikTok Trung tâm Demo</a></span>
                </li>
              )}
              {c.youtube && (
                <li>
                  <span className="pub-contact-ic is-yt"><i className="bi bi-youtube" /></span>
                  <span><small>YouTube</small><a href={c.youtube} target="_blank" rel="noopener noreferrer">Kênh YouTube Trung tâm Demo</a></span>
                </li>
              )}
            </ul>
          ) : (
            <p className="pub-muted">Thông tin liên hệ đang được cập nhật.</p>
          )}
          {(c.phone || zalo) && (
            <div className="pub-hero-ctas">
              {c.phone && (
                <a className="pub-btn pub-btn-primary" href={telHref(c.phone)}>
                  <i className="bi bi-telephone" /> Gọi ngay
                </a>
              )}
              {zalo && (
                <a className="pub-btn pub-btn-ghost" href={zalo} target="_blank" rel="noopener noreferrer">
                  Nhắn Zalo
                </a>
              )}
            </div>
          )}
        </div>
        <div className="pub-contact-map" data-reveal="" style={{ ["--d" as any]: "120ms" }}>
          {/^https:\/\/(www\.)?google\.com\/maps\/embed/.test(c.mapEmbedUrl) ? (
            <iframe
              src={c.mapEmbedUrl}
              title="Bản đồ đường đến trung tâm"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          ) : (
            <div className="pub-contact-art">
              <img src="/site/art-kynangxahoi.webp" alt="" loading="lazy" />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  const home = useSiteHome();
  const location = useLocation();
  const root = useRef<HTMLDivElement>(null);
  usePageMeta(
    "Trung tâm Demo | Hệ thống quản lý giáo dục hòa nhập",
    home?.hero.subtitle,
  );
  useReveal(root, [Boolean(home)]);

  // Arriving from another page with /#doi-ngu: scroll once content exists.
  useEffect(() => {
    if (!home || !location.hash) return;
    const el = document.getElementById(location.hash.slice(1));
    if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }, [home, location.hash]);

  return (
    <PublicLayout home={home}>
      {home ? (
        <div ref={root}>
          <Hero home={home} />
          <Stats home={home} />
          <About home={home} />
          <Programs home={home} />
          <Steps home={home} />
          <Team home={home} />
          <TeacherShares home={home} />
          <ParentGallery home={home} />
          <Testimonials home={home} />
          <Videos home={home} />
          <LatestPosts />
          <SocialChannels home={home} />
          <Contact home={home} />
        </div>
      ) : (
        <div className="pub-loading" aria-busy="true" aria-label="Đang tải trang">
          <span />
        </div>
      )}
    </PublicLayout>
  );
}
