import { triggerBlobDownload } from "./download";

export const BSM_JSON_VERSION = 1;

/**
 * Wrap exported frontend JSON data in a versioned BSM envelope.
 * @param {string} kind
 * @param {Record<string, unknown>} payload
 */
export function createJsonEnvelope(kind, payload) {
  return {
    version: BSM_JSON_VERSION,
    kind,
    exportedAt: new Date().toISOString(),
    ...payload,
  };
}

/**
 * Serialize and download a versioned BSM JSON envelope.
 * @param {string} filename
 * @param {string} kind
 * @param {Record<string, unknown>} payload
 */
export function downloadJsonEnvelope(filename, kind, payload) {
  const envelope = createJsonEnvelope(kind, payload);
  const blob = new Blob([`${JSON.stringify(envelope, null, 2)}\n`], {
    type: "application/json; charset=utf-8",
  });
  triggerBlobDownload(blob, filename);
  return envelope;
}

/**
 * Parse and validate a versioned BSM JSON envelope string.
 * @param {string} rawText
 * @param {string} expectedKind
 * @param {{ maxBytes?: number }} [options]
 */
export function parseJsonEnvelope(rawText, expectedKind, options = {}) {
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
  if (typeof rawText !== "string") {
    throw new Error("Expected JSON text.");
  }
  if (new TextEncoder().encode(rawText).byteLength > maxBytes) {
    throw new Error(
      `JSON file exceeds the ${Math.round(maxBytes / 1024)} KB size limit.`,
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("File is not valid JSON.");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(
      `Expected a version ${BSM_JSON_VERSION} BSM "${expectedKind}" JSON export object.`,
    );
  }

  if (parsed.version !== BSM_JSON_VERSION) {
    throw new Error(
      `Unsupported JSON version (${String(parsed.version ?? "missing")}). Expected version ${BSM_JSON_VERSION}.`,
    );
  }

  if (parsed.kind !== expectedKind) {
    throw new Error(
      `Unexpected JSON kind "${String(parsed.kind ?? "missing")}". Expected "${expectedKind}".`,
    );
  }

  return parsed;
}
