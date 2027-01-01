import { validMetricUnits } from "../utils/metricUnits";
import { normalizeAppearance } from "../utils/theme";
import { validatePalette } from "../utils/palettes";
import { validateServerCardFields } from "../utils/serverCardFields";

export const preferenceDefinitions = {
  runtimeDiagnostics: {
    version: 1,
    validate: (value) =>
      value &&
      typeof value.recording === "boolean" &&
      typeof value.persist === "boolean" &&
      Object.keys(value).every((key) => ["recording", "persist"].includes(key)),
  },
  timeDisplay: {
    version: 1,
    validate: (value) => ["application", "local", "utc"].includes(value),
  },
  draftRecovery: {
    version: 1,
    validate: (value) => typeof value === "boolean",
  },
  selectedServer: {
    version: 1,
    validate: (value) => typeof value === "string" && value.length > 0,
  },
  sidebarCollapsed: {
    version: 1,
    validate: (value) => typeof value === "boolean",
  },
  metricUnits: { version: 1, validate: validMetricUnits },
  appearance: {
    version: 1,
    validate: (value) => {
      if (!value || typeof value !== "object" || Array.isArray(value))
        return false;
      const normalized = normalizeAppearance(value);
      const keys = Object.keys(normalized);
      return (
        Object.keys(value).length === keys.length &&
        keys.every(
          (key) => Object.hasOwn(value, key) && value[key] === normalized[key],
        )
      );
    },
  },
  palettes: {
    version: 1,
    validate: (value) => {
      try {
        return (
          Array.isArray(value?.palettes) &&
          value.palettes.length <= 30 &&
          value.palettes.every((palette) => Boolean(validatePalette(palette)))
        );
      } catch {
        return false;
      }
    },
  },
  overviewLayout: {
    version: 1,
    validate: (value) => ["grid", "compact", "list"].includes(value),
  },
  serverSort: {
    version: 1,
    validate: (value) =>
      ["name", "status", "version", "players"].includes(value?.key) &&
      ["asc", "desc"].includes(value?.direction),
  },
  serverCardFields: {
    version: 1,
    validate: validateServerCardFields,
  },
  logsWorkspace: {
    version: 1,
    validate: (value) =>
      Boolean(value) &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      ["single", "grid"].includes(value.layout) &&
      Array.isArray(value.panes) &&
      value.panes.length <= 6 &&
      value.panes.every(
        (pane) =>
          pane &&
          typeof pane === "object" &&
          ((pane.scope === "app" && pane.serverName === null) ||
            (pane.scope === "server" &&
              typeof pane.serverName === "string" &&
              pane.serverName.length > 0 &&
              pane.serverName.length <= 128)),
      ),
  },
};
export const legacyPreferenceKeys = {
  sidebarCollapsed: "sidebarCollapsed",
  appearance: "bsm.appearance.v4",
  palettes: "bsm.palettes.v4",
  overviewLayout: "bsm.overview-layout.v1",
  serverSort: "bsm.fleet-sort.v4",
};
