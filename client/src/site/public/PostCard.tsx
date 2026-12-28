import { Link } from "react-router-dom";
import { PostMeta } from "../siteTypes";
import { cdnImg, formatDateVi } from "../siteUtils";

export default function PostCard({
  post,
  big = false,
  reveal = true,
  delay = 0,
}: {
  post: PostMeta;
  big?: boolean;
  reveal?: boolean;
  delay?: number;
}) {
  return (
    <article
      className={`pub-post-card ${big ? "is-big" : ""}`}
      {...(reveal ? { "data-reveal": "" } : {})}
      style={{ ["--d" as any]: `${delay}ms` }}
    >
      <Link to={`/blog/${post.slug}`} className="pub-post-cover" tabIndex={-1} aria-hidden="true">
        {post.coverUrl ? (
          <img src={cdnImg(post.coverUrl, big ? 1100 : 640)} alt="" loading="lazy" decoding="async" />
        ) : (
          <span className="pub-post-cover-empty">
            <i className="bi bi-journal-text" />
          </span>
        )}
      </Link>
      <div className="pub-post-body">
        {post.tags.length > 0 && (
          <div className="pub-post-tags">
            {post.tags.slice(0, 2).map((t) => (
              <Link key={t} to={`/blog?tag=${encodeURIComponent(t)}`} className="pub-tag">
                {t}
              </Link>
            ))}
          </div>
        )}
        <h3>
          <Link to={`/blog/${post.slug}`}>{post.title}</Link>
        </h3>
        {post.excerpt && <p>{post.excerpt}</p>}
        <div className="pub-post-meta">
          <span>{formatDateVi(post.publishedAt)}</span>
          <span aria-hidden="true">·</span>
          <span>{post.readMinutes} phút đọc</span>
        </div>
      </div>
    </article>
  );
}
