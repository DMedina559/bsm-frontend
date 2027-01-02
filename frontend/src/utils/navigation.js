export const FLEET_GROUP = "Fleet";
export const SELECTED_SERVER_GROUP = "Selected Server";

export const PAGE_INFO = {
  "/": [FLEET_GROUP, "Overview", "View server status and run common actions."],
  "/application-monitor": [
    FLEET_GROUP,
    "Application Monitor",
    "Monitor application health, performance, diagnostics, tasks, and audit log.",
  ],
  "/logs": [
    FLEET_GROUP,
    "Logs",
    "Inspect, filter, and download live application and server logs.",
  ],
  "/monitor": [
    SELECTED_SERVER_GROUP,
    "Monitor",
    "Monitor server status, resources and logs.",
  ],
  "/backups": [
    SELECTED_SERVER_GROUP,
    "Backups",
    "Create recovery points and restore server data.",
  ],
  "/scheduler": [
    "Administration",
    "Scheduler",
    "Schedule backups and verification across servers.",
  ],
  "/server-properties": [
    SELECTED_SERVER_GROUP,
    "Properties",
    "Configure gameplay, networking, and world settings.",
  ],
  "/server-config": [
    SELECTED_SERVER_GROUP,
    "Settings",
    "Configure server startup, updates and settings.",
  ],
  "/access-control": [
    SELECTED_SERVER_GROUP,
    "Access Control",
    "Manage your allowlist, player permissions, and bans.",
  ],
  "/online-players": [
    SELECTED_SERVER_GROUP,
    "Online Players",
    "View, transfer and moderate online players.",
  ],
  "/content": [
    SELECTED_SERVER_GROUP,
    "Content",
    "Upload, browse, and install worlds and add-on packages.",
  ],
  "/installed-addons": [
    SELECTED_SERVER_GROUP,
    "Installed Addons",
    "Enable, configure subpacks, and reorder installed behavior and resource packs.",
  ],
  "/marketplace": [
    "Global",
    "BSM Marketplace",
    "Browse, install, and upgrade plugins and themes from configured sources.",
  ],
  "/plugin-settings": [
    "Plugins",
    "Plugin Settings",
    "Configure each plugin independently.",
  ],
  "/plugins": [
    "Plugins",
    "Plugins",
    "Enable, disable and inspect installed plugins.",
  ],
  "/bsm-settings": [
    "Global",
    "Global Settings",
    "Configure manager, backup, storage and web defaults.",
  ],
  "/users": ["Administration", "Users", "Manage accounts and invitations."],
  "/credentials": [
    "Administration",
    "Credentials",
    "Manage host encryption keys and plugin credentials.",
  ],
  "/global-players": [
    FLEET_GROUP,
    "Player Fleet",
    "Live presence, activity, global bans, and known players across your server fleet.",
  ],
  "/audit-log": [
    "Administration",
    "Logs & Tasks",
    "Review audit records, task results and application logs.",
  ],
  "/account": [
    "Workspace",
    "Account",
    "Manage your profile, sign-ins, and account security.",
  ],
  "/frontend-settings": [
    "Workspace",
    "Frontend Settings",
    "Appearance, display, browser recovery, and connections.",
  ],
  "/server-install": [
    FLEET_GROUP,
    "Install Server",
    "Create a Bedrock server and configure its workspace.",
  ],
  "/instances": ["Global", "Instances", "Manage independent BSM connections."],
  "/api-explorer": [
    "Experimental",
    "API Explorer",
    "Inspect and call OpenAPI operations.",
  ],
  "/playground": [
    "Experimental",
    "Playground",
    "Preview native plugin components.",
  ],
  "/plugin-native-view": [
    "Plugins",
    "Plugin Workspace",
    "An interface provided by an installed plugin.",
  ],
};
