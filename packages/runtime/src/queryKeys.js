/** Central query keys for the BSM application data layer. */
export const queryKeys = Object.freeze({
  schedules: (serverName) => ["schedules", serverName],
  bootstrap: () => ["bootstrap"],
  applicationHealth: () => ["application-health"],
  applicationStorage: () => ["application-storage"],
  webRuntime: () => ["web-runtime"],
  applicationMetrics: () => ["application-metrics"],
  diagnostics: () => ["diagnostics"],
  diagnosticActivity: (filters) => ["diagnostic-activity", filters],
  diagnosticHistory: (filters) => ["diagnostic-history", filters],
  diagnosticRuns: () => ["diagnostic-runs"],
  diagnosticTrace: (correlation) => ["diagnostic-trace", correlation],
  applicationInfo: () => ["application-info"],
  account: () => ["account"],
  themes: () => ["themes"],
  pluginPage: (url, server) => ["plugin-page", url, server],
  servers: () => ["servers"],
  server: (name) => ["servers", name],
  serverPlayers: (name) => ["servers", name, "players"],
  serverBackups: (name) => ["servers", name, "backups"],
  serverRawProperties: (name) => ["servers", name, "properties", "raw"],
  serverProperties: (name) => ["servers", name, "properties"],
  serverPacketLimitConfig: (name) => ["servers", name, "packet-limit-config"],
  serverStorage: (name) => ["servers", name, "storage"],
  serverMonitor: (name) => ["monitor", name],
  content: (kind) => (kind === undefined ? ["content"] : ["content", kind]),
  downloads: () => ["downloads"],
  plugins: () => ["plugins"],
  pluginPages: () => ["plugins", "pages"],
  marketplaceSources: () => ["marketplace", "sources"],
  marketplaceCatalog: (sourceId) =>
    sourceId
      ? ["marketplace", "catalog", sourceId]
      : ["marketplace", "catalog"],
  pluginSettings: (name) =>
    name ? ["plugin-settings", name] : ["plugin-settings"],
  hostCredentials: () => ["credentials", "host"],
  serverIdentityCredentials: () => ["credentials", "servers"],
  pluginCredentialsList: () => ["credentials", "plugins"],
  pluginCredentials: (name) =>
    name ? ["plugin-credentials", name] : ["plugin-credentials"],
  plugin: (name) => ["plugins", name],
  tasks: () => ["tasks"],
  task: (id) => ["tasks", id],
  globalPlayers: () => ["players"],
  /** @param {{limit: number, offset: number}} [page] */
  audit: (page) => (page === undefined ? ["audit"] : ["audit", page]),
  serverAddons: (name) => ["servers", name, "addons"],
  serverSettings: (name) => ["servers", name, "settings"],
  access: ([name, kind]) => ["servers", name, kind],
  users: () => ["users"],
  settings: () => ["settings"],
});
/** Fleet invalidation must not refetch every server's settings and backups. */
export function resourceInvalidation(queryKey) {
  // An absent event target is a wildcard within this resource family only.
  if (queryKey[1] === null && ["servers", "monitor"].includes(queryKey[0]))
    return {
      queryKey: [queryKey[0]],
      predicate: (query) => {
        if (
          query.queryKey.length < queryKey.length ||
          typeof query.queryKey[1] !== "string"
        )
          return false;
        if (
          queryKey.length === 2 &&
          queryKey[0] === "servers" &&
          query.queryKey.length > 2 &&
          typeof query.queryKey[2] !== "object"
        )
          return false;
        return queryKey.every(
          (part, index) => part === null || part === query.queryKey[index],
        );
      },
    };
  return queryKey.length === 1 && queryKey[0] === "servers"
    ? {
        queryKey,
        predicate: (query) =>
          query.queryKey.length === 1 ||
          (query.queryKey.length === 2 &&
            typeof query.queryKey[1] === "object"),
      }
    : { queryKey };
}
