export const BAN_DURATION_PRESETS = [
  { label: "Permanent", value: "" },
  { label: "1 hour", value: "3600" },
  { label: "6 hours", value: "21600" },
  { label: "24 hours", value: "86400" },
  { label: "7 days", value: "604800" },
  { label: "30 days", value: "2592000" },
  { label: "Custom date & time…", value: "custom" },
];

export function toLocalDateTimeInput(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function defaultCustomBanDateTime() {
  return toLocalDateTimeInput(new Date(Date.now() + 24 * 60 * 60 * 1000));
}

export function isoToLocalDateTimeInput(iso) {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  return toLocalDateTimeInput(parsed);
}

export function localDateTimeInputToIso(value) {
  if (!value || typeof value !== "string") return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

/**
 * Resolve ban expiry payload fields from a preset or custom datetime-local value.
 *
 * @param {string} durationMode
 * @param {string} customDateTime
 * @returns {{ fields: { expires_at?: string, duration_seconds?: number }, error: string | null }}
 */
export function resolveBanExpiry(durationMode, customDateTime) {
  if (!durationMode) {
    return { fields: {}, error: null };
  }
  if (durationMode === "custom") {
    const iso = localDateTimeInputToIso(customDateTime);
    if (!iso) {
      return { fields: {}, error: "Select a valid expiration date and time." };
    }
    if (new Date(iso).getTime() <= Date.now()) {
      return {
        fields: {},
        error: "Expiration date and time must be in the future.",
      };
    }
    return { fields: { expires_at: iso }, error: null };
  }
  const seconds = Number(durationMode);
  if (Number.isFinite(seconds) && seconds >= 60) {
    return { fields: { duration_seconds: Math.round(seconds) }, error: null };
  }
  return { fields: {}, error: null };
}
