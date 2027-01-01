import { useMemo } from "react";
import {
  formatTimestamp,
  timestampDetails,
} from "@bedrock-server-manager/domain/time";

/**
 * Build memoized timestamp formatting helpers for a resolved timezone.
 * @param {string | undefined} timezone
 */
export function useTimeFormatter(timezone) {
  return useMemo(
    () => ({
      timezone,
      format: (value, options = {}) =>
        formatTimestamp(value, { timezone, ...options }),
      date: (value) => formatTimestamp(value, { timezone, kind: "date" }),
      time: (value) => formatTimestamp(value, { timezone, kind: "time" }),
      details: timestampDetails,
    }),
    [timezone],
  );
}
