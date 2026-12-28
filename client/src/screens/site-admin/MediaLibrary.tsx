import { DragEvent, useCallback, useEffect, useRef, useState } from "react";
import { handleToastError, handleToastSuccess } from "../../constants/handleToast";
import { deleteSiteImage, fetchMedia, uploadSiteImage } from "../../site/siteApi";
import { MediaItem } from "../../site/siteTypes";
import { cdnImg, compressImage, formatBytes } from "../../site/siteUtils";
import ConfirmDialog from "./ConfirmDialog";

// Image library: every upload is compressed in the browser first
// (compressImage: max 1600px, WebP) so the Cloudinary free quota lasts.

interface LogLine {
  key: string;
  text: string;
  state: "work" | "ok" | "err";
}

/** Compress + upload a list of files one by one. Shared by the library, the picker and the editor. */
export async function compressAndUpload(
  files: File[],
  onLog?: (line: LogLine) => void,
): Promise<MediaItem[]> {
  const done: MediaItem[] = [];
  for (const file of files) {
    const key = `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}`;
    onLog?.({ key, text: `${file.name}: đang nén…`, state: "work" });
    try {
      const c = await compressImage(file);
      onLog?.({
        key,
        text: `${file.name}: đã nén ${formatBytes(c.originalBytes)} → ${formatBytes(c.bytes)}, đang tải lên…`,
        state: "work",
      });
      const item = await uploadSiteImage({
        imageBase64: c.dataUrl,
        name: file.name.replace(/\.[^.]+$/, ""),
        width: c.width,
        height: c.height,
      });
      done.push(item);
      onLog?.({
        key,
        text: `${file.name}: đã nén ${formatBytes(c.originalBytes)} → ${formatBytes(c.bytes)} · xong`,
        state: "ok",
      });
    } catch (err: any) {
      onLog?.({ key, text: `${file.name}: ${err?.message || "tải lên thất bại"}`, state: "err" });
    }
  }
  return done;
}

function imageFiles(list: FileList | null): File[] {
  return Array.from(list || []).filter((f) => f.type.startsWith("image/"));
}

interface MediaPanelProps {
  /** When set, clicking an image picks it (picker mode). */
  onPick?: (item: MediaItem) => void;
}

function MediaPanel({ onPick }: MediaPanelProps) {
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [log, setLog] = useState<LogLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [toDelete, setToDelete] = useState<MediaItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      setItems(await fetchMedia());
    } catch (err: any) {
      handleToastError(err?.message || "Không tải được thư viện ảnh.");
      setItems([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const upload = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    setLog([]);
    const added = await compressAndUpload(files, (line) =>
      setLog((prev) => {
        const i = prev.findIndex((l) => l.key === line.key);
        if (i < 0) return [...prev, line];
        const next = prev.slice();
        next[i] = line;
        return next;
      }),
    );
    if (added.length) setItems((prev) => [...added.reverse(), ...(prev || [])]);
    setBusy(false);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setOver(false);
    if (!busy) upload(imageFiles(e.dataTransfer.files));
  };

  const copyLink = async (item: MediaItem) => {
    try {
      await navigator.clipboard.writeText(item.url);
      handleToastSuccess("Đã sao chép liên kết ảnh");
    } catch {
      handleToastError("Không sao chép được, hãy thử lại.");
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteSiteImage(toDelete.id);
      setItems((prev) => (prev || []).filter((m) => m.id !== toDelete.id));
      handleToastSuccess("Đã xoá ảnh");
      setToDelete(null);
    } catch (err: any) {
      handleToastError(err?.message || "Xoá ảnh thất bại.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <div
        className={`sa-drop ${over ? "over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        <i className="bi bi-cloud-arrow-up" />
        <div style={{ marginBottom: 8 }}>Kéo thả ảnh vào đây, hoặc</div>
        <button type="button" className="sa-btn primary" disabled={busy} onClick={() => inputRef.current?.click()}>
          <i className="bi bi-image" /> {busy ? "Đang tải lên…" : "Chọn ảnh từ máy"}
        </button>
        <div className="sa-hint" style={{ marginTop: 8 }}>
          Ảnh được tự động nén (tối đa 1600px, định dạng WebP) trước khi lưu, để tiết kiệm dung lượng.
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            upload(imageFiles(e.target.files));
            e.target.value = "";
          }}
        />
      </div>

      {log.length > 0 && (
        <ul className="sa-upload-log">
          {log.map((l) => (
            <li key={l.key} className={l.state}>
              <i
                className={`bi ${
                  l.state === "ok" ? "bi-check-circle" : l.state === "err" ? "bi-exclamation-circle" : "bi-arrow-repeat"
                }`}
              />
              {l.text}
            </li>
          ))}
        </ul>
      )}

      {items === null ? (
        <div className="sa-loading">Đang tải thư viện ảnh…</div>
      ) : items.length === 0 ? (
        <div className="sa-empty">
          <i className="bi bi-images" />
          Chưa có ảnh nào. Tải ảnh đầu tiên lên ở trên.
        </div>
      ) : (
        <div className="sa-media-grid">
          {items.map((m) => (
            <div
              key={m.id}
              className={`sa-media-item ${onPick ? "pickable" : ""}`}
              tabIndex={onPick ? 0 : undefined}
              role={onPick ? "button" : undefined}
              onClick={onPick ? () => onPick(m) : undefined}
              onKeyDown={
                onPick
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onPick(m);
                      }
                    }
                  : undefined
              }
            >
              <div className="sa-media-thumb">
                <img src={cdnImg(m.url, 300)} alt={m.name} loading="lazy" />
              </div>
              <div className="sa-media-info">
                <div className="sa-media-name" title={m.name}>
                  {m.name || "Ảnh"}
                </div>
                {m.width > 0 && `${m.width}×${m.height}`}
                {m.bytes > 0 && ` · ${formatBytes(m.bytes)}`}
              </div>
              {!onPick && (
                <div className="sa-media-actions">
                  <button type="button" className="sa-btn sm" onClick={() => copyLink(m)}>
                    <i className="bi bi-link-45deg" /> Sao chép link
                  </button>
                  <button
                    type="button"
                    className="sa-btn sm danger"
                    onClick={() => setToDelete(m)}
                    aria-label={`Xoá ảnh ${m.name}`}
                  >
                    <i className="bi bi-trash" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        show={Boolean(toDelete)}
        title="Xoá ảnh này?"
        danger
        confirmLabel="Xoá ảnh"
        busy={deleting}
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      >
        Ảnh sẽ bị xoá khỏi kho lưu trữ. Bài viết hoặc mục trang chủ đang dùng ảnh này sẽ không còn hiển thị được ảnh.
      </ConfirmDialog>
    </div>
  );
}

export default function MediaLibrary() {
  return (
    <div className="sa-card">
      <h2 className="sa-card-title">
        <i className="bi bi-images" /> Thư viện ảnh
      </h2>
      <MediaPanel />
    </div>
  );
}

export function MediaPickerModal({
  show,
  onClose,
  onPick,
  title = "Chọn ảnh",
}: {
  show: boolean;
  onClose: () => void;
  onPick: (item: MediaItem) => void;
  title?: string;
}) {
  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [show, onClose]);

  if (!show) return null;
  return (
    <div className="sa-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sa-modal wide" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sa-modal-head">
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button type="button" className="sa-btn ghost" onClick={onClose} aria-label="Đóng">
            <i className="bi bi-x-lg" />
          </button>
        </div>
        <div className="sa-hint" style={{ marginBottom: 10 }}>
          Bấm vào một ảnh để chọn, hoặc tải ảnh mới lên.
        </div>
        <div className="sa-modal-scroll">
          <MediaPanel
            onPick={(item) => {
              onPick(item);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
}
