import PizZip from "pizzip";
import { MediaItem } from "../../site/siteTypes";

type UploadFn = (files: File[]) => Promise<MediaItem[]>;

/** Convert a base64 data URI (e.g. from Word Online / Google Docs paste) to a File. */
function dataUrlToFile(dataUrl: string, name: string): File | null {
  const m = /^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i.exec(dataUrl.trim());
  if (!m) return null;
  try {
    const mime = m[1].toLowerCase();
    const bin = atob(m[2].replace(/\s+/g, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : mime.includes("gif") ? "gif" : "jpg";
    return new File([bytes], `${name}.${ext}`, { type: mime });
  } catch {
    return null;
  }
}

/** Convert an RTF hex string into a Uint8Array. */
function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, "");
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Extract PNG/JPEG images embedded inside Microsoft Word's RTF clipboard payload.
 * Desktop Word puts unreadable `file:///.../clip_image001.png` links into text/html,
 * while simultaneously embedding the exact raw image bytes as hex inside text/rtf.
 */
export function extractRtfImages(rtf: string): File[] {
  if (!rtf || !rtf.includes("\\pict")) return [];
  const files: File[] = [];

  // Walk the RTF stream respecting brace depth so we skip \nonshppict duplicates
  // and nested {\*\blipuid ...} groups inside \pict.
  let i = 0;
  const n = rtf.length;

  const skipGroup = (startIdx: number): number => {
    let depth = 0;
    let k = startIdx;
    while (k < n) {
      const ch = rtf[k];
      if (ch === "\\") {
        k += 2;
        continue;
      }
      if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth <= 0) return k + 1;
      }
      k++;
    }
    return n;
  };

  while (i < n) {
    if (rtf[i] === "{") {
      const head = rtf.slice(i, i + 40);
      if (/^\{\s*\\nonshppict\b/.test(head)) {
        i = skipGroup(i);
        continue;
      }
      if (/^\{\s*\\pict\b/.test(head)) {
        const end = skipGroup(i);
        const raw = rtf.slice(i, end);
        const isPng = /\\pngblip\b/.test(raw);
        const isJpg = /\\jpegblip\b/.test(raw);
        if (isPng || isJpg) {
          // Strip nested sub-groups (e.g. {\*\blipuid ...}) inside the pict block.
          let cleaned = "";
          let depth = 0;
          for (let k = 1; k < raw.length - 1; k++) {
            const ch = raw[k];
            if (ch === "{") {
              depth++;
              continue;
            }
            if (ch === "}") {
              depth = Math.max(0, depth - 1);
              continue;
            }
            if (depth === 0) cleaned += ch;
          }
          // Remove RTF control words (\picw123, \pngblip, etc.) leaving pure hex data.
          const hex = cleaned.replace(/\\[a-zA-Z]+-?\d* ?/g, "").replace(/[^0-9a-fA-F]/g, "");
          if (hex.length > 64) {
            const bytes = hexToBytes(hex);
            const mime = isPng ? "image/png" : "image/jpeg";
            const ext = isPng ? "png" : "jpg";
            files.push(new File([bytes], `word-image-${files.length + 1}.${ext}`, { type: mime }));
          }
        }
        i = end;
        continue;
      }
    }
    i++;
  }

  return files;
}

const isLocalImgSrc = (src: string) =>
  /^file:/i.test(src) || /^cid:/i.test(src) || (!/^https?:\/\//i.test(src) && !/^data:/i.test(src) && !src.startsWith("/"));

/**
 * Clean HTML pasted from Word / Google Docs / Web, extract any embedded images
 * (from data: URIs or Word's text/rtf clipboard), upload them through the media
 * pipeline, and convert 2–3 column Word tables into clean `.hv-cols` blocks.
 */
export async function processPastedWordHtml(
  rawHtml: string,
  rawRtf: string,
  uploadFiles: UploadFn,
): Promise<{ html: string; uploadedCount: number; skippedLocalCount: number }> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, "text/html");

  // Remove non-content Word boilerplate elements.
  doc.querySelectorAll("style, script, meta, link, title, xml, o\\:p").forEach((el) => el.remove());

  // Normalize headings: article title is H1, so body headings start at H2.
  doc.querySelectorAll("h1").forEach((h1) => {
    const h2 = doc.createElement("h2");
    h2.innerHTML = h1.innerHTML;
    h1.replaceWith(h2);
  });

  // Convert 2-column or 3-column Word layout tables into clean .hv-cols blocks.
  doc.querySelectorAll("table").forEach((table) => {
    const rows = Array.from(table.querySelectorAll("tr"));
    const frag = doc.createDocumentFragment();
    rows.forEach((tr) => {
      const cells = Array.from(tr.children).filter((el) => el.tagName === "TD" || el.tagName === "TH");
      if (cells.length === 2 || cells.length === 3) {
        const colsDiv = doc.createElement("div");
        colsDiv.className = "hv-cols";
        colsDiv.setAttribute("data-cols", String(cells.length));
        colsDiv.setAttribute("data-layout", "equal");
        cells.forEach((cell) => {
          const colDiv = doc.createElement("div");
          colDiv.className = "hv-col";
          const inner = cell.innerHTML.trim();
          colDiv.innerHTML = inner && /<(p|h2|h3|ul|ol|blockquote|img|div)\b/i.test(inner) ? inner : `<p>${inner}</p>`;
          colsDiv.appendChild(colDiv);
        });
        frag.appendChild(colsDiv);
      } else {
        cells.forEach((cell) => {
          const p = doc.createElement("p");
          p.innerHTML = cell.innerHTML;
          frag.appendChild(p);
        });
      }
    });
    table.replaceWith(frag);
  });

  // Collect images that need uploading (data: URIs + Desktop Word file:// images via RTF).
  const imgEls = Array.from(doc.querySelectorAll("img"));
  const rtfFiles = rawRtf ? extractRtfImages(rawRtf) : [];
  let rtfCursor = 0;

  const pending: { el: HTMLImageElement; file: File }[] = [];
  let skippedLocalCount = 0;

  for (const el of imgEls) {
    const src = (el.getAttribute("src") || "").trim();
    if (!src) {
      el.remove();
      continue;
    }
    if (/^data:image\//i.test(src)) {
      const file = dataUrlToFile(src, `pasted-image-${pending.length + 1}`);
      if (file) pending.push({ el, file });
      else el.remove();
    } else if (isLocalImgSrc(src)) {
      if (rtfCursor < rtfFiles.length) {
        pending.push({ el, file: rtfFiles[rtfCursor++] });
      } else {
        skippedLocalCount++;
        el.remove();
      }
    }
  }

  let uploadedCount = 0;
  if (pending.length > 0) {
    const uploaded = await uploadFiles(pending.map((p) => p.file));
    pending.forEach((entry, idx) => {
      const item = uploaded[idx];
      if (item && item.url) {
        entry.el.setAttribute("src", item.url);
        entry.el.setAttribute("alt", entry.el.getAttribute("alt") || item.name || "");
        uploadedCount++;
      } else {
        entry.el.remove();
      }
    });
  }

  // Strip noisy inline Word styles except text-align and float (used by RichImage).
  doc.body.querySelectorAll("*").forEach((el) => {
    const style = el.getAttribute("style") || "";
    if (!style) return;
    const alignMatch = /text-align\s*:\s*(left|center|right|justify)/i.exec(style);
    const floatMatch = el.tagName === "IMG" ? /float\s*:\s*(left|right)/i.exec(style) : null;
    if (el.tagName === "IMG" && floatMatch) {
      el.setAttribute("data-align", floatMatch[1].toLowerCase());
      el.setAttribute("data-width", "50");
      el.removeAttribute("style");
    } else if (alignMatch && (el.tagName === "P" || el.tagName === "H2" || el.tagName === "H3")) {
      el.setAttribute("style", `text-align: ${alignMatch[1].toLowerCase()}`);
    } else {
      el.removeAttribute("style");
    }
  });

  return { html: doc.body.innerHTML, uploadedCount, skippedLocalCount };
}

// --------------------------------------------------------------------------
// Direct .docx file importer (powered by PizZip, already installed).
// Preserves headings, bold/italic/underline, alignment, lists, hyperlinks,
// 2–3 column Word tables, AND extracts + uploads every embedded image!
// --------------------------------------------------------------------------

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main";

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function mimeFromExt(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() || "";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  if (ext === "bmp") return "image/bmp";
  return "image/jpeg";
}

export async function importDocxFile(
  docxFile: File,
  uploadFiles: UploadFn,
): Promise<{ html: string; titleSuggestion: string; imageCount: number }> {
  const buf = await docxFile.arrayBuffer();
  const zip = new PizZip(buf);

  const docXmlFile = zip.file("word/document.xml");
  if (!docXmlFile) throw new Error("Không đọc được nội dung file Word (.docx).");

  const parser = new DOMParser();
  const docXml = parser.parseFromString(docXmlFile.asText(), "application/xml");

  // Parse relationships (images + hyperlinks).
  const relsMap = new Map<string, { target: string; type: string }>();
  const relsFile = zip.file("word/_rels/document.xml.rels");
  if (relsFile) {
    const relsXml = parser.parseFromString(relsFile.asText(), "application/xml");
    Array.from(relsXml.getElementsByTagName("Relationship")).forEach((rel) => {
      const id = rel.getAttribute("Id") || "";
      const target = rel.getAttribute("Target") || "";
      const type = rel.getAttribute("Type") || "";
      if (id && target) relsMap.set(id, { target, type });
    });
  }

  // Collect unique image rIds referenced in document.xml in order of appearance.
  const imgOrder: string[] = [];
  const collectRId = (rId: string | null) => {
    if (!rId || imgOrder.includes(rId)) return;
    const rel = relsMap.get(rId);
    if (!rel) return;
    const norm = rel.target.replace(/^\/+/, "");
    const path = norm.startsWith("word/") ? norm : `word/${norm.replace(/^\.\.\//, "")}`;
    if (zip.file(path)) imgOrder.push(rId);
  };

  Array.from(docXml.getElementsByTagNameNS(A_NS, "blip")).forEach((b) =>
    collectRId(b.getAttributeNS(R_NS, "embed") || b.getAttribute("r:embed")),
  );
  Array.from(docXml.getElementsByTagName("v:imagedata")).forEach((v) =>
    collectRId(v.getAttributeNS(R_NS, "id") || v.getAttribute("r:id")),
  );

  // Upload all embedded images in one batch.
  const rIdToUrl = new Map<string, string>();
  const filesToUpload: { rId: string; file: File }[] = [];
  imgOrder.forEach((rId, idx) => {
    const rel = relsMap.get(rId);
    if (!rel) return;
    const norm = rel.target.replace(/^\/+/, "");
    const path = norm.startsWith("word/") ? norm : `word/${norm.replace(/^\.\.\//, "")}`;
    const zf = zip.file(path);
    if (!zf) return;
    const ext = path.split(".").pop()?.toLowerCase() || "png";
    // Skip non-web formats (emf/wmf) that browsers cannot decode cleanly.
    if (ext === "emf" || ext === "wmf") return;
    const u8 = zf.asUint8Array();
    const file = new File([u8], `docx-img-${idx + 1}.${ext}`, { type: mimeFromExt(path) });
    filesToUpload.push({ rId, file });
  });

  if (filesToUpload.length > 0) {
    const uploaded = await uploadFiles(filesToUpload.map((x) => x.file));
    filesToUpload.forEach((entry, idx) => {
      if (uploaded[idx]?.url) rIdToUrl.set(entry.rId, uploaded[idx].url);
    });
  }

  const renderRun = (run: Element): { inlineHtml: string; blockImgs: string[] } => {
    const rPr = run.getElementsByTagNameNS(W_NS, "rPr")[0];
    const hasFlag = (tag: string) => {
      const el = rPr?.getElementsByTagNameNS(W_NS, tag)[0];
      if (!el) return false;
      const val = el.getAttributeNS(W_NS, "val") || el.getAttribute("w:val");
      return val !== "0" && val !== "false" && val !== "none";
    };
    const isBold = hasFlag("b");
    const isItalic = hasFlag("i");
    const isUnderline = hasFlag("u");

    let textHtml = "";
    const blockImgs: string[] = [];

    Array.from(run.childNodes).forEach((child) => {
      if (child.nodeType !== 1) return;
      const el = child as Element;
      const local = el.localName;
      if (local === "t") {
        textHtml += escHtml(el.textContent || "");
      } else if (local === "br") {
        textHtml += "<br />";
      } else if (local === "tab") {
        textHtml += " ";
      } else if (local === "drawing" || local === "pict") {
        const blips = Array.from(el.getElementsByTagNameNS(A_NS, "blip"));
        blips.forEach((b) => {
          const rId = b.getAttributeNS(R_NS, "embed") || b.getAttribute("r:embed");
          const url = rId ? rIdToUrl.get(rId) : undefined;
          if (url) blockImgs.push(`<img src="${escHtml(url)}" alt="" data-align="center" data-width="100" />`);
        });
        const vImgs = Array.from(el.getElementsByTagName("v:imagedata"));
        vImgs.forEach((v) => {
          const rId = v.getAttributeNS(R_NS, "id") || v.getAttribute("r:id");
          const url = rId ? rIdToUrl.get(rId) : undefined;
          if (url) blockImgs.push(`<img src="${escHtml(url)}" alt="" data-align="center" data-width="100" />`);
        });
      }
    });

    if (textHtml) {
      if (isUnderline) textHtml = `<u>${textHtml}</u>`;
      if (isItalic) textHtml = `<em>${textHtml}</em>`;
      if (isBold) textHtml = `<strong>${textHtml}</strong>`;
    }
    return { inlineHtml: textHtml, blockImgs };
  };

  let firstHeadingText = "";

  const renderParagraph = (p: Element): { html: string; isList: boolean } => {
    const pPr = p.getElementsByTagNameNS(W_NS, "pPr")[0];
    const pStyle = pPr?.getElementsByTagNameNS(W_NS, "pStyle")[0]?.getAttributeNS(W_NS, "val") || "";
    const jc = pPr?.getElementsByTagNameNS(W_NS, "jc")[0]?.getAttributeNS(W_NS, "val") || "";
    const isList = Boolean(pPr?.getElementsByTagNameNS(W_NS, "numPr")[0]);

    let tag: "h2" | "h3" | "p" = "p";
    if (/^(Heading1|Heading2|Title|1|2)$/i.test(pStyle)) tag = "h2";
    else if (/^(Heading3|Subtitle|3)$/i.test(pStyle)) tag = "h3";

    const align =
      jc === "center" ? "center" : jc === "right" ? "right" : jc === "both" ? "justify" : "";
    const styleAttr = align ? ` style="text-align: ${align}"` : "";

    let inline = "";
    const imgs: string[] = [];

    Array.from(p.childNodes).forEach((node) => {
      if (node.nodeType !== 1) return;
      const el = node as Element;
      if (el.localName === "r") {
        const res = renderRun(el);
        inline += res.inlineHtml;
        imgs.push(...res.blockImgs);
      } else if (el.localName === "hyperlink") {
        const rId = el.getAttributeNS(R_NS, "id") || el.getAttribute("r:id");
        const href = rId ? relsMap.get(rId)?.target : "";
        let linkInner = "";
        Array.from(el.getElementsByTagNameNS(W_NS, "r")).forEach((r) => {
          const res = renderRun(r);
          linkInner += res.inlineHtml;
          imgs.push(...res.blockImgs);
        });
        if (linkInner) {
          inline += href && /^https?:\/\//i.test(href) ? `<a href="${escHtml(href)}">${linkInner}</a>` : linkInner;
        }
      }
    });

    const plain = inline.replace(/<[^>]+>/g, "").trim();
    if (!firstHeadingText && plain && (tag === "h2" || plain.length <= 120)) {
      firstHeadingText = plain;
    }

    const parts: string[] = [];
    if (plain) {
      parts.push(isList ? `<li><p${styleAttr}>${inline}</p></li>` : `<${tag}${styleAttr}>${inline}</${tag}>`);
    }
    imgs.forEach((imgHtml) => parts.push(imgHtml));
    return { html: parts.join(""), isList: isList && Boolean(plain) && imgs.length === 0 };
  };

  const renderContainerChildren = (container: Element): string => {
    const out: string[] = [];
    let listBuf: string[] = [];
    const flushList = () => {
      if (!listBuf.length) return;
      out.push(`<ul>${listBuf.join("")}</ul>`);
      listBuf = [];
    };

    Array.from(container.childNodes).forEach((node) => {
      if (node.nodeType !== 1) return;
      const el = node as Element;
      if (el.localName === "p") {
        const { html, isList } = renderParagraph(el);
        if (!html) return;
        if (isList) {
          listBuf.push(html);
        } else {
          flushList();
          out.push(html);
        }
      } else if (el.localName === "tbl") {
        flushList();
        const rows = Array.from(el.childNodes).filter(
          (n) => n.nodeType === 1 && (n as Element).localName === "tr",
        ) as Element[];
        rows.forEach((tr) => {
          const cells = Array.from(tr.childNodes).filter(
            (n) => n.nodeType === 1 && (n as Element).localName === "tc",
          ) as Element[];
          if (cells.length === 2 || cells.length === 3) {
            const colsHtml = cells
              .map((tc) => {
                const body = renderContainerChildren(tc).trim();
                return `<div class="hv-col">${body || "<p></p>"}</div>`;
              })
              .join("");
            out.push(`<div class="hv-cols" data-cols="${cells.length}" data-layout="equal">${colsHtml}</div>`);
          } else {
            cells.forEach((tc) => {
              const body = renderContainerChildren(tc).trim();
              if (body) out.push(body);
            });
          }
        });
      }
    });
    flushList();
    return out.join("");
  };

  const bodyEl = docXml.getElementsByTagNameNS(W_NS, "body")[0];
  const html = bodyEl ? renderContainerChildren(bodyEl) : "";
  const fallbackTitle = docxFile.name.replace(/\.docx$/i, "").replace(/[_-]+/g, " ").trim();

  return {
    html,
    titleSuggestion: firstHeadingText || fallbackTitle,
    imageCount: rIdToUrl.size,
  };
}
