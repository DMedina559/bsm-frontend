export const SERVER_CARD_FIELD_ITEMS = [
  {
    key: "status",
    label: "Name & Status",
    description: "Server name and current running status",
    mandatory: true,
  },
  {
    key: "players",
    label: "Online Players",
    description: "Current online player count",
    mandatory: true,
  },
  {
    key: "version",
    label: "Version",
    description: "Installed Bedrock server version",
    mandatory: false,
  },
  {
    key: "port",
    label: "Port",
    description: "Configured UDP port (when readable)",
    mandatory: false,
  },
  {
    key: "lastPlayer",
    label: "Last Player Activity",
    description: "When a player was last online on this server",
    mandatory: false,
  },
  {
    key: "storage",
    label: "Storage",
    description: "Server and active world disk usage",
    mandatory: false,
  },
  {
    key: "worldIcon",
    label: "World Icon",
    description: "Server world thumbnail in the card header",
    mandatory: false,
  },
  {
    key: "quickActions",
    label: "Quick Actions",
    description: "Start, stop, restart, update, and command buttons",
    mandatory: false,
  },
];

export const OPTIONAL_SERVER_CARD_FIELD_KEYS = SERVER_CARD_FIELD_ITEMS.filter(
  (item) => !item.mandatory,
).map((item) => item.key);

export const DEFAULT_SERVER_CARD_FIELDS = Object.freeze({
  version: true,
  port: true,
  lastPlayer: true,
  storage: true,
  worldIcon: true,
  quickActions: true,
});

export function normalizeServerCardFields(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ...DEFAULT_SERVER_CARD_FIELDS };
  }
  const normalized = { ...DEFAULT_SERVER_CARD_FIELDS };
  for (const key of OPTIONAL_SERVER_CARD_FIELD_KEYS) {
    if (typeof value[key] === "boolean") {
      normalized[key] = value[key];
    }
  }
  return normalized;
}

export function validateServerCardFields(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const keys = Object.keys(value);
  return (
    keys.length === OPTIONAL_SERVER_CARD_FIELD_KEYS.length &&
    OPTIONAL_SERVER_CARD_FIELD_KEYS.every(
      (key) => Object.hasOwn(value, key) && typeof value[key] === "boolean",
    )
  );
}
