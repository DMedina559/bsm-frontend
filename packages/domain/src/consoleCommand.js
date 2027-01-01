const CONTROL_CHAR_PATTERN = /[\r\n\0]/;
const HOST_PATTERN = /^[A-Za-z0-9._:\-[\]]+$/;

export function hasControlCharacters(value) {
  return CONTROL_CHAR_PATTERN.test(String(value ?? ""));
}

export function sanitizeConsoleText(value) {
  return String(value ?? "")
    .replace(/[\r\n\0]+/g, " ")
    .trim();
}

export function quoteConsoleArg(value) {
  const cleaned = sanitizeConsoleText(value);
  return `"${cleaned.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

export function buildKickCommand(playerName, reason = "") {
  const player = sanitizeConsoleText(playerName);
  if (!player) return null;
  const cleanedReason = sanitizeConsoleText(reason);
  return cleanedReason
    ? `kick ${quoteConsoleArg(player)} ${cleanedReason}`
    : `kick ${quoteConsoleArg(player)}`;
}

export function buildTransferCommand(playerName, host, port) {
  const player = sanitizeConsoleText(playerName);
  const trimmedHost = String(host ?? "").trim();
  const parsedPort = Number(port);
  if (
    !player ||
    !trimmedHost ||
    hasControlCharacters(trimmedHost) ||
    !HOST_PATTERN.test(trimmedHost) ||
    !Number.isInteger(parsedPort) ||
    parsedPort < 1 ||
    parsedPort > 65535
  ) {
    return null;
  }
  return `transfer ${quoteConsoleArg(player)} ${trimmedHost} ${parsedPort}`;
}
