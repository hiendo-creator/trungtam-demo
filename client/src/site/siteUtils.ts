import DOMPurify from "dompurify";

/** Firestore Timestamp | LocalTimestamp | millis | Date -> millis (0 if none). */
export function toMs(v: any): number {
  if (!v) return 0;
  if (typeof v === "number") return v;
  if (v instanceof Date) return v.getTime();
  if (typeof v.toMillis === "function") return v.toMillis();
  if (typeof v.seconds === "number") return v.seconds * 1000 + (v.nanoseconds || 0) / 1e6;
  return 0;
}

export function formatDateVi(ms: number): string {
  if (!ms) return "";
  const d = new Date(ms);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

/** "Dạy con nói: 5 bước" -> "day-con-noi-5-buoc" */
export function slugify(text: string): string {
  return (text || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

export function normalizeTag(tag: string): string {
  return (tag || "").replace(/\s+/g, " ").trim().slice(0, 40);
}

/** Video id from any common YouTube link (watch, youtu.be, shorts, embed). */
export function youtubeId(url: string): string | null {
  if (!url) return null;
  const m =
    /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(
      url,
    );
  return m ? m[1] : null;
}

export const youtubeThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

/** Resize a Cloudinary image on delivery (auto format/quality). Other URLs pass through. */
export function cdnImg(url: string, width: number): string {
  if (!url || !url.includes("res.cloudinary.com") || !url.includes("/upload/")) return url;
  return url.replace("/upload/", `/upload/f_auto,q_auto,c_limit,w_${width}/`);
}

export { canEditContent } from "./permissions";

export function htmlToText(html: string): string {
  return (html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function readMinutes(html: string): number {
  const words = htmlToText(html).split(" ").filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

// --------------------------------------------------------------------------
// Image compression (browser only). Every upload goes through this so the
// Cloudinary free quota holds: max 1600px on the long side, WebP ~0.8.
// --------------------------------------------------------------------------

export interface CompressedImage {
  dataUrl: string;
  width: number;
  height: number;
  bytes: number;
  originalBytes: number;
}

const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Không đọc được ảnh này."));
    };
    img.src = url;
  });
}

export async function compressImage(
  file: File,
  maxSide = 1600,
  quality = 0.8,
): Promise<CompressedImage> {
  if (!file.type.startsWith("image/")) throw new Error(`"${file.name}" không phải là ảnh.`);
  if (file.size > MAX_SOURCE_BYTES) throw new Error(`"${file.name}" lớn hơn 25MB.`);

  const img = await loadImage(file);
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ nén ảnh.");
  ctx.fillStyle = "#ffffff"; // transparent PNG -> white, not black, when JPEG is used
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let dataUrl = canvas.toDataURL("image/webp", quality);
  // Old Safari cannot encode WebP and silently returns PNG: use JPEG instead.
  if (!dataUrl.startsWith("data:image/webp")) dataUrl = canvas.toDataURL("image/jpeg", quality);

  const bytes = Math.round(((dataUrl.length - dataUrl.indexOf(",") - 1) * 3) / 4);
  return { dataUrl, width, height, bytes, originalBytes: file.size };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

// --------------------------------------------------------------------------
// HTML sanitizing for article bodies. YouTube iframes become
// <figure class="hv-yt" data-yt="ID"> placeholders that PostBody turns into
// click-to-play previews (no YouTube script until the reader asks for it).
// --------------------------------------------------------------------------

let hooked = false;
function ensureHooks() {
  if (hooked) return;
  hooked = true;
  DOMPurify.addHook("afterSanitizeAttributes", (node: Element) => {
    if (node.tagName === "A") {
      const href = node.getAttribute("href") || "";
      if (/^https?:\/\//i.test(href) && !href.startsWith(window.location.origin)) {
        node.setAttribute("target", "_blank");
        node.setAttribute("rel", "noopener noreferrer");
      }
    }
    if (node.tagName === "IMG") {
      node.setAttribute("loading", "lazy");
      node.setAttribute("decoding", "async");
      const src = node.getAttribute("src") || "";
      if (src) node.setAttribute("src", cdnImg(src, 1200));
    }
  });
}

export function sanitizePostHtml(html: string): string {
  if (!html) return "";
  ensureHooks();
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  doc.querySelectorAll("iframe").forEach((frame) => {
    const id = youtubeId(frame.getAttribute("src") || "");
    const wrapper = frame.closest("[data-youtube-video]") || frame;
    if (!id) {
      wrapper.remove();
    } else if (wrapper.parentElement === root) {
      // Top-level: PostBody renders a click-to-play preview here.
      const fig = doc.createElement("figure");
      fig.className = "hv-yt";
      fig.setAttribute("data-yt", id);
      wrapper.replaceWith(fig);
    } else {
      // Nested (inside a list, quote...): a plain link keeps the HTML valid.
      const a = doc.createElement("a");
      a.href = `https://www.youtube.com/watch?v=${id}`;
      a.textContent = "Xem video trên YouTube";
      wrapper.replaceWith(a);
    }
  });
  const body = doc.body.firstElementChild ? doc.body.firstElementChild.innerHTML : "";
  return DOMPurify.sanitize(body, {
    ADD_ATTR: ["target", "data-yt", "data-cols", "data-layout", "data-align", "data-width"],
    FORBID_TAGS: ["style", "iframe", "form", "input", "button", "script"],
    // style stays: TipTap writes text-align as an inline style.
    FORBID_ATTR: ["onerror", "onclick"],
  });
}
