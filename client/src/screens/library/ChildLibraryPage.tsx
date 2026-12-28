import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { handleToastError, handleToastSuccess } from "../../constants/handleToast";
import MediaLibraryView from "../../parent/MediaLibraryView";
import {
  ChildMediaItem,
  deleteChildMedia,
  errorText,
  formatBytes,
  googleDriveIdOf,
  listChildMedia,
  saveChildMedia,
  signChildMediaUpload,
  youtubeIdOf,
} from "../../parent/parentApi";
import { useChildStore, useTitleNavbarStore } from "../../zustand";
import "../../parent/parent.css";
import "../../parent/mediaLibrary.css";

const MAX_IMAGE_DIM = 1280;
const MAX_VIDEO_BYTES = 60 * 1024 * 1024; // 60 MB

const todayStr = () => new Date().toISOString().slice(0, 10);

/** Resize & compress phone photos client-side (max 1280px, WebP 0.78) to cut storage & bandwidth cost. */
async function optimizeImageFile(file: File): Promise<{ blob: Blob; width: number; height: number; ext: string }> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Không đọc được file ảnh."));
      el.src = bitmapUrl;
    });
    const ratio = Math.min(1, MAX_IMAGE_DIM / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * ratio));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { blob: file, width, height, ext: "jpg" };
    ctx.drawImage(img, 0, 0, width, height);

    const toBlob = (mime: string, q: number) =>
      new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), mime, q));

    let blob = await toBlob("image/webp", 0.78);
    let ext = "webp";
    if (!blob || blob.type !== "image/webp") {
      blob = await toBlob("image/jpeg", 0.82);
      ext = "jpg";
    }
    return { blob: blob || file, width, height, ext };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

/** Read local video duration & resolution before upload. */
async function probeVideoMeta(file: File): Promise<{ duration: number; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve) => {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.onloadedmetadata = () =>
        resolve({
          duration: Number.isFinite(v.duration) ? Math.round(v.duration) : 0,
          width: v.videoWidth || 0,
          height: v.videoHeight || 0,
        });
      v.onerror = () => resolve({ duration: 0, width: 0, height: 0 });
      v.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** XHR upload with real-time percentage progress (works for both Cloudinary POST and R2 PUT). */
function xhrUpload(
  method: "POST" | "PUT",
  url: string,
  body: FormData | Blob,
  contentType: string | undefined,
  onProgress: (pct: number) => void,
): Promise<any> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    if (contentType && method === "PUT") {
      xhr.setRequestHeader("Content-Type", contentType);
    }
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(xhr.responseText ? JSON.parse(xhr.responseText) : {});
        } catch {
          resolve({});
        }
      } else {
        reject(new Error(`Tải file lên thất bại (HTTP ${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error("Lỗi mạng khi tải file lên. Vui lòng thử lại."));
    xhr.send(body);
  });
}

function fileToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Không đọc được file."));
    reader.readAsDataURL(blob);
  });
}

export default function ChildLibraryPage() {
  const { childId } = useParams();
  const storeChild = useChildStore((s) => s.child);
  const child = storeChild?.id === childId ? storeChild : null;
  const setTitleNavbar = useTitleNavbarStore((s) => s.setTitleNavbar);

  const [items, setItems] = useState<ChildMediaItem[]>([]);
  const [canEdit, setCanEdit] = useState(false);
  const [storageProvider, setStorageProvider] = useState("cloudinary");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Composer state
  const [mode, setMode] = useState<"upload" | "link">("upload");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayStr());
  const [linkUrl, setLinkUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [progressPct, setProgressPct] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTitleNavbar({
      title: "Thư viện học tập",
      subTitle: child
        ? `${child.fullName} · Ảnh, video học mỗi ngày chia sẻ cùng phụ huynh`
        : "Ảnh, video học mỗi ngày chia sẻ cùng phụ huynh",
    });
  }, [child, setTitleNavbar]);

  const load = useCallback(async () => {
    if (!childId) return;
    setLoading(true);
    try {
      const res = await listChildMedia(childId);
      setItems(res.items || []);
      setCanEdit(Boolean(res.canEdit));
      setStorageProvider(res.storageProvider || "cloudinary");
      setError("");
    } catch (err) {
      setError(errorText(err, "Không tải được thư viện học tập."));
    } finally {
      setLoading(false);
    }
  }, [childId]);

  useEffect(() => {
    setItems([]);
    load();
  }, [load]);

  const onPickFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    if (!list.length) return;
    const valid: File[] = [];
    for (const f of list) {
      const isVid = f.type.startsWith("video/");
      const isImg = f.type.startsWith("image/");
      if (!isVid && !isImg) {
        handleToastError(`File "${f.name}" không phải ảnh hoặc video.`);
        continue;
      }
      if (isVid && f.size > MAX_VIDEO_BYTES) {
        handleToastError(
          `Video "${f.name}" nặng ${formatBytes(f.size)} (> 60 MB). Hãy quay ngắn hơn hoặc dùng link YouTube / Google Drive.`,
        );
        continue;
      }
      valid.push(f);
    }
    if (valid.length) {
      setSelectedFiles((prev) => [...prev, ...valid].slice(0, 10));
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeQueuedFile = (idx: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!childId || !selectedFiles.length) return;
    setBusy(true);
    setProgressPct(0);
    const added: ChildMediaItem[] = [];
    try {
      for (let i = 0; i < selectedFiles.length; i++) {
        const rawFile = selectedFiles[i];
        const isVideo = rawFile.type.startsWith("video/");
        const label = `(${i + 1}/${selectedFiles.length}) ${rawFile.name}`;

        let uploadBlob: Blob = rawFile;
        let width = 0;
        let height = 0;
        let duration = 0;
        let fileName = rawFile.name;

        if (!isVideo) {
          setProgressText(`Đang tối ưu độ phân giải ảnh ${label}...`);
          const opt = await optimizeImageFile(rawFile);
          uploadBlob = opt.blob;
          width = opt.width;
          height = opt.height;
          fileName = `photo_${Date.now()}.${opt.ext}`;
        } else {
          setProgressText(`Đang đọc thông tin video ${label}...`);
          const meta = await probeVideoMeta(rawFile);
          duration = meta.duration;
          width = meta.width;
          height = meta.height;
        }

        setProgressText(`Đang xin quyền tải lên ${label}...`);
        const sig = await signChildMediaUpload({
          childId,
          kind: isVideo ? "video" : "image",
          fileName,
          mimeType: uploadBlob.type || rawFile.type,
          bytes: uploadBlob.size,
        });

        let finalUrl = "";
        let rawUrl = "";
        let publicId = "";
        let storageKey = "";
        let uploadedBytes = uploadBlob.size;

        if (sig.provider === "cloudinary" && sig.uploadUrl && sig.fields) {
          setProgressText(`Đang tải lên ${label} (${formatBytes(uploadBlob.size)})...`);
          const fd = new FormData();
          Object.entries(sig.fields).forEach(([k, v]) => fd.append(k, v));
          fd.append("file", uploadBlob, fileName);
          const up = await xhrUpload("POST", sig.uploadUrl, fd, undefined, (pct) => {
            setProgressPct(Math.round(((i + pct / 100) / selectedFiles.length) * 100));
          });
          rawUrl = up.secure_url || "";
          finalUrl = rawUrl;
          publicId = up.public_id || "";
          uploadedBytes = Number(up.bytes) || uploadBlob.size;
          if (!width && up.width) width = Number(up.width);
          if (!height && up.height) height = Number(up.height);
          if (!duration && up.duration) duration = Math.round(Number(up.duration));
        } else if (sig.provider === "r2" && sig.uploadUrl && sig.publicUrl) {
          setProgressText(`Đang tải lên R2 ${label} (${formatBytes(uploadBlob.size)})...`);
          await xhrUpload("PUT", sig.uploadUrl, uploadBlob, uploadBlob.type || rawFile.type || "application/octet-stream", (pct) => {
            setProgressPct(Math.round(((i + pct / 100) / selectedFiles.length) * 100));
          });
          rawUrl = sig.publicUrl;
          finalUrl = sig.publicUrl;
          storageKey = sig.storageKey || "";
        } else {
          // Local test mode
          const dataUrl = await fileToDataUrl(uploadBlob);
          rawUrl = dataUrl;
          finalUrl = dataUrl;
        }

        setProgressText(`Đang lưu vào thư viện ${label}...`);
        const saved = await saveChildMedia({
          childId,
          kind: isVideo ? "video" : "image",
          source: "upload",
          provider: sig.provider,
          url: finalUrl,
          rawUrl,
          publicId,
          storageKey,
          title:
            selectedFiles.length === 1
              ? title.trim() || rawFile.name.replace(/\.[^.]+$/, "")
              : title.trim()
                ? `${title.trim()} (${i + 1})`
                : rawFile.name.replace(/\.[^.]+$/, ""),
          note: note.trim(),
          date,
          bytes: uploadedBytes,
          duration,
          width,
          height,
        });
        added.push(saved.item);
        setProgressPct(Math.round(((i + 1) / selectedFiles.length) * 100));
      }

      setItems((prev) =>
        [...added, ...prev].sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.createAt - a.createAt),
      );
      setSelectedFiles([]);
      setTitle("");
      setNote("");
      handleToastSuccess(`Đã đăng ${added.length} mục lên Thư viện học tập!`);
    } catch (err) {
      handleToastError(errorText(err, "Tải lên thất bại. Vui lòng thử lại."));
    } finally {
      setBusy(false);
      setProgressText("");
      setProgressPct(0);
    }
  };

  const detectedLinkKind = youtubeIdOf(linkUrl) ? "youtube" : googleDriveIdOf(linkUrl) ? "gdrive" : null;

  const handleLinkSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!childId) return;
    const cleanUrl = linkUrl.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
      return handleToastError("Vui lòng nhập đường dẫn bắt đầu bằng https://");
    }
    const kind = youtubeIdOf(cleanUrl) ? "youtube" : "gdrive";
    if (kind === "gdrive" && !/drive\.google\.com/i.test(cleanUrl)) {
      return handleToastError("Vui lòng dán link YouTube hoặc Google Drive hợp lệ.");
    }
    setBusy(true);
    try {
      const saved = await saveChildMedia({
        childId,
        kind,
        source: "link",
        provider: kind,
        url: cleanUrl,
        rawUrl: cleanUrl,
        title: title.trim() || (kind === "youtube" ? "Video học tập (YouTube)" : "Video / Tài liệu (Google Drive)"),
        note: note.trim(),
        date,
      });
      setItems((prev) =>
        [saved.item, ...prev].sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.createAt - a.createAt),
      );
      setLinkUrl("");
      setTitle("");
      setNote("");
      handleToastSuccess("Đã gắn liên kết vào Thư viện học tập!");
    } catch (err) {
      handleToastError(errorText(err, "Chưa lưu được liên kết."));
    } finally {
      setBusy(false);
    }
  };

  const handleEdit = async (it: ChildMediaItem, patch: { title: string; note: string; date: string }) => {
    if (!childId) return;
    try {
      const res = await saveChildMedia({
        childId,
        id: it.id,
        kind: it.kind,
        source: it.source,
        provider: it.provider,
        url: it.url,
        title: patch.title,
        note: patch.note,
        date: patch.date,
      });
      setItems((prev) =>
        prev
          .map((x) => (x.id === it.id ? res.item : x))
          .sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.createAt - a.createAt),
      );
      handleToastSuccess("Đã cập nhật thông tin.");
    } catch (err) {
      handleToastError(errorText(err, "Chưa cập nhật được."));
      throw err;
    }
  };

  const handleDelete = async (it: ChildMediaItem) => {
    if (!window.confirm(`Xoá "${it.title || "mục này"}" khỏi Thư viện học tập của bé?`)) return;
    try {
      await deleteChildMedia(it.id);
      setItems((prev) => prev.filter((x) => x.id !== it.id));
      handleToastSuccess("Đã xoá khỏi thư viện.");
    } catch (err) {
      handleToastError(errorText(err, "Chưa xoá được."));
    }
  };

  if (!childId) return null;

  return (
    <section className="ph-page">
      {canEdit && (
        <div className="ml-composer">
          <div className="ml-composer-head">
            <h3>
              <i className="bi bi-cloud-arrow-up-fill" /> Đăng ảnh / video học tập của bé
            </h3>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span className="ml-storage-badge">
                Lưu trữ: {storageProvider === "r2" ? "Cloudflare R2" : storageProvider === "local" ? "Local Test" : "Cloudinary (Tối ưu 720p/WebP)"}
              </span>
              <div className="ml-mode-tabs">
                <button type="button" className={mode === "upload" ? "is-active" : ""} onClick={() => setMode("upload")}>
                  <i className="bi bi-phone" /> Tải từ máy
                </button>
                <button type="button" className={mode === "link" ? "is-active" : ""} onClick={() => setMode("link")}>
                  <i className="bi bi-link-45deg" /> Link YouTube / Drive
                </button>
              </div>
            </div>
          </div>

          {mode === "upload" ? (
            <form onSubmit={handleUploadSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                multiple
                style={{ display: "none" }}
                onChange={onPickFiles}
              />
              <div
                className="ml-dropzone"
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileInputRef.current?.click()}
              >
                <i className="bi bi-images" />
                <strong>Chọn ảnh hoặc video từ điện thoại / máy tính</strong>
                <small>
                  Ảnh tự nén gọn (tối đa 1280px WebP) · Video tự tối ưu phát 720p tiết kiệm dung lượng (tối đa 60 MB/video)
                </small>
              </div>

              {selectedFiles.length > 0 && (
                <div className="ml-file-list">
                  {selectedFiles.map((f, i) => (
                    <div key={`${f.name}-${i}`} className="ml-file-chip">
                      <div className="ml-file-chip-info">
                        <i className={`bi ${f.type.startsWith("video/") ? "bi-camera-video-fill text-primary" : "bi-image-fill text-success"}`} />
                        <span>{f.name}</span>
                        <small>{formatBytes(f.size)}</small>
                      </div>
                      <button
                        type="button"
                        className="ml-btn-sm is-danger"
                        disabled={busy}
                        onClick={() => removeQueuedFile(i)}
                      >
                        <i className="bi bi-x-lg" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="ml-form-row">
                <div className="ml-field">
                  <label>Tiêu đề (không bắt buộc)</label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: Bé tập gọi tên đồ vật buổi sáng"
                    maxLength={200}
                    disabled={busy}
                  />
                </div>
                <div className="ml-field">
                  <label>Ngày học</label>
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={busy} />
                </div>
              </div>

              <div className="ml-field">
                <label>Ghi chú gửi phụ huynh</label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Nhận xét ngắn về tiết học hoặc hướng dẫn ba mẹ luyện thêm ở nhà..."
                  maxLength={2000}
                  disabled={busy}
                />
              </div>

              {busy && (
                <div className="ml-progress-wrap">
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, fontWeight: 600, color: "#15355e" }}>
                    <span>{progressText || "Đang tải lên..."}</span>
                    <span>{progressPct}%</span>
                  </div>
                  <div className="ml-progress-bar">
                    <div style={{ width: `${progressPct}%` }} />
                  </div>
                </div>
              )}

              <div className="pp-row-actions">
                <button type="submit" className="pp-btn" disabled={busy || selectedFiles.length === 0}>
                  <i className="bi bi-cloud-upload" />{" "}
                  {busy ? `Đang tải (${progressPct}%)...` : `Đăng lên thư viện (${selectedFiles.length} file)`}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleLinkSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="ml-field">
                <label>Đường dẫn YouTube hoặc Google Drive</label>
                <input
                  type="url"
                  required
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://youtu.be/... hoặc https://drive.google.com/file/d/..."
                  disabled={busy}
                />
                {detectedLinkKind && (
                  <small style={{ color: "#168255", fontWeight: 600 }}>
                    <i className="bi bi-check-circle-fill" />{" "}
                    {detectedLinkKind === "youtube" ? "Đã nhận diện video YouTube (phát trực tiếp trong ứng dụng)" : "Đã nhận diện tệp Google Drive (xem trực tiếp trong ứng dụng)"}
                  </small>
                )}
              </div>

              <div className="ml-form-row">
                <div className="ml-field">
                  <label>Tiêu đề</label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: Video tiết can thiệp 1:1 ngày 28/12"
                    maxLength={200}
                    disabled={busy}
                  />
                </div>
                <div className="ml-field">
                  <label>Ngày học</label>
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={busy} />
                </div>
              </div>

              <div className="ml-field">
                <label>Ghi chú gửi phụ huynh</label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Mô tả nội dung video hoặc điểm tiến bộ của bé..."
                  maxLength={2000}
                  disabled={busy}
                />
              </div>

              <div className="ml-tip">
                <i className="bi bi-info-circle-fill" /> <b>Mẹo:</b> Với <b>YouTube</b> nên để chế độ <i>Không công khai (Unlisted)</i>. Với <b>Google Drive</b> nhớ bật quyền <i>“Bất kỳ ai có đường liên kết đều có thể xem”</i> để phụ huynh mở xem được ngay.
              </div>

              <div className="pp-row-actions">
                <button type="submit" className="pp-btn" disabled={busy || !linkUrl.trim()}>
                  <i className="bi bi-plus-circle" /> {busy ? "Đang lưu..." : "Lưu vào thư viện"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {error ? (
        <div className="pp-empty">
          <i className="bi bi-exclamation-triangle" />
          <h3>Không tải được thư viện</h3>
          <p>{error}</p>
          <button type="button" className="pp-btn" onClick={load}>
            Thử lại
          </button>
        </div>
      ) : loading ? (
        <div className="pp-loading">
          <span className="pt-spin" /> Đang tải thư viện học tập...
        </div>
      ) : (
        <MediaLibraryView
          items={items}
          canEdit={canEdit}
          emptyText={
            canEdit
              ? "Hãy tải ảnh/video đầu tiên từ điện thoại hoặc gắn link YouTube / Google Drive ở khung phía trên."
              : "Giáo viên phụ trách chưa đăng ảnh hoặc video nào cho bé."
          }
          onEdit={canEdit ? handleEdit : undefined}
          onDelete={canEdit ? handleDelete : undefined}
        />
      )}
    </section>
  );
}
