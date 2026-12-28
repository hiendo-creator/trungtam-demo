import { mergeAttributes, Node } from "@tiptap/core";
import Image from "@tiptap/extension-image";

export type ImageAlign = "center" | "left" | "right" | "full";
export type ImageWidth = "35" | "50" | "75" | "100";
export type ColumnLayout = "equal" | "media-left" | "media-right";

/**
 * Extended Image node supporting Word-like placement (left/right text wrap,
 * center, full) and percentage width presets (35/50/75/100%).
 */
export const RichImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: {
        default: "center" as ImageAlign,
        parseHTML: (el) => {
          const attr = el.getAttribute("data-align");
          if (attr === "left" || attr === "right" || attr === "center" || attr === "full") return attr;
          const style = (el.getAttribute("style") || "").toLowerCase();
          if (/float\s*:\s*left/.test(style)) return "left";
          if (/float\s*:\s*right/.test(style)) return "right";
          return "center";
        },
        renderHTML: (attrs) => (attrs.align ? { "data-align": attrs.align } : {}),
      },
      width: {
        default: "100" as ImageWidth,
        parseHTML: (el) => {
          const attr = el.getAttribute("data-width");
          if (attr === "35" || attr === "50" || attr === "75" || attr === "100") return attr;
          return "100";
        },
        renderHTML: (attrs) => (attrs.width ? { "data-width": attrs.width } : {}),
      },
    };
  },
});

/** Single column cell inside a Columns container. */
export const Column = Node.create({
  name: "column",
  content: "block+",
  isolating: true,
  defining: true,

  parseHTML() {
    return [{ tag: "div.hv-col" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { class: "hv-col" }), 0];
  },
});

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    columns: {
      insertColumns: (opts?: { cols?: 2 | 3; layout?: ColumnLayout }) => ReturnType;
      unwrapColumns: () => ReturnType;
    };
  }
}

/** Multi-column block (2 or 3 columns, equal or image-beside-text proportions). */
export const Columns = Node.create({
  name: "columns",
  group: "block",
  content: "column{2,3}",
  isolating: true,
  defining: true,

  addAttributes() {
    return {
      cols: {
        default: 2,
        parseHTML: (el) => (el.getAttribute("data-cols") === "3" ? 3 : 2),
        renderHTML: (attrs) => ({ "data-cols": String(attrs.cols === 3 ? 3 : 2) }),
      },
      layout: {
        default: "equal" as ColumnLayout,
        parseHTML: (el) => {
          const v = el.getAttribute("data-layout");
          if (v === "media-left" || v === "media-right") return v;
          return "equal";
        },
        renderHTML: (attrs) => ({ "data-layout": attrs.layout || "equal" }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div.hv-cols" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { class: "hv-cols" }), 0];
  },

  addCommands() {
    return {
      insertColumns:
        (opts = {}) =>
        ({ commands }) => {
          const cols: 2 | 3 = opts.cols === 3 ? 3 : 2;
          const layout: ColumnLayout = cols === 3 ? "equal" : opts.layout || "equal";
          const colContent = Array.from({ length: cols }, () => ({
            type: "column",
            content: [{ type: "paragraph" }],
          }));
          return commands.insertContent([
            { type: "columns", attrs: { cols, layout }, content: colContent },
            { type: "paragraph" },
          ]);
        },
      unwrapColumns:
        () =>
        ({ state, dispatch }) => {
          const { $from } = state.selection;
          let depth = -1;
          for (let d = $from.depth; d > 0; d--) {
            if ($from.node(d).type.name === "columns") {
              depth = d;
              break;
            }
          }
          if (depth < 0) return false;
          const colsNode = $from.node(depth);
          const pos = $from.before(depth);
          const end = $from.after(depth);
          const blocks: any[] = [];
          colsNode.forEach((col) => {
            col.forEach((child) => blocks.push(child));
          });
          if (!blocks.length) return false;
          if (dispatch) {
            const tr = state.tr.replaceWith(pos, end, blocks);
            dispatch(tr.scrollIntoView());
          }
          return true;
        },
    };
  },
});
