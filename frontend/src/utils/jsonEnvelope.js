import { triggerBlobDownload } from "./download";
import {
  BSM_JSON_VERSION,
  createJsonEnvelope,
  parseJsonEnvelope,
} from "@bedrock-server-manager/themes";

export { BSM_JSON_VERSION, createJsonEnvelope, parseJsonEnvelope };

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
