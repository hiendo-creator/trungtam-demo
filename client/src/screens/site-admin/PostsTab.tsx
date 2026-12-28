import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { handleToastError, handleToastSuccess } from "../../constants/handleToast";
import { deletePost, fetchAllPosts } from "../../site/siteApi";
import { PostMeta } from "../../site/siteTypes";
import { cdnImg, formatDateVi, slugify } from "../../site/siteUtils";
import ConfirmDialog from "./ConfirmDialog";

type Filter = "all" | "published" | "draft";

export default function PostsTab() {
  const navigate = useNavigate();
  const [posts, setPosts] = useState<PostMeta[] | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [toDelete, setToDelete] = useState<PostMeta | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchAllPosts()
      .then((list) => alive && setPosts(list))
      .catch((err) => {
        handleToastError(err?.message || "Không tải được danh sách bài viết.");
        if (alive) setPosts([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  const counts = useMemo(() => {
    const list = posts || [];
    return {
      all: list.length,
      published: list.filter((p) => p.status === "published").length,
      draft: list.filter((p) => p.status === "draft").length,
    };
  }, [posts]);

  const shown = useMemo(() => {
    const q = slugify(search).replace(/-/g, " ");
    return (posts || []).filter((p) => {
      if (filter !== "all" && p.status !== filter) return false;
      if (!q) return true;
      const hay = slugify(`${p.title} ${p.tags.join(" ")} ${p.authorName}`).replace(/-/g, " ");
      return hay.includes(q);
    });
  }, [posts, search, filter]);

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deletePost(toDelete.id);
      setPosts((prev) => (prev || []).filter((p) => p.id !== toDelete.id));
      handleToastSuccess("Đã xoá bài viết");
      setToDelete(null);
    } catch (err: any) {
      handleToastError(err?.message || "Xoá bài viết thất bại.");
    } finally {
      setDeleting(false);
    }
  };

  const edit = (p: PostMeta) => navigate(`/app/noi-dung/bai-viet/${p.id}`);

  return (
    <div>
      <div className="sa-toolbar-row">
        <input
          className="sa-input"
          type="search"
          placeholder="Tìm theo tiêu đề, thẻ, tác giả…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Tìm bài viết"
        />
        <div className="sa-seg" role="group" aria-label="Lọc theo trạng thái">
          {(
            [
              ["all", "Tất cả"],
              ["published", "Đã đăng"],
              ["draft", "Nháp"],
            ] as [Filter, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={filter === key ? "active" : ""}
              onClick={() => setFilter(key)}
              aria-pressed={filter === key}
            >
              {label} ({counts[key]})
            </button>
          ))}
        </div>
        <div className="sa-grow" />
        <button type="button" className="sa-btn primary" onClick={() => navigate("/app/noi-dung/bai-viet/moi")}>
          <i className="bi bi-pencil-square" /> Viết bài mới
        </button>
      </div>

      {posts === null ? (
        <div className="sa-loading">Đang tải bài viết…</div>
      ) : shown.length === 0 ? (
        <div className="sa-empty">
          <i className="bi bi-journal-text" />
          {posts.length === 0
            ? "Chưa có bài viết nào. Bấm “Viết bài mới” để bắt đầu."
            : "Không có bài nào khớp với bộ lọc."}
        </div>
      ) : (
        shown.map((p) => (
          <div className="sa-post-row" key={p.id}>
            {p.coverUrl ? (
              <img className="sa-post-thumb" src={cdnImg(p.coverUrl, 160)} alt="" loading="lazy" />
            ) : (
              <div className="sa-post-thumb">
                <i className="bi bi-image" />
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <h3 className="sa-post-title" onClick={() => edit(p)}>
                {p.title || "(Chưa có tiêu đề)"}
              </h3>
              <div className="sa-post-meta">
                <span className={`sa-chip ${p.status}`}>{p.status === "published" ? "Đã đăng" : "Nháp"}</span>
                {p.featured && (
                  <span className="sa-chip featured">
                    <i className="bi bi-pin-angle-fill" /> Nổi bật
                  </span>
                )}
                {p.tags.slice(0, 4).map((t) => (
                  <span key={t} className="sa-chip">
                    #{t}
                  </span>
                ))}
                <span>
                  Cập nhật {formatDateVi(p.updateAt || p.createAt)}
                  {p.authorName && ` · ${p.authorName}`}
                </span>
              </div>
            </div>
            <div className="sa-post-actions">
              <button type="button" className="sa-btn sm" onClick={() => edit(p)}>
                <i className="bi bi-pencil" /> Sửa
              </button>
              {p.status === "published" && (
                <a className="sa-btn sm" href={`/blog/${p.slug}`} target="_blank" rel="noreferrer">
                  <i className="bi bi-box-arrow-up-right" /> Xem
                </a>
              )}
              <button
                type="button"
                className="sa-btn sm danger"
                onClick={() => setToDelete(p)}
                aria-label={`Xoá bài ${p.title}`}
              >
                <i className="bi bi-trash" />
              </button>
            </div>
          </div>
        ))
      )}

      <ConfirmDialog
        show={Boolean(toDelete)}
        title="Xoá bài viết?"
        danger
        confirmLabel="Xoá bài"
        busy={deleting}
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      >
        Bài “{toDelete?.title}” sẽ bị xoá vĩnh viễn và không khôi phục được. Nếu chỉ muốn ẩn khỏi trang web, hãy mở bài
        và bấm “Gỡ xuống”.
      </ConfirmDialog>
    </div>
  );
}
