import React, { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

function copyWithExecCommand(text) {
  if (
    typeof document === "undefined" ||
    typeof document.execCommand !== "function"
  ) {
    return false;
  }
  const previousFocus = document.activeElement;
  const host =
    previousFocus instanceof HTMLElement
      ? previousFocus.closest('[role="dialog"]') || document.body
      : document.body;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "0";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  host.appendChild(textarea);
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.remove();
    if (previousFocus instanceof HTMLElement) {
      previousFocus.focus({ preventScroll: true });
    }
  }
}

async function copyTextToClipboard(text) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand when Clipboard API is blocked or unsupported.
    }
  }
  return copyWithExecCommand(text);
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
