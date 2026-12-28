import { ReactElement } from "react";
import { cdnImg } from "../../site/siteUtils";

// Small form building blocks for the homepage editor.

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  max,
  help,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  max?: number;
  help?: string;
  type?: string;
}) {
  return (
    <div className="sa-field">
      <label>
        <span>{label}</span>
        {max && <span className={`sa-count ${value.length > max ? "over" : ""}`}>{value.length}/{max}</span>}
      </label>
      <input
        className="sa-input"
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={max}
        onChange={(e) => onChange(e.target.value)}
      />
      {help && <span className="sa-hint">{help}</span>}
    </div>
  );
}

export function AreaField({
  label,
  value,
  onChange,
  placeholder,
  max,
  rows = 3,
  help,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  max?: number;
  rows?: number;
  help?: string;
}) {
  return (
    <div className="sa-field">
      <label>
        <span>{label}</span>
        {max && <span className={`sa-count ${value.length > max ? "over" : ""}`}>{value.length}/{max}</span>}
      </label>
      <textarea
        className="sa-textarea"
        rows={rows}
        value={value}
        placeholder={placeholder}
        maxLength={max}
        onChange={(e) => onChange(e.target.value)}
      />
      {help && <span className="sa-hint">{help}</span>}
    </div>
  );
}

export function ImageField({
  label,
  value,
  onChange,
  onBrowse,
  portrait = false,
  help,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  onBrowse: () => void;
  portrait?: boolean;
  help?: string;
}) {
  return (
    <div className="sa-field">
      <label>
        <span>{label}</span>
      </label>
      <div className="sa-img-field">
        {value ? (
          <img className={`thumb ${portrait ? "portrait" : ""}`} src={cdnImg(value, 200)} alt="" />
        ) : (
          <div className={`thumb ${portrait ? "portrait" : ""}`} />
        )}
        <div className="sa-row">
          <button type="button" className="sa-btn sm" onClick={onBrowse}>
            <i className="bi bi-image" /> {value ? "Đổi ảnh" : "Chọn ảnh"}
          </button>
          {value && (
            <button type="button" className="sa-btn sm danger" onClick={() => onChange("")}>
              Bỏ ảnh
            </button>
          )}
        </div>
      </div>
      {help && <span className="sa-hint">{help}</span>}
    </div>
  );
}

/** Add / remove / reorder a list of blocks. */
export function ListEditor<T>({
  items,
  onChange,
  blank,
  itemLabel,
  addLabel,
  max = 30,
  render,
}: {
  items: T[];
  onChange: (next: T[]) => void;
  blank: () => T;
  itemLabel: (item: T, index: number) => string;
  addLabel: string;
  max?: number;
  render: (item: T, update: (patch: Partial<T>) => void, index: number) => ReactElement;
}) {
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = items.slice();
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div>
      {items.map((item, i) => (
        <div className="sa-list-item" key={i}>
          <div className="sa-list-head">
            <strong>
              {i + 1}. {itemLabel(item, i) || "(Chưa nhập)"}
            </strong>
            <button
              type="button"
              className="sa-btn sm ghost"
              disabled={i === 0}
              onClick={() => move(i, -1)}
              aria-label="Lên"
            >
              <i className="bi bi-arrow-up" />
            </button>
            <button
              type="button"
              className="sa-btn sm ghost"
              disabled={i === items.length - 1}
              onClick={() => move(i, 1)}
              aria-label="Xuống"
            >
              <i className="bi bi-arrow-down" />
            </button>
            <button
              type="button"
              className="sa-btn sm danger"
              onClick={() => onChange(items.filter((_, k) => k !== i))}
              aria-label="Xoá mục"
            >
              <i className="bi bi-trash" />
            </button>
          </div>
          {render(item, (patch) => onChange(items.map((it, k) => (k === i ? { ...it, ...patch } : it))), i)}
        </div>
      ))}
      <button
        type="button"
        className="sa-btn sm"
        style={{ marginTop: items.length ? 10 : 0 }}
        disabled={items.length >= max}
        onClick={() => onChange([...items, blank()])}
      >
        <i className="bi bi-plus-lg" /> {addLabel}
      </button>
    </div>
  );
}

/** Plain list of strings edited one per line. */
export function LinesField({
  label,
  value,
  onChange,
  rows = 4,
  help,
}: {
  label: string;
  value: string[];
  onChange: (v: string[]) => void;
  rows?: number;
  help?: string;
}) {
  return (
    <div className="sa-field">
      <label>
        <span>{label}</span>
        <span className="sa-count">{value.filter((x) => x.trim()).length} dòng</span>
      </label>
      <textarea
        className="sa-textarea"
        rows={rows}
        value={value.join("\n")}
        onChange={(e) => onChange(e.target.value.split("\n"))}
      />
      <span className="sa-hint">{help || "Mỗi dòng là một ý."}</span>
    </div>
  );
}
