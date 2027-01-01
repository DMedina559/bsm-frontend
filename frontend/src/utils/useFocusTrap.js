import { useEffect, useRef } from "react";
const FOCUSABLE =
  'button:not([disabled]),a[href],input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]';
const activeTraps = [];
let scrollLockCount = 0;
let savedOverflow = "";

export function useFocusTrap(ref, open, onClose) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (!open || !ref.current) return;
    const previous = document.activeElement;
    const element = ref.current;
    const trap = { element };
    activeTraps.push(trap);
    if (scrollLockCount === 0) {
      savedOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    scrollLockCount += 1;
    const focusables = () =>
      [...element.querySelectorAll(FOCUSABLE)].filter((node) => {
        if (node.getAttribute("aria-hidden") === "true" || node.hidden)
          return false;
        const style = getComputedStyle(node);
        return style.display !== "none" && style.visibility !== "hidden";
      });
    (
      element.querySelector("[data-autofocus]") ||
      focusables()[0] ||
      element
    ).focus();
    const keydown = (event) => {
      if (activeTraps.at(-1) !== trap) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current?.();
      }
      if (event.key === "Tab") {
        const nodes = focusables();
        const first = nodes[0];
        const last = nodes.at(-1);
        if (!first) {
          event.preventDefault();
          element.focus();
          return;
        }
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            !element.contains(document.activeElement))
        ) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          (document.activeElement === last ||
            !element.contains(document.activeElement))
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      const index = activeTraps.lastIndexOf(trap);
      if (index >= 0) activeTraps.splice(index, 1);
      scrollLockCount = Math.max(0, scrollLockCount - 1);
      if (scrollLockCount === 0) document.body.style.overflow = savedOverflow;
      if (previous?.isConnected) previous.focus();
    };
  }, [open, ref]); // The latest onClose lives in a ref; typing must not reset focus.
}
