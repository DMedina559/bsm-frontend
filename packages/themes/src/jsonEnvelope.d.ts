export const BSM_JSON_VERSION: 1;

export interface JsonEnvelope extends Record<string, unknown> {
  version: 1;
  kind: string;
  exportedAt: string;
}

export function createJsonEnvelope<T extends Record<string, unknown>>(
  kind: string,
  payload: T,
): JsonEnvelope & T;

export function parseJsonEnvelope(
  rawText: string,
  expectedKind: string,
  options?: { maxBytes?: number },
): JsonEnvelope;
