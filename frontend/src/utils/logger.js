const LogLevel = {
  DEBUG: 0,
  INFO: 1,
  WARN: 2,
  ERROR: 3,
  NONE: 4,
};

const DEFAULT_LEVEL = import.meta.env.VITE_LOG_LEVEL
  ? (LogLevel[import.meta.env.VITE_LOG_LEVEL.toUpperCase()] ?? LogLevel.INFO)
  : import.meta.env.MODE === "development"
    ? LogLevel.DEBUG
    : LogLevel.WARN;

function getCurrentLevel() {
  try {
    const storedOverride = globalThis.localStorage?.getItem("APP_LOG_LEVEL");
    if (storedOverride) {
      return LogLevel[storedOverride.toUpperCase()] ?? DEFAULT_LEVEL;
    }
  } catch {
    /* Use the configured log level when persistence is blocked. */
  }
  return DEFAULT_LEVEL;
}

const getPrefix = (level, module) => {
  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] [${level}]`;
  return module ? `${prefix} [${module}]` : prefix;
};

const SENSITIVE_KEY_RE =
  /token|password|secret|authorization|credential|registration_url|command|otp|totp|recovery_codes|backup_codes|provisioning_uri|qr_svg|csrf|cookie|api[_-]?key|jwt|session_id|passkey|private_key/i;

export function redactLogValue(value, seen = new WeakSet()) {
  if (!value || typeof value !== "object") return value;
  if (value instanceof Error) {
    const out = { name: value.name, message: value.message };
    if ("status" in value && value.status !== undefined)
      out.status = value.status;
    if ("code" in value && value.code !== undefined) out.code = value.code;
    return out;
  }
  if (value instanceof Date) return value.toISOString();
  if (value instanceof URL) return value.toString();
  if (value instanceof RegExp) return value.toString();
  if (seen.has(value)) return "[Circular]";
  seen.add(value);
  if (Array.isArray(value))
    return value.map((item) => redactLogValue(item, seen));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SENSITIVE_KEY_RE.test(key) ? "[REDACTED]" : redactLogValue(item, seen),
    ]),
  );
}

const createLogger = (moduleName) => {
  return {
    debug: (...args) => {
      if (getCurrentLevel() <= LogLevel.DEBUG) {
        console.debug(
          getPrefix("DEBUG", moduleName),
          ...args.map((value) => redactLogValue(value)),
        );
      }
    },
    info: (...args) => {
      if (getCurrentLevel() <= LogLevel.INFO) {
        console.info(
          getPrefix("INFO", moduleName),
          ...args.map((value) => redactLogValue(value)),
        );
      }
    },
    warn: (...args) => {
      if (getCurrentLevel() <= LogLevel.WARN) {
        console.warn(
          getPrefix("WARN", moduleName),
          ...args.map((value) => redactLogValue(value)),
        );
      }
    },
    error: (...args) => {
      if (getCurrentLevel() <= LogLevel.ERROR) {
        console.error(
          getPrefix("ERROR", moduleName),
          ...args.map((value) => redactLogValue(value)),
        );
      }
    },
  };
};

export const logger = createLogger();
export default createLogger;
