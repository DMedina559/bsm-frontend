import {
  createJsonEnvelope,
  downloadJsonEnvelope,
  parseJsonEnvelope,
} from "./jsonEnvelope";
import { isValidXuid, XUID_ERROR_MESSAGE } from "./xuid";

export const PLAYER_JSON_KINDS = {
  GLOBAL_PLAYERS: "global-players",
  ALLOWLIST: "allowlist",
  PERMISSIONS: "permissions",
  BANS: "bans",
};

const VALID_PERMISSIONS = new Set(["visitor", "member", "operator"]);
const MAX_IMPORT_ENTRIES = 5000;

const normalizeName = (value) => (value || "").trim().toLowerCase();

const sanitizeFilenamePart = (value) =>
  String(value || "server")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "server";

/**
 * Build a normalized versioned JSON export object for player/access control data.
 * @param {"global-players" | "allowlist" | "permissions" | "bans"} kind
 * @param {Array<Record<string, any>>} entries
 * @param {{ server?: string, resolvePlayer?: (entry: any) => { name: string, xuid: string } }} [options]
 */
export function buildPlayerExportEnvelope(kind, entries, options = {}) {
  const { server, resolvePlayer } = options;
  const players = (entries ?? []).map((entry) => {
    const resolved = resolvePlayer ? resolvePlayer(entry) : null;
    const name = String(
      resolved?.name ?? entry?.name ?? entry?.player_name ?? "",
    ).trim();
    const xuid = String(
      resolved?.xuid ?? entry?.xuid ?? entry?.uuid ?? "",
    ).trim();

    if (kind === PLAYER_JSON_KINDS.GLOBAL_PLAYERS) {
      const alias = typeof entry?.alias === "string" ? entry.alias.trim() : "";
      const notes = typeof entry?.notes === "string" ? entry.notes.trim() : "";
      return {
        name,
        ...(xuid ? { xuid } : {}),
        ...(alias ? { alias } : {}),
        ...(notes ? { notes } : {}),
      };
    }
    if (kind === PLAYER_JSON_KINDS.ALLOWLIST) {
      return {
        name,
        ...(xuid ? { xuid } : {}),
        ignoresPlayerLimit: Boolean(entry?.ignoresPlayerLimit),
      };
    }
    if (kind === PLAYER_JSON_KINDS.PERMISSIONS) {
      const rawLevel = String(
        entry?.permission ?? entry?.permission_level ?? "member",
      )
        .trim()
        .toLowerCase();
      return {
        name,
        xuid,
        permission: VALID_PERMISSIONS.has(rawLevel) ? rawLevel : "member",
      };
    }
    if (kind === PLAYER_JSON_KINDS.BANS) {
      return {
        name,
        xuid,
        reason: entry?.reason ? String(entry.reason).trim() : "",
      };
    }
    throw new Error(`Unsupported player export kind: ${kind}`);
  });

  return createJsonEnvelope(kind, {
    ...(server ? { server } : {}),
    players,
  });
}

/**
 * Export player or access control entries as a versioned BSM JSON download.
 * @param {"global-players" | "allowlist" | "permissions" | "bans"} kind
 * @param {Array<Record<string, any>>} entries
 * @param {{ server?: string, resolvePlayer?: (entry: any) => { name: string, xuid: string } }} [options]
 */
export function exportPlayersJson(kind, entries, options = {}) {
  const envelope = buildPlayerExportEnvelope(kind, entries, options);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = options.server
    ? `bsm-${sanitizeFilenamePart(options.server)}-${kind}-${dateStamp}.json`
    : `bsm-${kind}-${dateStamp}.json`;
  const { version: _v, kind: _k, exportedAt: _e, ...payload } = envelope;
  downloadJsonEnvelope(filename, kind, payload);
  return { filename, count: envelope.players.length };
}

/**
 * Parse and validate a versioned BSM player/access control JSON export for staging.
 * Only accepts the versioned BSM envelope (`{ version: 1, kind, players }`).
 * @param {string} rawText
 * @param {"global-players" | "allowlist" | "permissions" | "bans"} expectedKind
 * @param {{ resolveNameByXuid?: (xuid: string) => string }} [options]
 */
export function parsePlayersImportJson(rawText, expectedKind, options = {}) {
  const { resolveNameByXuid } = options;
  const envelope = parseJsonEnvelope(rawText, expectedKind);

  if (!Array.isArray(envelope.players)) {
    throw new Error('JSON file must contain a "players" array.');
  }
  if (envelope.players.length === 0) {
    throw new Error("JSON file does not contain any players.");
  }
  if (envelope.players.length > MAX_IMPORT_ENTRIES) {
    throw new Error(
      `JSON file contains too many entries (maximum ${MAX_IMPORT_ENTRIES}).`,
    );
  }

  /** @type {Map<string, any>} */
  const validByKey = new Map();
  /** @type {Array<{ index: number, message: string }>} */
  const errors = [];

  envelope.players.forEach((raw, index) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      errors.push({ index, message: `Entry #${index + 1} must be an object.` });
      return;
    }

    const rawName =
      typeof raw.name === "string"
        ? raw.name.trim()
        : typeof raw.player_name === "string"
          ? raw.player_name.trim()
          : "";
    const rawXuid =
      typeof raw.xuid === "string"
        ? raw.xuid.trim()
        : typeof raw.xuid === "number" && Number.isInteger(raw.xuid)
          ? String(raw.xuid)
          : "";

    if (expectedKind === PLAYER_JSON_KINDS.GLOBAL_PLAYERS) {
      if (!rawName) {
        errors.push({
          index,
          message: `Entry #${index + 1} is missing a gamertag.`,
        });
        return;
      }
      if (rawXuid && !isValidXuid(rawXuid)) {
        errors.push({
          index,
          message: `Entry #${index + 1} (${rawName}): ${XUID_ERROR_MESSAGE}`,
        });
        return;
      }
      if (
        raw.alias !== undefined &&
        raw.alias !== null &&
        typeof raw.alias !== "string"
      ) {
        errors.push({
          index,
          message: `Entry #${index + 1} (${rawName}): alias must be a string.`,
        });
        return;
      }
      if (
        raw.notes !== undefined &&
        raw.notes !== null &&
        typeof raw.notes !== "string"
      ) {
        errors.push({
          index,
          message: `Entry #${index + 1} (${rawName}): notes must be a string.`,
        });
        return;
      }
      const alias = typeof raw.alias === "string" ? raw.alias.trim() : "";
      const notes = typeof raw.notes === "string" ? raw.notes.trim() : "";
      if (alias.length > 80) {
        errors.push({
          index,
          message: `Entry #${index + 1} (${rawName}): alias must be 80 characters or fewer.`,
        });
        return;
      }
      if (notes.length > 2000) {
        errors.push({
          index,
          message: `Entry #${index + 1} (${rawName}): notes must be 2000 characters or fewer.`,
        });
        return;
      }
      const key = rawXuid || `name:${normalizeName(rawName)}`;
      validByKey.set(key, {
        name: rawName,
        xuid: rawXuid || "",
        ...(alias ? { alias } : {}),
        ...(notes ? { notes } : {}),
      });
      return;
    }

    if (expectedKind === PLAYER_JSON_KINDS.ALLOWLIST) {
      if (!rawName) {
        errors.push({
          index,
          message: `Entry #${index + 1} is missing a gamertag.`,
        });
        return;
      }
      if (rawXuid && !isValidXuid(rawXuid)) {
        errors.push({
          index,
          message: `Entry #${index + 1} (${rawName}): ${XUID_ERROR_MESSAGE}`,
        });
        return;
      }
      if (
        raw.ignoresPlayerLimit !== undefined &&
        typeof raw.ignoresPlayerLimit !== "boolean"
      ) {
        errors.push({
          index,
          message: `Entry #${index + 1} (${rawName}): ignoresPlayerLimit must be a boolean.`,
        });
        return;
      }
      const key = normalizeName(rawName);
      validByKey.set(key, {
        key,
        name: rawName,
        xuid: rawXuid,
        ignoresPlayerLimit: Boolean(raw.ignoresPlayerLimit),
      });
      return;
    }

    if (expectedKind === PLAYER_JSON_KINDS.PERMISSIONS) {
      if (!isValidXuid(rawXuid)) {
        errors.push({
          index,
          message: `Entry #${index + 1}: ${XUID_ERROR_MESSAGE}`,
        });
        return;
      }
      const resolvedName = rawName || resolveNameByXuid?.(rawXuid) || "";
      if (!resolvedName) {
        errors.push({
          index,
          message: `Entry #${index + 1} (${rawXuid}) is missing a gamertag.`,
        });
        return;
      }
      const rawLevel =
        typeof raw.permission === "string"
          ? raw.permission.trim().toLowerCase()
          : typeof raw.permission_level === "string"
            ? raw.permission_level.trim().toLowerCase()
            : "";
      if (!VALID_PERMISSIONS.has(rawLevel)) {
        errors.push({
          index,
          message: `Entry #${index + 1} (${resolvedName}): permission must be visitor, member, or operator.`,
        });
        return;
      }
      validByKey.set(rawXuid, {
        key: rawXuid,
        name: resolvedName,
        xuid: rawXuid,
        permission: /** @type {"visitor" | "member" | "operator"} */ (rawLevel),
      });
      return;
    }

    if (expectedKind === PLAYER_JSON_KINDS.BANS) {
      if (!isValidXuid(rawXuid)) {
        errors.push({
          index,
          message: `Entry #${index + 1}: ${XUID_ERROR_MESSAGE}`,
        });
        return;
      }
      const resolvedName = rawName || resolveNameByXuid?.(rawXuid) || "";
      if (!resolvedName) {
        errors.push({
          index,
          message: `Entry #${index + 1} (${rawXuid}) is missing a gamertag.`,
        });
        return;
      }
      if (
        raw.reason !== undefined &&
        raw.reason !== null &&
        typeof raw.reason !== "string"
      ) {
        errors.push({
          index,
          message: `Entry #${index + 1} (${resolvedName}): reason must be a string.`,
        });
        return;
      }
      validByKey.set(rawXuid, {
        key: rawXuid,
        name: resolvedName,
        xuid: rawXuid,
        reason: raw.reason ? raw.reason.trim() : "",
      });
    }
  });

  return {
    valid: Array.from(validByKey.values()),
    errors,
  };
}
