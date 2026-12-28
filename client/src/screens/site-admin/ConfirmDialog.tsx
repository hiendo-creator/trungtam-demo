import { ReactNode, useEffect } from "react";

interface Props {
  show: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export default function ConfirmDialog({
  show,
  title,
  children,
  confirmLabel = "Đồng ý",
  danger = false,
  busy = false,
  onConfirm,
  onClose,
}: Props) {
  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [show, busy, onClose]);

  if (!show) return null;
  return (
    <div className="sa-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="sa-modal" role="alertdialog" aria-modal="true" aria-label={title}>
        <h3>{title}</h3>
        {children && <div className="sa-hint" style={{ fontSize: "0.92rem" }}>{children}</div>}
        <div className="sa-modal-actions">
          <button type="button" className="sa-btn" onClick={onClose} disabled={busy}>
            Huỷ
          </button>
          <button
            type="button"
            className={`sa-btn ${danger ? "danger solid" : "primary"}`}
            onClick={onConfirm}
            disabled={busy}
            autoFocus
          >
            {busy ? "Đang xử lý…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
