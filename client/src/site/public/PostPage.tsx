import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { handleToastSuccess } from "../../constants/handleToast";
import { useUserStore } from "../../zustand";
import PostBody from "../PostBody";
import { fetchPostBySlug, fetchPostHtml } from "../siteApi";
import { PostMeta } from "../siteTypes";
import { canEditContent, cdnImg, formatDateVi } from "../siteUtils";
import PostCard from "./PostCard";
import PublicLayout from "./PublicLayout";
import { usePageMeta, usePublishedPosts, useReveal, useSiteHome } from "./useSite";

type State =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "error" }
  | { kind: "ready"; post: PostMeta; html: string };

export default function PostPage() {
  const { slug = "" } = useParams();
  const home = useSiteHome();
  const { user } = useUserStore();
  const { posts } = usePublishedPosts(60);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [progress, setProgress] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const articleRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let alive = true;
    setState({ kind: "loading" });
    window.scrollTo(0, 0);
    fetchPostBySlug(slug)
      .then(async (post) => {
        if (!alive) return;
        if (!post) return setState({ kind: "missing" });
        const html = await fetchPostHtml(post.id);
        if (alive) setState({ kind: "ready", post, html });
      })
      .catch((err) => {
        console.warn("[site] post", err);
        if (alive) setState({ kind: "error" });
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  const post = state.kind === "ready" ? state.post : null;
  usePageMeta(
    post ? `${post.seoTitle || post.title} | Trung tâm Demo` : "Góc kiến thức | Trung tâm Demo",
    post ? post.seoDescription || post.excerpt : undefined,
  );

  // Reading progress bar.
  useEffect(() => {
    if (!post) return;
    const onScroll = () => {
      const el = articleRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight * 0.6;
      setProgress(Math.max(0, Math.min(1, -r.top / Math.max(1, total))));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [post]);

  const related = useMemo(() => {
    if (!post) return [];
    const score = (p: PostMeta) => p.tags.filter((t) => post.tags.includes(t)).length;
    return posts
      .filter((p) => p.id !== post.id)
      .map((p) => ({ p, s: score(p) }))
      .sort((a, b) => b.s - a.s || b.p.publishedAt - a.p.publishedAt)
      .slice(0, 3)
      .map((x) => x.p);
  }, [posts, post]);

  useReveal(root, [state.kind, related.length]);

  const url = typeof window !== "undefined" ? window.location.href : "";
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      handleToastSuccess("Đã sao chép liên kết bài viết");
    } catch {
      window.prompt("Sao chép liên kết:", url);
    }
  };
  const nativeShare = () => {
    if (navigator.share && post) navigator.share({ title: post.title, url }).catch(() => undefined);
  };

  return (
    <PublicLayout home={home}>
      <div ref={root}>
        {post && <div className="pub-read-progress" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />}

        {state.kind === "loading" && (
          <div className="pub-container pub-article-wrap">
            <div className="pub-article-skel" aria-busy="true" aria-label="Đang tải bài viết">
              <span /><span /><span />
            </div>
          </div>
        )}

        {(state.kind === "missing" || state.kind === "error") && (
          <div className="pub-container pub-article-wrap pub-center">
            <h1 className="pub-h2">{state.kind === "missing" ? "Không tìm thấy bài viết" : "Chưa tải được bài viết"}</h1>
            <p className="pub-lead">
              {state.kind === "missing"
                ? "Bài viết có thể đã được gỡ xuống hoặc đổi đường dẫn."
                : "Vui lòng kiểm tra kết nối mạng và thử lại."}
            </p>
            <Link to="/blog" className="pub-btn pub-btn-primary">
              Xem các bài viết khác
            </Link>
          </div>
        )}

        {state.kind === "ready" && post && (
          <>
            <article ref={articleRef} className="pub-article">
              <header className="pub-container pub-article-head">
                <nav className="pub-crumbs" aria-label="Đường dẫn">
                  <Link to="/">Trang chủ</Link>
                  <i className="bi bi-chevron-right" aria-hidden="true" />
                  <Link to="/blog">Góc kiến thức</Link>
                </nav>
                {post.tags.length > 0 && (
                  <div className="pub-post-tags pub-in">
                    {post.tags.map((t) => (
                      <Link key={t} to={`/blog?tag=${encodeURIComponent(t)}`} className="pub-tag">
                        {t}
                      </Link>
                    ))}
                  </div>
                )}
                <h1 className="pub-in" style={{ ["--d" as any]: "60ms" }}>{post.title}</h1>
                <div className="pub-article-meta pub-in" style={{ ["--d" as any]: "120ms" }}>
                  {post.authorName && (
                    <span>
                      <i className="bi bi-person-circle" /> {post.authorName}
                    </span>
                  )}
                  <span>
                    <i className="bi bi-calendar3" /> {formatDateVi(post.publishedAt)}
                  </span>
                  <span>
                    <i className="bi bi-clock" /> {post.readMinutes} phút đọc
                  </span>
                  {user && canEditContent(user) && (
                    <Link to={`/app/noi-dung/bai-viet/${post.id}`} className="pub-edit-link">
                      <i className="bi bi-pencil" /> Sửa bài
                    </Link>
                  )}
                </div>
              </header>

              {post.coverUrl && (
                <figure className="pub-article-cover pub-in" style={{ ["--d" as any]: "160ms" }}>
                  <img src={cdnImg(post.coverUrl, 1400)} alt="" />
                </figure>
              )}

              <div className="pub-container pub-article-grid">
                <aside className="pub-share" aria-label="Chia sẻ bài viết">
                  <a
                    href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Chia sẻ lên Facebook"
                  >
                    <i className="bi bi-facebook" />
                  </a>
                  <button type="button" onClick={copyLink} aria-label="Sao chép liên kết">
                    <i className="bi bi-link-45deg" />
                  </button>
                  {typeof navigator !== "undefined" && "share" in navigator && (
                    <button type="button" onClick={nativeShare} aria-label="Chia sẻ qua ứng dụng khác (Zalo, Messenger…)">
                      <i className="bi bi-share" />
                    </button>
                  )}
                </aside>
                <div className="pub-article-body">
                  {post.excerpt && <p className="pub-article-lead">{post.excerpt}</p>}
                  <PostBody html={state.html} />
                  <div className="pub-article-cta" data-reveal="">
                    <div>
                      <h2>Cha mẹ cần trao đổi thêm về con?</h2>
                      <p>Đội ngũ giáo viên Trung tâm Demo sẵn sàng lắng nghe và gợi ý hướng hỗ trợ phù hợp.</p>
                    </div>
                    <Link to="/#lien-he" className="pub-btn pub-btn-primary">
                      Liên hệ trung tâm
                    </Link>
                  </div>
                </div>
              </div>
            </article>

            {related.length > 0 && (
              <section className="pub-section pub-related">
                <div className="pub-container">
                  <h2 className="pub-h2" data-reveal="">Bài viết liên quan</h2>
                  <div className="pub-post-grid">
                    {related.map((p, i) => (
                      <PostCard key={p.id} post={p} delay={i * 80} />
                    ))}
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </PublicLayout>
  );
}
