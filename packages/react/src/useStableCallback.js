import { useCallback, useLayoutEffect, useRef } from "react";

/**
 * Stable event identity with the latest committed render's behavior.
 * @template {(...args: any[]) => any} T
 * @param {T} callback
 * @returns {T}
 */
export function useStableCallback(callback) {
  const ref = useRef(callback);
  useLayoutEffect(() => {
    ref.current = callback;
  });
  const stable = useCallback((...args) => ref.current(...args), []);
  return /** @type {T} */ (/** @type {unknown} */ (stable));
}
