import { Editor, useEditorState } from "@tiptap/react";
import { handleToastWarn } from "../../constants/handleToast";
import { youtubeId } from "../../site/siteUtils";
import { ImageAlign, ImageWidth } from "./editorExtensions";

interface Props {
  editor: Editor;
  onImage: () => void;
  onImportDocx: () => void;
  importingWord?: boolean;
  preview: boolean;
  onTogglePreview: () => void;
}

function Btn({
  icon,
  label,
  active = false,
  disabled = false,
  onClick,
}: {
  icon: string;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`sa-tt-btn ${active ? "active" : ""}`}
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // keep the editor selection when clicking a toolbar button
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      <i className={`bi ${icon}`} />
    </button>
  );
}

const IMG_ALIGNS: { value: ImageAlign; label: string; icon: string }[] = [
  { value: "left", label: "Ảnh bên trái (chữ bên phải)", icon: "bi-align-start" },
  { value: "center", label: "Căn giữa", icon: "bi-align-center" },
  { value: "right", label: "Ảnh bên phải (chữ bên trái)", icon: "bi-align-end" },
  { value: "full", label: "Toàn chiều ngang", icon: "bi-arrows-expand-vertical" },
];

const IMG_WIDTHS: ImageWidth[] = ["35", "50", "75", "100"];

export default function EditorToolbar({
  editor,
  onImage,
  onImportDocx,
  importingWord = false,
  preview,
  onTogglePreview,
}: Props) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      block: e.isActive("heading", { level: 2 }) ? "h2" : e.isActive("heading", { level: 3 }) ? "h3" : "p",
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      link: e.isActive("link"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      alignCenter: e.isActive({ textAlign: "center" }),
      alignRight: e.isActive({ textAlign: "right" }),
      alignJustify: e.isActive({ textAlign: "justify" }),
      inColumns: e.isActive("columns"),
      isImage: e.isActive("image"),
      imgAlign: (e.getAttributes("image").align as ImageAlign) || "center",
      imgWidth: (e.getAttributes("image").width as ImageWidth) || "100",
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const setBlock = (v: string) => {
    const c = editor.chain().focus();
    if (v === "h2") c.setHeading({ level: 2 }).run();
    else if (v === "h3") c.setHeading({ level: 3 }).run();
    else c.setParagraph().run();
  };

  const editLink = () => {
    const prev = (editor.getAttributes("link").href as string) || "";
    const input = window.prompt("Dán đường dẫn (để trống để bỏ liên kết):", prev);
    if (input === null) return;
    const url = input.trim();
    if (!url) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    const href = /^(https?:\/\/|mailto:|tel:|\/)/i.test(url) ? url : `https://${url}`;
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
  };

  const addYoutube = () => {
    const input = window.prompt("Dán link video YouTube:");
    if (input === null) return;
    const id = youtubeId(input.trim());
    if (!id) {
      handleToastWarn("Link này không phải video YouTube hợp lệ.");
      return;
    }
    editor.chain().focus().setYoutubeVideo({ src: `https://www.youtube.com/watch?v=${id}` }).run();
  };

  const setImgAlign = (align: ImageAlign) => {
    const patch: Record<string, string> = { align };
    if ((align === "left" || align === "right") && s.imgWidth === "100") {
      patch.width = "50";
    } else if (align === "full") {
      patch.width = "100";
    }
    editor.chain().focus().updateAttributes("image", patch).run();
  };

  const setImgWidth = (width: ImageWidth) => {
    editor.chain().focus().updateAttributes("image", { width }).run();
  };

  if (preview) {
    return (
      <div className="sa-tt-toolbar">
        <span className="sa-hint">Đang xem trước bài viết như trên trang web</span>
        <div className="sa-tt-right">
          <button type="button" className="sa-btn sm primary" onClick={onTogglePreview}>
            <i className="bi bi-pencil" /> Quay lại soạn
          </button>
        </div>
      </div>
    );
  }

  const alignLeft = !s.alignCenter && !s.alignRight && !s.alignJustify;

  return (
    <div className="sa-tt-toolbar-wrap">
      <div className="sa-tt-toolbar" role="toolbar" aria-label="Định dạng văn bản">
        <select
          className="sa-tt-select"
          value={s.block}
          onChange={(e) => setBlock(e.target.value)}
          aria-label="Kiểu đoạn"
        >
          <option value="p">Đoạn văn</option>
          <option value="h2">Tiêu đề lớn (H2)</option>
          <option value="h3">Tiêu đề nhỏ (H3)</option>
        </select>
        <Btn icon="bi-type-bold" label="In đậm (Ctrl+B)" active={s.bold} onClick={() => editor.chain().focus().toggleBold().run()} />
        <Btn icon="bi-type-italic" label="In nghiêng (Ctrl+I)" active={s.italic} onClick={() => editor.chain().focus().toggleItalic().run()} />
        <Btn icon="bi-type-underline" label="Gạch chân (Ctrl+U)" active={s.underline} onClick={() => editor.chain().focus().toggleUnderline().run()} />
        <Btn icon="bi-link-45deg" label="Chèn liên kết" active={s.link} onClick={editLink} />
        <span className="sa-tt-sep" />
        <Btn icon="bi-list-ul" label="Danh sách chấm" active={s.bullet} onClick={() => editor.chain().focus().toggleBulletList().run()} />
        <Btn icon="bi-list-ol" label="Danh sách số" active={s.ordered} onClick={() => editor.chain().focus().toggleOrderedList().run()} />
        <Btn icon="bi-quote" label="Trích dẫn" active={s.quote} onClick={() => editor.chain().focus().toggleBlockquote().run()} />
        <Btn icon="bi-text-left" label="Căn trái" active={alignLeft} onClick={() => editor.chain().focus().setTextAlign("left").run()} />
        <Btn icon="bi-text-center" label="Căn giữa" active={s.alignCenter} onClick={() => editor.chain().focus().setTextAlign("center").run()} />
        <Btn icon="bi-text-right" label="Căn phải" active={s.alignRight} onClick={() => editor.chain().focus().setTextAlign("right").run()} />
        <Btn icon="bi-justify" label="Căn đều 2 bên (Word)" active={s.alignJustify} onClick={() => editor.chain().focus().setTextAlign("justify").run()} />
        <Btn icon="bi-hr" label="Đường kẻ ngang" onClick={() => editor.chain().focus().setHorizontalRule().run()} />
        <span className="sa-tt-sep" />
        <Btn
          icon="bi-layout-split"
          label="Chia 2 cột đều (50 / 50)"
          onClick={() => editor.chain().focus().insertColumns({ cols: 2, layout: "equal" }).run()}
        />
        <Btn
          icon="bi-layout-sidebar"
          label="Chia 2 cột: Ảnh trái · Chữ phải (40 / 60)"
          onClick={() => editor.chain().focus().insertColumns({ cols: 2, layout: "media-left" }).run()}
        />
        <Btn
          icon="bi-layout-sidebar-reverse"
          label="Chia 2 cột: Chữ trái · Ảnh phải (60 / 40)"
          onClick={() => editor.chain().focus().insertColumns({ cols: 2, layout: "media-right" }).run()}
        />
        <Btn
          icon="bi-layout-three-columns"
          label="Chia 3 cột"
          onClick={() => editor.chain().focus().insertColumns({ cols: 3, layout: "equal" }).run()}
        />
        {s.inColumns && (
          <Btn
            icon="bi-distribute-vertical"
            label="Gỡ chia cột (trở về 1 cột)"
            active
            onClick={() => editor.chain().focus().unwrapColumns().run()}
          />
        )}
        <span className="sa-tt-sep" />
        <Btn icon="bi-image" label="Chèn ảnh từ thư viện" onClick={onImage} />
        <Btn icon="bi-youtube" label="Chèn video YouTube" onClick={addYoutube} />
        <button
          type="button"
          className="sa-tt-word-btn"
          title="Nhập toàn bộ nội dung và hình ảnh từ file Word (.docx)"
          disabled={importingWord}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onImportDocx}
        >
          <i className="bi bi-file-earmark-word" />
          <span>{importingWord ? "Đang nhập…" : "Nhập Word"}</span>
        </button>
        <span className="sa-tt-sep" />
        <Btn icon="bi-arrow-counterclockwise" label="Hoàn tác (Ctrl+Z)" disabled={!s.canUndo} onClick={() => editor.chain().focus().undo().run()} />
        <Btn icon="bi-arrow-clockwise" label="Làm lại (Ctrl+Y)" disabled={!s.canRedo} onClick={() => editor.chain().focus().redo().run()} />
        <div className="sa-tt-right">
          <button type="button" className="sa-btn sm" onClick={onTogglePreview}>
            <i className="bi bi-eye" /> Xem trước
          </button>
        </div>
      </div>

      {s.isImage && (
        <div className="sa-tt-imgbar" role="toolbar" aria-label="Bố cục hình ảnh">
          <span className="sa-tt-imgbar-lbl">
            <i className="bi bi-image" /> Ảnh đang chọn:
          </span>
          <div className="sa-tt-imgbar-group">
            {IMG_ALIGNS.map((a) => (
              <button
                key={a.value}
                type="button"
                className={s.imgAlign === a.value ? "active" : ""}
                title={a.label}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setImgAlign(a.value)}
              >
                <i className={`bi ${a.icon}`} />{" "}
                <span>
                  {a.value === "left" ? "Bên trái" : a.value === "right" ? "Bên phải" : a.value === "center" ? "Giữa" : "Đầy khung"}
                </span>
              </button>
            ))}
          </div>
          <span className="sa-tt-sep" />
          <div className="sa-tt-imgbar-group">
            {IMG_WIDTHS.map((w) => (
              <button
                key={w}
                type="button"
                className={s.imgWidth === w ? "active" : ""}
                title={`Độ rộng ảnh ${w}%`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setImgWidth(w)}
              >
                {w}%
              </button>
            ))}
          </div>
          <button
            type="button"
            className="sa-tt-imgbar-del"
            title="Xoá ảnh này"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().deleteSelection().run()}
          >
            <i className="bi bi-trash3" /> Xoá
          </button>
        </div>
      )}
    </div>
  );
}
