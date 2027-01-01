const MAX_UINT64 = 18446744073709551615n;

export const XUID_ERROR_MESSAGE =
  "XUID must be an unsigned 64-bit integer (0 to 18446744073709551615).";

/**
 * Return true if value is a valid unsigned 64-bit integer string.
 * @param {string} value
 */
export function isValidXuid(value) {
  const trimmed = (value || "").trim();
  if (!/^\d{1,20}$/.test(trimmed)) return false;
  try {
    const parsed = BigInt(trimmed);
    return parsed >= 0n && parsed <= MAX_UINT64;
  } catch {
    return false;
  }
}
