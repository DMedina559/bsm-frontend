import React, { useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useFocusTrap } from "../utils/useFocusTrap";
export default function Modal({
  isOpen = true,
  onClose,
  title,
  children,
  className = "",
  closeDisabled = false,
}) {
  const ref = useRef(null);
  const id = useId();
  useFocusTrap(ref, isOpen, () => {
    if (!closeDisabled) onClose?.();
  });
  if (!isOpen) return null;
  const hasTitle =
    title !== undefined && title !== null && String(title).trim() !== "";
  return createPortal(
    <div
      className="dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !closeDisabled) onClose?.();
      }}
    >
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={hasTitle ? id : undefined}
        aria-label={hasTitle ? undefined : "Dialog"}
        tabIndex={-1}
        className={`dialog-panel ${className}`}
      >
        {(hasTitle || onClose) && (
          <header className="dialog-header">
            {hasTitle ? <h2 id={id}>{title}</h2> : <span aria-hidden="true" />}
            {onClose && (
              <button
                type="button"
                className="icon-button"
                disabled={closeDisabled}
                onClick={onClose}
                aria-label="Close dialog"
              >
                <X size={18} aria-hidden="true" />
              </button>
            )}
          </header>
        )}
        <div className="dialog-body">{children}</div>
      </section>
    </div>,
    document.body,
  );
}
