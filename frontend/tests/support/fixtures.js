import { accessSchema, accessUser } from "./accessFixtures.js";
export const servers = [
  {
    name: "Survival",
    status: "running",
    version: "1.21.100",
    player_count: 2,
    players: [
      { name: "Steve", xuid: "1234567890123456" },
      { name: "Alex", xuid: "1234567890123457" },
    ],
  },
  { name: "Creative", status: "stopped", version: "1.21.100", player_count: 0 },
  {
    name: "Community",
    status: "running",
    version: "1.21.100",
    player_count: 0,
  },
];
export const user = {
  ...accessUser("admin"),
  username: "admin",
  id: 1,
  role: "admin",
  theme: "default",
  is_active: true,
};
export function fixtureResponse(url) {
  if (url.pathname === "/api/v1/account/security/devices") return [];

  const p = url.pathname;
  if (
    [
      "/api/v1/account/sessions",
      "/api/v1/account/tokens",
      "/api/v1/account/passkeys",
      "/api/v1/account/security/activity",
    ].includes(p)
  )
    return [];
  if (p === "/api/v1/access/policy")
    return {
      revision: "fixture",
      permissions: Object.fromEntries(
        user.permissions.map((scope) => [scope, scope]),
      ),
      token_permissions: user.permissions,
      server_permissions: [],
      role_permissions: { admin: user.permissions },
    };
  if (p === "/api/v1/openapi.json") return accessSchema;
  if (p === "/api/versions")
    return {
      status: "success",
      latest: "v1",
      supported: ["v1"],
      versions: {
        v1: {
          status: "current",
          prefix: "/api/v1",
          openapi: "/api/v1/openapi.json",
          websocket: "/api/v1/ws",
          plugin_ext_prefix: "/api/v1/ext",
          sunset: null,
          deprecation_message: null,
        },
      },
      plugin_api_version: "1.0",
      app_version: "4.0.0",
    };
  if (p === "/api/v1/setup/status") return { needs_setup: false };
  if (p === "/api/v1/account") return user;
  if (p === "/api/v1/auth/reauth")
    return { access_token: "fixture-only", token_type: "bearer" };
  if (p === "/api/v1/servers") return { status: "success", servers };
  if (p === "/api/v1/info")
    return {
      status: "success",
      os_type: "Linux",
      app_version: "4.0.0",
      splash_text: "Your worlds. Your infrastructure.",
      timezone: "UTC",
    };
  if (p === "/api/v1/themes")
    return { status: "success", themes: ["default", "light", "blue"] };
  if (p === "/api/v1/account/theme") {
    return { status: "success" };
  }
  if (p === "/api/v1/plugins/pages") return { status: "success", pages: [] };
  if (p === "/api/v1/plugins")
    return {
      status: "success",
      plugins: {
        backup_scheduler: {
          enabled: true,
          version: "1.0",
          description: "Scheduled backups for every world.",
        },
        content_uploader_plugin: {
          enabled: true,
          version: "1.0",
          description: "Upload your worlds and packs.",
        },
      },
    };
  if (p === "/api/v1/settings/get")
    return {
      status: "success",
      settings: {
        web: { host: "0.0.0.0", port: 11325 },
        backups: { retention_count: 7, enabled: true },
        custom: {},
      },
    };
  if (p.endsWith("/settings/get"))
    return {
      status: "success",
      settings: {
        server_info: { status: "running", installed_version: "1.21.100" },
        automation: { auto_start: true, backup_interval: 60 },
        custom: {},
      },
    };
  if (p.endsWith("/properties/get"))
    return {
      status: "success",
      properties: {
        "server-name": "Survival",
        gamemode: "survival",
        difficulty: "normal",
        "max-players": "20",
        "server-port": "19132",
        "allow-cheats": "false",
        "online-mode": "true",
        "allow-list": "true",
        "level-name": "Bedrock level",
      },
      raw_content: "server-name=Survival\ngamemode=survival\nmax-players=20",
    };
  if (p.endsWith("/allowlist/get"))
    return {
      status: "success",
      players: [
        { name: "Steve", xuid: "1234567890123456", ignoresPlayerLimit: false },
      ],
    };
  if (p.endsWith("/permissions/get"))
    return {
      status: "success",
      permissions: [
        { name: "Steve", xuid: "1234567890123456", permission_level: "member" },
      ],
    };
  if (p.endsWith("/bans/get")) return { status: "success", bans: [] };
  if (p.endsWith("/backups")) return { status: "success", backups: [] };
  if (p === "/api/v1/content/worlds")
    return {
      status: "success",
      files: ["Survival.mcworld", "Creative.mcworld"],
    };
  if (p === "/api/v1/content/addons")
    return { status: "success", files: ["Resources.mcpack"] };
  if (p.endsWith("/addons"))
    return {
      status: "success",
      addons: { behavior_packs: [], resource_packs: [] },
    };
  if (p === "/api/v1/players/get")
    return {
      status: "success",
      players: [
        { id: 1, name: "Steve", xuid: "1234567890123456" },
        { id: 2, name: "Alex", xuid: "1234567890123457" },
      ],
    };
  if (p === "/api/v1/users/list")
    return [
      { id: 1, username: "admin", role: "admin", is_active: true },
      { id: 2, username: "moderator", role: "moderator", is_active: true },
    ];
  if (p === "/api/v1/audit-log/list")
    return [
      {
        id: 1,
        timestamp: "2026-10-06T02:00:00Z",
        user_id: 1,
        action: "server.start",
        details: { server: "Survival" },
      },
    ];
  if (p === "/api/v1/logs/history")
    return {
      data: "",
      start: 0,
      end: 0,
      file_id: "fixture-log",
      has_more: false,
    };
  if (p === "/api/v1/logs/files")
    return {
      scope: url.searchParams.get("scope") || "app",
      server_name: url.searchParams.get("server_name") || null,
      active_filename: "bedrock_server_manager_2026-10-06_02-00-00.log",
      files: [
        {
          filename: "bedrock_server_manager_2026-10-06_02-00-00.log",
          size_bytes: 512,
          modified_at: "2026-10-06T02:00:00Z",
          is_active: true,
          is_rotated: false,
        },
      ],
    };
  if (p.startsWith("/api/v1/logs/files/") && p.endsWith("/entries"))
    return {
      filename: "bedrock_server_manager_2026-10-06_02-00-00.log",
      file_id: "fixture-log",
      entries: [],
      total_entries: 0,
      total_matched: 0,
      offset: 0,
      limit: 200,
      has_more: false,
      truncated: false,
      level_counts: {},
      loggers: [],
      servers: [],
    };
  if (p.startsWith("/api/v1/logs/files/") && p.endsWith("/content"))
    return {
      data: "",
      start: 0,
      end: 0,
      file_id: "fixture-log",
      has_more: false,
    };
  if (p.startsWith("/api/v1/logs/files/") && p.endsWith("/search"))
    return {
      filename: "bedrock_server_manager_2026-10-06_02-00-00.log",
      file_id: "fixture-log",
      query: url.searchParams.get("search") || "",
      matches: [],
      total_matched: 0,
      truncated: false,
    };
  if (p === "/api/v1/logs/config")
    return {
      logging_level: "DEBUG",
      console_logging_level: "INFO",
      log_keep: 5,
      log_max_bytes: 10485760,
      log_backup_count: 4,
      config_path: "/tmp/bedrock_server_manager.json",
    };
  if (p === "/api/v1/tasks/list") return [];
  if (p === "/api/v1/downloads/list")
    return { status: "success", custom_zips: [] };
  if (p.includes("process"))
    return {
      status: "success",
      process_info: {
        pid: 123,
        cpu_percent: 12,
        memory_mb: 420,
        uptime: "1 day",
      },
    };
  return { status: "success" };
}
