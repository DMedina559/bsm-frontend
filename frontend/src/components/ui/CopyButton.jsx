import React, { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

async function copyTextToClipboard(text) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  return false;
}

export default function CopyButton({
  value,
  label = "Copy",
  copiedLabel = "Copied",
  failedLabel = "Copy unavailable",
  ariaLabel,
  iconOnly = false,
  className = "",
  disabled = false,
  onCopySuccess,
  onCopyError,
  size = 15,
}) {
  const [status, setStatus] = useState("idle");
  const timerRef = useRef(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const handleCopy = async () => {
    if (disabled || value === undefined || value === null) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    try {
      const ok = await copyTextToClipboard(String(value));
      if (!ok) {
        setStatus("failed");
        onCopyError?.(new Error("Clipboard API unavailable"));
      } else {
        setStatus("copied");
        onCopySuccess?.();
      }
    } catch (error) {
      setStatus("failed");
      onCopyError?.(error);
    }
    timerRef.current = setTimeout(() => setStatus("idle"), 2000);
  };

  const currentLabel =
    status === "copied"
      ? copiedLabel
      : status === "failed"
        ? failedLabel
        : label;

  return (
    <>
      <button
        type="button"
        className={`action-button secondary ui-copy-button${iconOnly ? " icon-button" : ""}${className ? ` ${className}` : ""}`}
        onClick={handleCopy}
        disabled={disabled}
        aria-label={ariaLabel || currentLabel}
        title={ariaLabel || currentLabel}
      >
        {status === "copied" ? (
          <Check size={size} aria-hidden="true" />
        ) : (
          <Copy size={size} aria-hidden="true" />
        )}
        {!iconOnly && <span>{currentLabel}</span>}
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {status === "copied"
          ? copiedLabel
          : status === "failed"
            ? failedLabel
            : ""}
      </span>
    </>
  );
}
