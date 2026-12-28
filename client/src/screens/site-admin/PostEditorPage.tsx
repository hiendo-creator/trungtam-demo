import TextAlign from "@tiptap/extension-text-align";
import Youtube from "@tiptap/extension-youtube";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ChangeEvent, MouseEvent as ReactMouseEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  handleToastError,
  handleToastInfo,
  handleToastSuccess,
  handleToastWarn,
} from "../../constants/handleToast";
import { IS_LOCAL_MODE } from "../../firebase.config";
import PostBody from "../../site/PostBody";
import { fetchAllPosts, fetchPostForEdit, savePost } from "../../site/siteApi";
import { MediaItem, PostStatus } from "../../site/siteTypes";
import { canEditContent, cdnImg, htmlToText, slugify } from "../../site/siteUtils";
import { useUserStore } from "../../zustand";
import { NoContentAccess, SiteAdminTopbar } from "./ContentAdminPage";
import { Column, Columns, RichImage } from "./editorExtensions";
import EditorToolbar from "./EditorToolbar";
import { compressAndUpload, MediaPickerModal } from "./MediaLibrary";
import { CoverCard, DetailsCard, PostForm, PublishCard, SeoCard } from "./PostSidebar";
import { importDocxFile, processPastedWordHtml } from "./wordImport";
import "../../site/PostBody.css";
import "./siteAdmin.css";

const EMPTY_FORM: PostForm = {
  title: "",
  slug: "",
  slugTouched: false,
  excerpt: "",
  coverUrl: "",
  tags: [],
  status: "draft",
  featured: false,
  seoTitle: "",
  seoDescription: "",
};

const draftKey = (id: string) => `hv_post_draft_${id}`;

interface Backup {
  at: number;
  form: PostForm;
  html: string;
}

function readBackup(id: string): Backup | null {
  try {
    const raw = localStorage.getItem(draftKey(id));
    return raw ? (JSON.parse(raw) as Backup) : null;
  } catch {
    return null;
  }
}

/** Empty editor output ("<p></p>") counts as no content. */
const normHtml = (html: string) => (htmlToText(html) || /<(img|figure|iframe|div data-youtube)/.test(html) ? html : "");

export default function PostEditorPage() {
  const { user } = useUserStore();
  if (!canEditContent(user)) return <NoContentAccess />;
  return <PostEditor />;
}

function PostEditor() {
  const { id: routeId = "moi" } = useParams();
  const navigate = useNavigate();
  const isNew = routeId === "moi";

  const [form, setForm] = useState<PostForm>(EMPTY_FORM);
  const [html, setHtml] = useState("");
  const [saved, setSaved] = useState(""); // snapshot of the last saved/loaded state
  const [loading, setLoading] = useState(!isNew);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishedAt, setPublishedAt] = useState(0);
  const [preview, setPreview] = useState(false);
  const [picker, setPicker] = useState<"cover" | "content" | null>(null);
  const [knownTags, setKnownTags] = useState<string[]>([]);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [words, setWords] = useState(0);
  const [importingWord, setImportingWord] = useState(false);

  const createdIdRef = useRef<string | null>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const docxInputRef = useRef<HTMLInputElement>(null);

  const snapshot = useCallback((f: PostForm, h: string) => JSON.stringify({ ...f, slugTouched: false, html: normHtml(h) }), []);
  const dirty = !loading && snapshot(form, html) !== saved;

  // ---------------------------------------------------------------- image upload from paste/drop/Word
  const uploadRef = useRef<(files: File[], pos?: number) => void>(() => {});
  const pasteHtmlRef = useRef<(rawHtml: string, rawRtf: string) => void>(() => {});

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        codeBlock: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
      }),
      RichImage.configure({ allowBase64: IS_LOCAL_MODE }),
      Columns,
      Column,
      Youtube.configure({ nocookie: true, modestBranding: true, rel: 0 } as any),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Placeholder.configure({ placeholder: "Bắt đầu viết bài, dán từ Word (Ctrl+V) hoặc bấm “Nhập Word”…" }),
      CharacterCount,
    ],
    content: "",
    editorProps: {
      // Same typography as the published article, so editing is WYSIWYG.
      attributes: { class: "hv-prose" },
      handlePaste: (_view, event) => {
        const dt = event.clipboardData;
        if (!dt) return false;
        const rawHtml = dt.getData("text/html") || "";
        const rawRtf = dt.getData("text/rtf") || "";
        const files = Array.from(dt.files || []).filter((f) => f.type.startsWith("image/"));

        // Rich HTML from Word / Google Docs / Web that contains images or tables:
        // extract & upload embedded images (base64 or Word RTF hex) before inserting.
        if (rawHtml && (/<img\b/i.test(rawHtml) || /<table\b/i.test(rawHtml) || rawRtf.includes("\\pict"))) {
          event.preventDefault();
          pasteHtmlRef.current(rawHtml, rawRtf);
          return true;
        }
        if (files.length) {
          event.preventDefault();
          uploadRef.current(files);
          return true;
        }
        return false;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files || []).filter((f) => f.type.startsWith("image/"));
        if (!files.length) return false;
        event.preventDefault();
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        uploadRef.current(files, pos);
        return true;
      },
    },
    onUpdate: ({ editor: e }) => {
      setHtml(e.getHTML());
      setWords((e.storage as any).characterCount?.words?.() ?? 0);
    },
  });

  const batchUpload = useCallback(async (files: File[]): Promise<MediaItem[]> => {
    let failed = 0;
    const items = await compressAndUpload(files, (l) => l.state === "err" && failed++);
    if (failed) handleToastError(`${failed} ảnh tải lên thất bại.`);
    return items;
  }, []);

  uploadRef.current = async (files: File[], pos?: number) => {
    if (!editor || editor.isDestroyed) return;
    handleToastInfo(files.length > 1 ? `Đang tải ${files.length} ảnh…` : "Đang tải ảnh…");
    const items = await batchUpload(files);
    const nodes = items.map((m) => ({ type: "image", attrs: { src: m.url, alt: m.name, align: "center", width: "100" } }));
    if (!nodes.length) return;
    if (typeof pos === "number") editor.chain().focus().insertContentAt(pos, nodes).run();
    else editor.chain().focus().insertContent(nodes).run();
  };

  pasteHtmlRef.current = async (rawHtml: string, rawRtf: string) => {
    if (!editor || editor.isDestroyed) return;
    handleToastInfo("Đang xử lý nội dung và tải ảnh từ Word…");
    try {
      const res = await processPastedWordHtml(rawHtml, rawRtf, batchUpload);
      if (editor.isDestroyed) return;
      editor.chain().focus().insertContent(res.html).run();
      if (res.uploadedCount > 0) {
        handleToastSuccess(`Đã dán bài kèm ${res.uploadedCount} ảnh từ Word`);
      }
      if (res.skippedLocalCount > 0) {
        handleToastWarn(
          `Có ${res.skippedLocalCount} ảnh nội bộ Word không đọc trực tiếp qua clipboard. Bạn có thể bấm nút “Nhập Word” trên thanh công cụ để nhập trọn bộ file .docx kèm đủ ảnh.`,
        );
      }
    } catch (err: any) {
      handleToastError(err?.message || "Không xử lý được nội dung dán từ Word.");
    }
  };

  const handleImportDocxChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !editor || editor.isDestroyed) return;
    if (!/\.docx$/i.test(file.name)) {
      handleToastWarn("Vui lòng chọn file Word định dạng .docx.");
      return;
    }
    setImportingWord(true);
    handleToastInfo("Đang nhập file Word và tải các hình ảnh…");
    try {
      const res = await importDocxFile(file, batchUpload);
      if (editor.isDestroyed) return;
      if (!res.html.trim()) {
        handleToastWarn("File Word không có nội dung.");
        return;
      }
      if (!stateRef.current.form.title.trim() && res.titleSuggestion) {
        onTitle(res.titleSuggestion.slice(0, 200));
      }
      editor.chain().focus().insertContent(res.html).run();
      handleToastSuccess(
        res.imageCount > 0
          ? `Đã nhập file Word kèm ${res.imageCount} hình ảnh`
          : "Đã nhập nội dung từ file Word",
      );
    } catch (err: any) {
      handleToastError(err?.message || "Nhập file Word thất bại.");
    } finally {
      setImportingWord(false);
    }
  };

  // ---------------------------------------------------------------- load
  useEffect(() => {
    // StrictMode's simulated unmount destroys the first editor and re-runs this
    // effect with it once more; the effect runs again with the new instance.
    if (!editor || editor.isDestroyed) return;
    // Just created this post and replaced the URL: the editor already holds it.
    if (createdIdRef.current && createdIdRef.current === routeId) return;

    let alive = true;
    const applyBackupOffer = (loadedAt: number, loadedSnap: string) => {
      const b = readBackup(routeId);
      if (b && b.at > loadedAt && snapshot(b.form, b.html) !== loadedSnap) setBackup(b);
    };

    if (isNew) {
      editor.commands.setContent("", { emitUpdate: false });
      setForm(EMPTY_FORM);
      setHtml("");
      const snap = snapshot(EMPTY_FORM, "");
      setSaved(snap);
      setLoading(false);
      applyBackupOffer(0, snap);
      setTimeout(() => titleRef.current?.focus(), 50);
      return;
    }

    setLoading(true);
    fetchPostForEdit(routeId)
      .then((res) => {
        if (!alive) return;
        if (!res) {
          setNotFound(true);
          return;
        }
        const { meta } = res;
        const f: PostForm = {
          title: meta.title,
          slug: meta.slug,
          slugTouched: true,
          excerpt: meta.excerpt,
          coverUrl: meta.coverUrl,
          tags: meta.tags,
          status: meta.status,
          featured: meta.featured,
          seoTitle: meta.seoTitle,
          seoDescription: meta.seoDescription,
        };
        editor.commands.setContent(res.html || "", { emitUpdate: false });
        const h = editor.getHTML();
        setForm(f);
        setHtml(h);
        setWords((editor.storage as any).characterCount?.words?.() ?? 0);
        setPublishedAt(meta.publishedAt);
        const snap = snapshot(f, h);
        setSaved(snap);
        applyBackupOffer(meta.updateAt || meta.createAt, snap);
      })
      .catch((err) => handleToastError(err?.message || "Không tải được bài viết."))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [editor, routeId, isNew, snapshot]);

  // tag suggestions from other posts, most used first
  useEffect(() => {
    fetchAllPosts()
      .then((list) => {
        const count = new Map<string, number>();
        list.forEach((p) => p.tags.forEach((t) => count.set(t, (count.get(t) || 0) + 1)));
        setKnownTags(Array.from(count.entries()).sort((a, b) => b[1] - a[1]).map(([t]) => t));
      })
      .catch(() => undefined);
  }, []);

  // ---------------------------------------------------------------- local backup + leave warning
  const stateRef = useRef({ form, html, dirty });
  stateRef.current = { form, html, dirty };

  useEffect(() => {
    const t = setInterval(() => {
      const s = stateRef.current;
      if (!s.dirty) return;
      try {
        localStorage.setItem(draftKey(routeId), JSON.stringify({ at: Date.now(), form: s.form, html: s.html }));
      } catch {
        /* storage full: ignore */
      }
    }, 4000);
    return () => clearInterval(t);
  }, [routeId]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // ---------------------------------------------------------------- save
  const save = async (status: PostStatus) => {
    if (saving || !editor || editor.isDestroyed) return;
    const cur = stateRef.current.form;
    const body = editor.getHTML();
    if (!cur.title.trim()) {
      handleToastWarn("Bài viết cần có tiêu đề.");
      titleRef.current?.focus();
      return;
    }
    if (status === "published" && !normHtml(body)) {
      handleToastWarn("Bài viết chưa có nội dung.");
      return;
    }
    setSaving(true);
    try {
      const res = await savePost({
        id: isNew ? undefined : routeId,
        title: cur.title.trim(),
        slug: cur.slug || slugify(cur.title),
        excerpt: cur.excerpt.trim(),
        coverUrl: cur.coverUrl,
        tags: cur.tags,
        status,
        featured: cur.featured,
        seoTitle: cur.seoTitle.trim(),
        seoDescription: cur.seoDescription.trim(),
        contentHtml: normHtml(body),
      });
      const next: PostForm = { ...cur, slug: res.slug, slugTouched: true, status };
      setForm(next);
      setHtml(body);
      setSaved(snapshot(next, body));
      if (status === "published" && !publishedAt) setPublishedAt(Date.now());
      localStorage.removeItem(draftKey(routeId));
      setBackup(null);
      handleToastSuccess(
        status === "published"
          ? cur.status === "published"
            ? "Đã cập nhật bài viết"
            : "Đã đăng bài lên trang web"
          : cur.status === "published"
          ? "Đã gỡ bài xuống, bài trở về nháp"
          : "Đã lưu nháp",
      );
      if (isNew) {
        createdIdRef.current = res.id;
        navigate(`/app/noi-dung/bai-viet/${res.id}`, { replace: true });
      }
    } catch (err: any) {
      handleToastError(err?.message || "Lưu bài viết thất bại.");
    } finally {
      setSaving(false);
    }
  };

  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef.current(stateRef.current.form.status);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ---------------------------------------------------------------- helpers
  const set = (patch: Partial<PostForm>) => setForm((f) => ({ ...f, ...patch }));

  const onTitle = (v: string) =>
    setForm((f) => ({ ...f, title: v, slug: f.slugTouched ? f.slug : slugify(v) }));

  const onSlugChange = (v: string) => set({ slug: slugify(v.replace(/\s/g, "-")) || "", slugTouched: true });

  // auto-grow the title textarea
  useEffect(() => {
    const el = titleRef.current;
    // Measured only once visible: while loading the textarea is not rendered
    // (or measures 0), which left the title clipped to its padding.
    if (!el || loading || !el.offsetParent) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [form.title, preview, loading]);

  const restoreBackup = () => {
    if (!backup || !editor || editor.isDestroyed) return;
    setForm(backup.form);
    editor.commands.setContent(backup.html || "", { emitUpdate: true });
    setBackup(null);
    handleToastSuccess("Đã khôi phục bản nháp chưa lưu");
  };

  const discardBackup = () => {
    localStorage.removeItem(draftKey(routeId));
    setBackup(null);
  };

  const leave = (e: ReactMouseEvent) => {
    if (dirty && !window.confirm("Bài viết có thay đổi chưa lưu. Rời trang?")) e.preventDefault();
  };

  const previewHtml = useMemo(() => (preview ? html : ""), [preview, html]);

  if (notFound) {
    return (
      <div className="sa-page">
        <SiteAdminTopbar />
        <div className="sa-body">
          <div className="sa-card sa-empty">
            <i className="bi bi-journal-x" />
            Không tìm thấy bài viết này (có thể đã bị xoá).
            <div style={{ marginTop: 12 }}>
              <Link className="sa-btn" to="/app/noi-dung">
                ← Danh sách bài viết
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="sa-page">
      <SiteAdminTopbar>
        <Link className="sa-toplink" to="/app/noi-dung" onClick={leave}>
          <i className="bi bi-journal-richtext" /> <span>Danh sách bài viết</span>
        </Link>
      </SiteAdminTopbar>

      <div className="sa-body">
        {backup && (
          <div className="sa-restore">
            <i className="bi bi-clock-history" />
            <span className="sa-grow">
              Có bản nháp chưa lưu lúc {new Date(backup.at).toLocaleString("vi-VN")} trên máy này.
            </span>
            <button type="button" className="sa-btn sm primary" onClick={restoreBackup}>
              Khôi phục bản nháp chưa lưu
            </button>
            <button type="button" className="sa-btn sm" onClick={discardBackup}>
              Bỏ qua
            </button>
          </div>
        )}

        <div className="sa-editor-layout">
          <div className="sa-editor-main">
            {loading && <div className="sa-loading">Đang tải bài viết…</div>}
            <div style={{ display: loading ? "none" : undefined }}>
              {preview ? (
                <>
                  {editor && (
                    <EditorToolbar
                      editor={editor}
                      onImage={() => setPicker("content")}
                      onImportDocx={() => docxInputRef.current?.click()}
                      importingWord={importingWord}
                      preview
                      onTogglePreview={() => setPreview(false)}
                    />
                  )}
                  <div className="sa-preview">
                    <h1 className="sa-preview-title">{form.title || "(Chưa có tiêu đề)"}</h1>
                    {form.coverUrl && (
                      <img
                        src={cdnImg(form.coverUrl, 1200)}
                        alt=""
                        style={{ width: "100%", borderRadius: 14, marginBottom: 24, aspectRatio: "1200 / 630", objectFit: "cover" }}
                      />
                    )}
                    <PostBody html={previewHtml} />
                  </div>
                </>
              ) : (
                <textarea
                  ref={titleRef}
                  className="sa-title-input"
                  rows={1}
                  placeholder="Tiêu đề bài viết"
                  value={form.title}
                  maxLength={200}
                  onChange={(e) => onTitle(e.target.value.replace(/\n/g, " "))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      editor?.commands.focus("start");
                    }
                  }}
                  aria-label="Tiêu đề bài viết"
                />
              )}
              {/* The editor stays mounted during preview so undo history survives. */}
              <div style={{ display: preview ? "none" : undefined }}>
                {editor && (
                  <EditorToolbar
                    editor={editor}
                    onImage={() => setPicker("content")}
                    onImportDocx={() => docxInputRef.current?.click()}
                    importingWord={importingWord}
                    preview={false}
                    onTogglePreview={() => setPreview(true)}
                  />
                )}
                <EditorContent editor={editor} className="sa-tt-content" />
              </div>
              <input
                ref={docxInputRef}
                type="file"
                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                style={{ display: "none" }}
                onChange={handleImportDocxChange}
              />
              <div className="sa-editor-foot">
                <span>{words} từ · khoảng {Math.max(1, Math.round(words / 220))} phút đọc</span>
                <span>Dán trực tiếp từ Word (Ctrl+V), bấm “Nhập Word” (.docx) hoặc bấm vào ảnh để chỉnh vị trí / chia cột.</span>
              </div>
            </div>
          </div>

          <aside className="sa-side">
            <PublishCard
              status={form.status}
              isNew={isNew}
              dirty={dirty}
              saving={saving}
              publishedAt={publishedAt}
              slug={form.slug}
              onSave={save}
            />
            <CoverCard coverUrl={form.coverUrl} onBrowse={() => setPicker("cover")} onRemove={() => set({ coverUrl: "" })} />
            <DetailsCard form={form} set={set} onSlugChange={onSlugChange} knownTags={knownTags} />
            <SeoCard form={form} set={set} />
          </aside>
        </div>
      </div>

      <MediaPickerModal
        show={picker !== null}
        title={picker === "cover" ? "Chọn ảnh bìa" : "Chèn ảnh vào bài"}
        onClose={() => setPicker(null)}
        onPick={(item) => {
          if (picker === "cover") set({ coverUrl: item.url });
          else editor?.chain().focus().setImage({ src: item.url, alt: item.name }).run();
        }}
      />
    </div>
  );
}
