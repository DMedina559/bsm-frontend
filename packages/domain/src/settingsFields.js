/**
 * @param {string} description
 * @param {number} [min]
 * @param {number} [max]
 * @param {number | "any"} [step]
 * @param {string} [unit]
 * @param {Record<string, any>} [extra]
 */
const number = (description, min = 0, max, step = 1, unit, extra = {}) => ({
  type: "number",
  description,
  min,
  max,
  step,
  unit,
  ...extra,
});
export const settingGroups = {
  general: "General",
  scheduler: "Scheduler",
  paths: "Storage locations",
  retention: "Retention",
  monitoring: "Monitoring",
  web: "Web server",
  security: "Authentication & security",
  lifecycle: "Startup and shutdown",
  diagnostics: "Diagnostics",
  events: "Event bus",
  server_info: "Server information",
  settings: "Server behavior",
  custom: "Custom settings",
  plugin_settings: "Plugin settings",
};
export const settingGroupHelp = {
  general:
    "Application timezone and bulk file I/O concurrency. Recorded timestamps stay in UTC; existing schedules keep their timezone.",
  scheduler:
    "Background task scheduler concurrency and polling behavior. Changes take effect after restarting BSM.",
  paths:
    "Directories used for servers, content, downloads, backups, plugins, and themes.",
  retention: "Previous files to keep. Zero disables automatic cleanup.",
  monitoring:
    "Process, metrics, and orphaned-process monitoring intervals. Interval changes apply on the next monitoring cycle.",
  web: "Listener, proxy, CORS, upload limits, and security header settings. Listener, proxy, and CORS changes require a web server restart.",
  security:
    "Administrator MFA enforcement, login rate limits, and interactive session lifetimes.",
  lifecycle:
    "Timeouts for server lifecycle, preparation stages, and graceful shutdown. Request draining changes require a web server restart.",
  diagnostics:
    "Telemetry collection limits, history retention, and provider timeouts.",
  events:
    "Concurrency, depth, history, and timeout limits for internal and plugin event dispatch.",
  server_info:
    "Installed state is reported by the server. Choose a target version for updates.",
  settings: "Automatic actions and target version for this server.",
  custom: "Additional settings used by your extensions.",
};
const fields = {
  "general.timezone": {
    type: "timezone",
    label: "Application timezone",
    description:
      "Use an IANA region such as America/Los_Angeles. Applies immediately to display defaults and new schedules.",
  },
  "general.io_workers": number(
    "Concurrent worker threads for bulk file I/O (backups, restores, and archive extractions). 0 auto-selects based on CPU cores (up to 8); set to 1 for sequential I/O on HDDs.",
    0,
    32,
    1,
    undefined,
    { label: "I/O workers" },
  ),
  "scheduler.max_concurrent_servers": number(
    "Maximum server workers. Takes effect after restarting BSM.",
    1,
    32,
    1,
    undefined,
    { label: "Max concurrent servers" },
  ),
  "scheduler.poll_interval_seconds": number(
    "Scheduler polling interval. Controls wake the scheduler immediately. Takes effect after restarting BSM.",
    1,
    60,
    1,
    "seconds",
    { label: "Poll interval" },
  ),
  "paths.servers": {
    label: "Servers directory",
    description:
      "Directory where Bedrock server instances are installed and run.",
  },
  "paths.content": {
    label: "Content directory",
    description:
      "Directory for uploaded world (.mcworld) and addon (.mcpack, .mcaddon) templates.",
  },
  "paths.downloads": {
    label: "Downloads directory",
    description: "Cache directory for downloaded Bedrock server archives.",
  },
  "paths.backups": {
    label: "Backups directory",
    description: "Default local directory for server backup archives.",
  },
  "paths.plugins": {
    label: "Plugins directory",
    description: "Directory scanned for local BSM plugins.",
  },
  "paths.themes": {
    label: "Themes directory",
    description: "Directory scanned for custom frontend themes.",
  },
  "retention.backups": number("Backups retained per server."),
  "retention.downloads": number("Downloaded Bedrock server versions retained."),
  "monitoring.app_metrics_interval_sec": number(
    "Application and system metrics sampling.",
    1,
    3600,
    1,
    "seconds",
    { label: "Application metrics interval" },
  ),
  "monitoring.bedrock_metrics_interval_sec": number(
    "Resource updates on Bedrock monitor pages.",
    1,
    3600,
    1,
    "seconds",
    { label: "Bedrock metrics interval" },
  ),
  "monitoring.process_interval_sec": number(
    "Checks server process state.",
    1,
    undefined,
    1,
    "seconds",
    { label: "Process check interval" },
  ),
  "monitoring.player_interval_sec": number(
    "Checks connected players.",
    1,
    undefined,
    1,
    "seconds",
    { label: "Player check interval" },
  ),
  "monitoring.max_retries": number(
    "Retries before a failed process check is reported.",
    0,
    undefined,
    1,
    undefined,
    { label: "Max retries" },
  ),
  "monitoring.untracked_process_interval_sec": number(
    "Minimum seconds between system process scans when verifying stopped servers without a PID file.",
    1,
    3600,
    1,
    "seconds",
    { label: "Untracked process scan interval" },
  ),
  "monitoring.recover_untracked_processes": {
    type: "boolean",
    label: "Recover untracked server processes",
    description:
      "Automatically scan the system process table and regenerate PID files for orphaned or unmonitored Bedrock servers.",
  },
  "web.host": {
    label: "Bind host",
    description:
      "Network interface address the web server listens on (e.g. 127.0.0.1 or 0.0.0.0). Requires a web server restart.",
  },
  "web.port": number(
    "TCP port for the web server. Requires a web server restart.",
    1,
    65535,
    1,
    undefined,
    { label: "Port" },
  ),
  "web.forwarded_allow_ips": {
    label: "Trusted proxy IPs",
    description:
      "Comma-separated reverse proxy IPs allowed to supply X-Forwarded-* headers (e.g. 127.0.0.1). Requires a web server restart.",
  },
  "web.cors_origins": {
    label: "Allowed CORS origins",
    description:
      "Origins such as https://dashboard.example.com, without URL paths. Leave empty to disable cross-origin access. * allows all origins. Requires a web server restart.",
  },
  "web.outbound_queue_limit": number(
    "Maximum queued outbound messages per WebSocket client before dropping slow consumers.",
    1,
    10000,
    1,
    undefined,
    { label: "WebSocket outbound queue limit" },
  ),
  "web.token_expires_weeks": number(
    "Lifetime of authentication tokens.",
    1,
    undefined,
    1,
    "weeks",
    { label: "Token expiration" },
  ),
  "web.frame_ancestors": {
    label: "CSP frame-ancestors",
    description:
      "Optional Content-Security-Policy frame-ancestors directive. Leave empty for cross-origin Home Assistant embedding.",
  },
  "web.csp_report_only": {
    label: "CSP Report-Only header",
    description:
      "Optional Content-Security-Policy-Report-Only header; test integrations before enforcement.",
  },
  "web.max_content_upload_bytes": number(
    "Maximum size in bytes for uploaded content (.mcworld, .mcpack, .mcaddon) and custom server installer (.zip) files.",
    1,
    undefined,
    1,
    "bytes",
    { label: "Max content upload size" },
  ),
  "web.jwt_secret_key": { type: "password", readOnly: true, hidden: true },
  "web.jwt_key_initialized": { readOnly: true, hidden: true },
  "security.require_admin_mfa": {
    type: "boolean",
    label: "Require MFA for administrators",
    description:
      "Unenrolled administrator logins can only enroll MFA; integration credentials are independent.",
  },
  "security.auth_account_attempts": number(
    "Maximum failed login attempts per account within the rate-limit window.",
    3,
    100,
    1,
    undefined,
    { label: "Account login attempt limit" },
  ),
  "security.auth_peer_attempts": number(
    "Maximum failed login attempts per client IP or subnet within the rate-limit window.",
    10,
    10000,
    1,
    undefined,
    { label: "Peer login attempt limit" },
  ),
  "security.auth_window_seconds": number(
    "Rolling time window for counting failed login attempts.",
    30,
    3600,
    1,
    "seconds",
    { label: "Auth rate-limit window" },
  ),
  "security.auth_ipv6_prefix": number(
    "IPv6 prefix for authentication peer budgets; 128 keeps each address separate.",
    48,
    128,
    1,
    undefined,
    { label: "IPv6 peer prefix length" },
  ),
  "security.session_idle_hours": number(
    "Hours of inactivity before an interactive session expires.",
    1,
    672,
    1,
    "hours",
    { label: "Session idle timeout" },
  ),
  "security.session_max_days": number(
    "Maximum lifetime of an interactive login session before re-authentication is required.",
    1,
    90,
    1,
    "days",
    { label: "Session maximum lifetime" },
  ),
  "diagnostics.max_providers": number(
    "Maximum total diagnostic providers registered across the application and plugins.",
    9,
    1000,
  ),
  "diagnostics.max_providers_per_owner": number(
    "Maximum diagnostic providers a single plugin or subsystem may register.",
    1,
    50,
  ),
  "diagnostics.queue_limit": number(
    "Maximum queued diagnostic records awaiting persistence before dropping.",
    1,
    10000,
  ),
  "diagnostics.history_limit": number(
    "Maximum diagnostic history records retained in storage.",
    1,
    100000,
  ),
  "diagnostics.retention_days": number(
    "Days to keep historical diagnostic records before pruning.",
    1,
    365,
    1,
    "days",
  ),
  "diagnostics.stale_after_seconds": number(
    "Age after which a diagnostic sample is considered stale.",
    0.000001,
    3600,
    "any",
    "seconds",
  ),
  "diagnostics.state_pending_warn_seconds": number(
    "Duration before uncommitted state changes raise a diagnostic warning.",
    0.000001,
    86400,
    "any",
    "seconds",
  ),
  "diagnostics.event_record_limit": number(
    "Maximum recent event records included in diagnostic summaries.",
    1,
    100,
  ),
  "diagnostics.event_detail_limit": number(
    "Maximum event records included in detailed diagnostic snapshots.",
    1,
    200,
  ),
  "diagnostics.snapshot_interval_seconds": number(
    "Optional periodic diagnostic snapshot interval. Leave empty to disable.",
    10,
    86400,
    "any",
    "seconds",
    { optional: true },
  ),
  "diagnostics.provider_timeout_seconds": number(
    "Timeout for each diagnostic provider during snapshot collection.",
    0.000001,
    10,
    "any",
    "seconds",
  ),
  "events.history_limit": number(
    "Maximum recent event dispatch records kept in memory.",
    0,
    10000,
  ),
  "events.max_active": number(
    "Maximum concurrent in-flight event dispatches.",
    1,
    10000,
  ),
  "events.max_workers": number(
    "Optional global limit on concurrent event listener workers. Leave empty for default.",
    1,
    10000,
    1,
    undefined,
    { optional: true },
  ),
  "events.max_workers_per_owner": number(
    "Optional per-plugin limit on concurrent event listener workers. Leave empty for default.",
    1,
    10000,
    1,
    undefined,
    { optional: true },
  ),
  "events.max_depth": number(
    "Maximum nested event emission depth before rejecting recursion.",
    1,
    128,
  ),
  "events.listener_timeout_seconds": number(
    "Timeout for individual event listeners.",
    0.000001,
    3600,
    "any",
    "seconds",
  ),
  "events.hook_timeout_seconds": number(
    "Timeout for before/after lifecycle hooks.",
    0.000001,
    3600,
    "any",
    "seconds",
  ),
  "server_info.status": { readOnly: true, label: "Server status" },
  "server_info.installed_version": {
    readOnly: true,
    label: "Installed version",
  },
  "server_info.server_name": { readOnly: true, label: "Server name" },
  "settings.target_version": {
    label: "Target version",
    description: "Use LATEST, PREVIEW, or a specific Bedrock version.",
  },
  "settings.autostart": {
    type: "boolean",
    label: "Auto-start",
    description: "Start this server when the application starts.",
  },
  "settings.autoupdate": {
    type: "boolean",
    label: "Auto-update",
    description: "Update this server automatically on startup.",
  },
};
for (const [key, [description, max]] of Object.entries({
  preparation_backup_timeout_seconds: [
    "Maximum time allowed for a pre-operation safety backup.",
    900,
  ],
  preparation_download_timeout_seconds: [
    "Maximum time allowed for downloading a Bedrock server package.",
    900,
  ],
  preparation_install_timeout_seconds: [
    "Maximum time allowed for extracting and installing server files.",
    900,
  ],
  command_timeout_seconds: [
    "Timeout waiting for a console command to be dispatched to a server.",
    60,
  ],
  server_ready_timeout_seconds: [
    "Time to wait for a starting Bedrock server to report ready.",
    600,
  ],
  output_drain_timeout_seconds: [
    "Time to wait for remaining server console output to flush after exit.",
    60,
  ],
  server_stop_timeout_seconds: [
    "Time to wait for a Bedrock server to stop gracefully before termination.",
    600,
  ],
  startup_timeout_seconds: ["Deadline for each startup stage.", 600],
  shutdown_timeout_seconds: ["Deadline for each shutdown stage.", 600],
  task_drain_timeout_seconds: [
    "Time for operations to finish before cancellation.",
    600,
  ],
  plugin_timeout_seconds: [
    "Time allowed for plugin unload and router cleanup.",
    600,
  ],
  cancellation_grace_seconds: ["Extra time to handle cancellation.", 30],
  request_drain_timeout_seconds: [
    "Time to drain HTTP requests before cleanup.",
    600,
  ],
}))
  fields[`lifecycle.${key}`] = number(
    String(description),
    0.000001,
    Number(max),
    "any",
    "seconds",
  );
export function settingField(path) {
  return fields[path] ?? {};
}
