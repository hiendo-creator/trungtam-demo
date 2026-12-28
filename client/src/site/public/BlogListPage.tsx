import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { htmlToText } from "../siteUtils";
import PostCard from "./PostCard";
import PublicLayout from "./PublicLayout";
import { usePageMeta, usePublishedPosts, useReveal, useSiteHome } from "./useSite";

const PAGE = 9;

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .toLowerCase();

export default function BlogListPage() {
  const home = useSiteHome();
  const { posts, loading, error } = usePublishedPosts(60);
  const [params, setParams] = useSearchParams();
  const tag = params.get("tag") || "";
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const root = useRef<HTMLDivElement>(null);

  usePageMeta(
    tag ? `${tag} | Góc kiến thức Trung tâm Demo` : "Góc kiến thức | Trung tâm Demo",
    "Bài viết chuyên môn của Trung tâm Demo: kiến thức về phát triển của trẻ, can thiệp sớm và cách cha mẹ đồng hành cùng con tại nhà.",
  );

  const tags = useMemo(() => {
    const count = new Map<string, number>();
    posts.forEach((p) => p.tags.forEach((t) => count.set(t, (count.get(t) || 0) + 1)));
    return Array.from(count.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "vi"))
      .map(([t]) => t);
  }, [posts]);

  const filtered = useMemo(() => {
    const needle = fold(q.trim());
    return posts.filter(
      (p) =>
        (!tag || p.tags.includes(tag)) &&
        (!needle || fold(`${p.title} ${p.excerpt} ${p.tags.join(" ")} ${htmlToText(p.seoDescription)}`).includes(needle)),
    );
  }, [posts, tag, q]);

  const browsing = !tag && !q.trim();
  const featured = browsing ? filtered.find((p) => p.featured) || filtered[0] : undefined;
  const rest = featured ? filtered.filter((p) => p.id !== featured.id) : filtered;
  const visible = rest.slice(0, shown);

  useReveal(root, [loading, posts.length, tag, q, shown]);

  const pickTag = (t: string) => {
    setShown(PAGE);
    if (!t || t === tag) params.delete("tag");
    else params.set("tag", t);
    setParams(params, { replace: true });
  };

  return (
    <PublicLayout home={home}>
      <div ref={root}>
        <section className="pub-page-head">
          <div className="pub-container">
            <p className="pub-kicker pub-in">Góc kiến thức</p>
            <h1 className="pub-in" style={{ ["--d" as any]: "80ms" }}>
              Hiểu con hơn, đồng hành cùng con tốt hơn
            </h1>
            <p className="pub-lead pub-in" style={{ ["--d" as any]: "160ms" }}>
              Chia sẻ từ giáo viên Trung tâm Demo về sự phát triển của trẻ, can thiệp sớm và những hoạt động cha mẹ có
              thể cùng con luyện tập mỗi ngày.
            </p>
            <div className="pub-blog-tools pub-in" style={{ ["--d" as any]: "240ms" }}>
              <label className="pub-search">
                <i className="bi bi-search" aria-hidden="true" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setShown(PAGE);
                  }}
                  placeholder="Tìm bài viết…"
                  aria-label="Tìm bài viết"
                />
              </label>
              {tags.length > 0 && (
                <div className="pub-tag-row" role="group" aria-label="Lọc theo chủ đề">
                  <button
                    type="button"
                    className={`pub-tag ${!tag ? "is-active" : ""}`}
                    aria-pressed={!tag}
                    onClick={() => pickTag("")}
                  >
                    Tất cả
                  </button>
                  {tags.map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`pub-tag ${t === tag ? "is-active" : ""}`}
                      aria-pressed={t === tag}
                      onClick={() => pickTag(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="pub-section pub-blog-list">
          <div className="pub-container">
            {loading ? (
              <div className="pub-post-grid" aria-busy="true">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="pub-post-skel" />
                ))}
              </div>
            ) : error ? (
              <p className="pub-empty">Chưa tải được bài viết. Vui lòng thử lại sau ít phút.</p>
            ) : filtered.length === 0 ? (
              <p className="pub-empty">
                {posts.length === 0
                  ? "Các bài viết đầu tiên đang được chuẩn bị. Hẹn gặp lại cha mẹ sớm!"
                  : "Không có bài viết phù hợp."}
              </p>
            ) : (
              <>
                {featured && (
                  <div className="pub-featured">
                    <PostCard post={featured} big />
                  </div>
                )}
                <div className="pub-post-grid">
                  {visible.map((p, i) => (
                    <PostCard key={p.id} post={p} delay={(i % 3) * 80} />
                  ))}
                </div>
                {rest.length > shown && (
                  <div className="pub-center">
                    <button type="button" className="pub-btn pub-btn-ghost" onClick={() => setShown((n) => n + PAGE)}>
                      Xem thêm bài viết
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}
