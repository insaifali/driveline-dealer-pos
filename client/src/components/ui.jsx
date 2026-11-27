import { useEffect, useRef } from "react";
import { create } from "zustand";
import Icon from "./Icon";
import { SALE_STATUS_LABELS, VEHICLE_STATUS_LABELS } from "../lib/constants";

/* ---------- Toasts ------------------------------------------------------ */

export const useToasts = create((set) => ({
  items: [],
  push(message, tone = "success") {
    const id = Math.random().toString(36).slice(2);
    set((s) => ({ items: [...s.items, { id, message, tone }] }));
    setTimeout(() => set((s) => ({ items: s.items.filter((t) => t.id !== id) })), 4200);
  },
}));

export const toast = {
  success: (m) => useToasts.getState().push(m, "success"),
  error: (m) => useToasts.getState().push(m, "error"),
};

export function Toasts() {
  const items = useToasts((s) => s.items);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone}`}>
          <Icon name={t.tone === "error" ? "alert" : "check"} />
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------- Modal ------------------------------------------------------- */

export function Modal({ title, subtitle, onClose, children, footer, size = "", busy = false, className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape" || busy) return;
      // Only the top-most dialog closes on Escape.
      const all = document.querySelectorAll(".overlay");
      if (all[all.length - 1] === ref.current) onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  return (
    <div ref={ref} className={`overlay ${className}`} onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose?.()}>
      <div className={`modal ${size ? `modal-${size}` : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        {title ? (
          <div className="modal-head no-print">
            <div>
              <h2>{title}</h2>
              {subtitle ? <p>{subtitle}</p> : null}
            </div>
            <button className="icon-btn" onClick={onClose} disabled={busy} aria-label="Close">
              <Icon name="x" />
            </button>
          </div>
        ) : null}
        {children}
        {footer ? <div className="modal-foot no-print">{footer}</div> : null}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel, tone = "danger", busy, error, onConfirm, onClose, children }) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      size="sm"
      busy={busy}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Go back
          </button>
          <button className={`btn ${tone === "danger" ? "btn-danger" : "btn-dark"}`} onClick={onConfirm} disabled={busy}>
            {busy ? "Working…" : confirmLabel}
          </button>
        </>
      }
    >
      <div className="modal-body stack">
        {message ? <p>{message}</p> : null}
        {children}
        {error ? <ErrorBox>{error}</ErrorBox> : null}
      </div>
    </Modal>
  );
}

/* ---------- Small pieces ----------------------------------------------- */

export function ErrorBox({ children }) {
  return (
    <div className="error-box" role="alert">
      <Icon name="alert" size={16} />
      <span>{children}</span>
    </div>
  );
}

export function NoteBox({ children }) {
  return (
    <div className="note-box">
      <Icon name="info" size={16} />
      <span>{children}</span>
    </div>
  );
}

export function Spinner() {
  return <div className="spinner" aria-label="Loading" />;
}

export function Empty({ icon = "car", title, children, action }) {
  return (
    <div className="empty">
      <Icon name={icon} size={34} />
      <strong>{title}</strong>
      {children ? <p>{children}</p> : null}
      {action}
    </div>
  );
}

export function Plate({ children, white = false, large = false }) {
  return <span className={`plate ${white ? "plate-white" : ""} ${large ? "plate-lg" : ""}`}>{children}</span>;
}

const VEHICLE_TONE = { AVAILABLE: "go", RESERVED: "hold", SOLD: "grey" };
const SALE_TONE = { COMPLETED: "go", PENDING: "wait", CANCELLED: "stop" };

export function VehicleStatus({ status }) {
  return <span className={`badge badge-${VEHICLE_TONE[status] || "grey"}`}>{VEHICLE_STATUS_LABELS[status] || status}</span>;
}

export function SaleStatus({ status }) {
  return <span className={`badge badge-${SALE_TONE[status] || "grey"}`}>{SALE_STATUS_LABELS[status] || status}</span>;
}

/** Text input for LKR amounts. Keeps the raw string so typing feels natural. */
export function MoneyInput({ value, onChange, placeholder = "0", ...rest }) {
  return (
    <input
      className="input money"
      inputMode="decimal"
      type="number"
      min="0"
      step="1000"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onFocus={(e) => e.target.select()}
      {...rest}
    />
  );
}

export function initials(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}
