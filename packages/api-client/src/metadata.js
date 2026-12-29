import { buildOperationRegistry } from "./operationRegistry.js";
import metadata from "./generated/metadata.json" with { type: "json" };
export const contractMetadata = Object.freeze({
  ...metadata,
  apiVersion: metadata.apiVersion ?? "v1",
  operations: Object.freeze(metadata.operations),
  backupContents: Object.freeze({
    components: Object.freeze(
      metadata.backupContents.components.map((item) => Object.freeze(item)),
    ),
    defaults: Object.freeze(metadata.backupContents.defaults),
  }),
});
/** Compare advertised capabilities without guessing compatibility from version strings. */
export function compareCapabilities(
  schema,
  required = contractMetadata.operations,
) {
  const supported = new Set(Object.keys(buildOperationRegistry(schema ?? {})));
  return {
    missing: required.filter((id) => !supported.has(id)),
    backendVersion:
      typeof schema?.info?.version === "string" ? schema.info.version : null,
  };
}
/** Evaluate a GET /api/versions discovery payload against the client's API version. */
export function evaluateApiVersions(
  discovery,
  expectedVersion = contractMetadata.apiVersion,
) {
  if (!discovery || typeof discovery !== "object") {
    return {
      compatible: false,
      deprecated: false,
      expectedVersion,
      latest: null,
      supported: [],
      pluginApiVersion: null,
      sunset: null,
      deprecationMessage: null,
      reason:
        "This backend does not expose /api/versions and may be running an older pre-versioned API.",
    };
  }
  const supported = Array.isArray(discovery.supported)
    ? discovery.supported.filter((item) => typeof item === "string")
    : [];
  const latest = typeof discovery.latest === "string" ? discovery.latest : null;
  const pluginApiVersion =
    typeof discovery.plugin_api_version === "string"
      ? discovery.plugin_api_version
      : null;
  const versions =
    discovery.versions && typeof discovery.versions === "object"
      ? discovery.versions
      : {};
  const entry = versions[expectedVersion];
  if (!supported.includes(expectedVersion) || !entry) {
    return {
      compatible: false,
      deprecated: false,
      expectedVersion,
      latest,
      supported,
      pluginApiVersion,
      sunset: null,
      deprecationMessage: null,
      reason: supported.length
        ? `This client requires HTTP API ${expectedVersion}, but the backend only supports: ${supported.join(", ")}.`
        : `This client requires HTTP API ${expectedVersion}, which is not advertised by the backend.`,
    };
  }
  const deprecated = entry.status === "deprecated" || Boolean(entry.sunset);
  const sunset = typeof entry.sunset === "string" ? entry.sunset : null;
  const deprecationMessage =
    typeof entry.deprecation_message === "string"
      ? entry.deprecation_message
      : null;
  return {
    compatible: true,
    deprecated,
    expectedVersion,
    latest,
    supported,
    pluginApiVersion,
    sunset,
    deprecationMessage,
    reason: deprecated
      ? deprecationMessage ||
        `HTTP API ${expectedVersion} is deprecated${sunset ? ` (sunset ${sunset})` : ""}.`
      : null,
  };
}
