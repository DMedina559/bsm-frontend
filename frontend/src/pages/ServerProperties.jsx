import DraftConflictNotice from "../components/DraftConflictNotice";
import { callOperation } from "../api/operations";
import { useEditableDraft } from "../app/useEditableDraft";
import QueryStatus from "../components/QueryStatus";
import { queryKeys } from "../app/queryKeys";
import { useResourceQuery, useResourceMutation } from "../app/resourceQueries";
import Modal from "../components/Modal";
import PacketLimitConfigEditor from "../components/PacketLimitConfigEditor";
import { StickySaveBar, TabPanel, Tabs, ToggleSwitch } from "../components/ui";
import EmptyServerState from "../components/EmptyServerState";
import React, { useMemo, useState } from "react";
import { useServer } from "../contexts/ServerContext";
import { useToast } from "../contexts/ToastContext";

import {
  Save,
  RefreshCw,
  ArrowRight,
  Search,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileText,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { Light as SyntaxHighlighter } from "react-syntax-highlighter";
import propertiesLang from "react-syntax-highlighter/dist/esm/languages/hljs/properties";
import atomOneDark from "react-syntax-highlighter/dist/esm/styles/hljs/atom-one-dark";
import "../styles/server-forms.css";
SyntaxHighlighter.registerLanguage("properties", propertiesLang);

// Categorize common properties for better organization
const PROPERTY_GROUPS = {
  Basic: [
    "server-name",
    "gamemode",
    "difficulty",
    "allow-cheats",
    "max-players",
    "online-mode",
    "allow-list",
    "level-name",
  ],
  World: [
    "level-seed",
    "default-player-permission-level",
    "texturepack-required",
    "view-distance",
    "tick-distance",
    "persistent-ticking-area-max-count",
    "persistent-ticking-area-max-chunks",
    "transient-ticking-area-max-chunks",
    "client-side-chunk-generation-enabled",
    "server-build-radius-ratio",
    "disable-player-interaction",
  ],
  Network: [
    "server-port",
    "server-udp-ports",
    "server-ip",
    "server-public-ip",
    "enable-lan-visibility",
    "enable-packet-rate-limiter",
    "transport",
    "compression-threshold",
    "compression-algorithm",
    "block-network-ids-are-hashes",
  ],
  "Anti-Cheat & Authority": [
    "server-authoritative-movement-strict",
    "server-authoritative-dismount-strict",
    "server-authoritative-entity-interactions-strict",
    "server-authoritative-block-breaking",
    "server-authoritative-block-breaking-pick-range-scalar",
    "server-authoritative-entity-attack-request-validation",
    "server-authoritative-entity-attack-range-validation",
    "server-authoritative-entity-attack-range-tolerance",
    "player-position-acceptance-threshold",
    "player-movement-action-direction-threshold",
  ],
  Advanced: [
    "content-log-file-enabled",
    "content-log-console-output-enabled",
    "content-log-level",
    "max-threads",
    "player-idle-timeout",
    "force-gamemode",
    "chat-restriction",
    "disable-persona",
    "disable-custom-skins",
    "disable-client-vibrant-visuals",
    "allow-outbound-script-debugging",
    "allow-inbound-script-debugging",
    "force-inbound-debug-port",
    "script-debugger-listen-address",
    "script-debugger-auto-attach",
    "script-debugger-auto-attach-connect-address",
    "script-debugger-auto-attach-timeout",
    "script-debugger-passcode",
    "script-watchdog-enable",
    "script-watchdog-enable-exception-handling",
    "script-watchdog-enable-shutdown",
    "script-watchdog-hang-exception",
    "script-watchdog-hang-threshold",
    "script-watchdog-spike-threshold",
    "script-watchdog-slow-threshold",
    "script-watchdog-memory-warning",
    "script-watchdog-memory-limit",
    "diagnostics-capture-auto-start",
    "diagnostics-capture-max-files",
    "diagnostics-capture-max-file-size",
    "sentry-rate-limit-window",
    "sentry-max-events-per-window",
    "server-performance-warning-threshold-ms",
    "server-performance-warning-cooldown-minutes",
    "enable-profiler",
    "enable-editor-network-metrics",
    "convert-world-to-editor-project",
    "allow-player-joining",
  ],
};
const EMPTY_PROPERTIES = [];
const BOOLEAN_PROPERTIES = new Set([
  "allow-cheats",
  "online-mode",
  "allow-list",
  "enable-packet-rate-limiter",
  "texturepack-required",
  "content-log-file-enabled",
  "content-log-console-output-enabled",
  "force-gamemode",
  "enable-lan-visibility",
  "server-authoritative-movement-strict",
  "server-authoritative-dismount-strict",
  "server-authoritative-entity-interactions-strict",
  "server-authoritative-block-breaking",
  "disable-player-interaction",
  "client-side-chunk-generation-enabled",
  "block-network-ids-are-hashes",
  "disable-persona",
  "disable-custom-skins",
  "disable-client-vibrant-visuals",
  "allow-outbound-script-debugging",
  "allow-inbound-script-debugging",
  "script-watchdog-enable",
  "script-watchdog-enable-exception-handling",
  "script-watchdog-enable-shutdown",
  "script-watchdog-hang-exception",
  "diagnostics-capture-auto-start",
  "enable-profiler",
  "enable-editor-network-metrics",
  "convert-world-to-editor-project",
  "allow-player-joining",
]);
const ENUM_OPTIONS = {
  transport: ["raknet", "nethernet"],
  "content-log-level": ["error", "warning", "info", "verbose"],
  "compression-algorithm": ["zlib", "snappy"],
  "chat-restriction": ["None", "Dropped", "Disabled"],
  "script-debugger-auto-attach": ["disabled", "connect", "listen"],
  gamemode: ["survival", "creative", "adventure"],
  difficulty: ["peaceful", "easy", "normal", "hard"],
  "default-player-permission-level": ["visitor", "member", "operator"],
  "server-authoritative-entity-attack-request-validation": [
    "disabled",
    "observe",
    "enforce",
  ],
  "server-authoritative-entity-attack-range-validation": [
    "disabled",
    "observe",
    "enforce",
  ],
};

const COMMENTED_PROPERTY_RE = /^#\s?([a-z][a-z0-9-]*)=(.*)$/;

const PROPERTY_HINTS = {
  "server-port":
    "NetherNet HTTP/TCP signaling port (dual-stack IPv4/IPv6, default 19132). Also used as the default UDP gameplay port when server-udp-ports is empty.",
  "server-udp-ports":
    "WebRTC UDP gameplay port(s): <port>, <start>-<end>, <public>:<local>, or <pub_start>-<pub_end>:<loc_start>-<loc_end>. Must not overlap other servers on the same host.",
  "server-ip":
    "Local bind address for HTTP/TCP signaling only (IPv4, IPv6, or empty for all interfaces). Does not isolate UDP ports between servers.",
  "server-public-ip":
    "Public or LAN IPv4/IPv6 address advertised to clients behind NAT or Docker bridge networking (leave empty to advertise host addresses).",
};

const IPV4_RE =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const IPV6_CHARS_RE = /^[0-9a-fA-F:.]+$/;

function isValidIpv6(candidate) {
  if (!candidate.includes(":") || !IPV6_CHARS_RE.test(candidate)) return false;
  if (candidate.split("::").length > 2) return false;
  const segments = candidate.split(":").filter((seg) => seg !== "");
  if (segments.length > 8) return false;
  return segments.every(
    (seg) => /^[0-9a-fA-F]{1,4}$/.test(seg) || IPV4_RE.test(seg),
  );
}

function parseUdpPortSpan(spec) {
  const parts = spec.split("-");
  if (parts.length === 1) {
    if (!/^\d+$/.test(parts[0])) {
      return { error: "Port must be an integer between 1 and 65535." };
    }
    const port = Number(parts[0]);
    if (port < 1 || port > 65535) {
      return { error: "Port must be between 1 and 65535." };
    }
    return { start: port, end: port };
  }
  if (parts.length === 2) {
    if (!/^\d+$/.test(parts[0]) || !/^\d+$/.test(parts[1])) {
      return {
        error: "Port range endpoints must be integers between 1 and 65535.",
      };
    }
    const start = Number(parts[0]);
    const end = Number(parts[1]);
    if (start < 1 || start > 65535 || end < 1 || end > 65535) {
      return { error: "Port range endpoints must be between 1 and 65535." };
    }
    if (start > end) {
      return { error: "Port range start must be less than or equal to end." };
    }
    return { start, end };
  }
  return { error: "Expected a port number or start-end range." };
}

function validateNetworkProperty(key, value) {
  const cleaned = String(value ?? "").trim();
  if (key === "server-port") {
    if (!/^\d+$/.test(cleaned)) {
      return "Must be a TCP port number between 1 and 65535.";
    }
    const port = Number(cleaned);
    if (port < 1 || port > 65535) {
      return "Must be a TCP port number between 1 and 65535.";
    }
    return null;
  }
  if (key === "server-udp-ports") {
    if (!cleaned) return null;
    if (cleaned.includes(":")) {
      const sides = cleaned.split(":");
      if (sides.length !== 2 || !sides[0] || !sides[1]) {
        return "Use <port>, <start>-<end>, <public>:<local>, or <pub_start>-<pub_end>:<loc_start>-<loc_end>.";
      }
      const pub = parseUdpPortSpan(sides[0]);
      if (pub.error) return pub.error;
      const loc = parseUdpPortSpan(sides[1]);
      if (loc.error) return loc.error;
      if (pub.end - pub.start !== loc.end - loc.start) {
        return "Public and local port ranges must contain the same number of ports.";
      }
      return null;
    }
    const single = parseUdpPortSpan(cleaned);
    return single.error ?? null;
  }
  if (key === "server-ip" || key === "server-public-ip") {
    if (!cleaned) return null;
    const bracketed = cleaned.startsWith("[") && cleaned.endsWith("]");
    const candidate = bracketed ? cleaned.slice(1, -1) : cleaned;
    if (bracketed) {
      return isValidIpv6(candidate)
        ? null
        : "Bracketed notation is only valid for IPv6 addresses.";
    }
    if (IPV4_RE.test(candidate) || isValidIpv6(candidate)) return null;
    return "Must be a valid IPv4 or IPv6 address (no port or hostname), or empty.";
  }
  return null;
}

function parseCommentedProperties(rawContent, activeKeys) {
  if (!rawContent) return [];
  const seen = new Set(activeKeys);
  const found = [];
  for (const line of rawContent.split(/\r?\n/)) {
    const match = COMMENTED_PROPERTY_RE.exec(line.trim());
    if (!match) continue;
    const key = match[1];
    const value = match[2].trim();
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ key, value, hidden: true });
  }
  return found.sort((a, b) => a.key.localeCompare(b.key));
}
const ServerProperties = () => {
  const { selectedServer } = useServer();
  const resourceQuery = useResourceQuery("properties", selectedServer);
  const draftData = useMemo(
    () =>
      resourceQuery.data?.properties
        ? Object.entries(resourceQuery.data.properties)
            .map(([key, value]) => ({ key, value: String(value) }))
            .sort((a, b) => a.key.localeCompare(b.key))
        : undefined,
    [resourceQuery.data],
  );
  const draft = useEditableDraft(
    `server-properties:${selectedServer ?? ""}`,
    draftData,
    EMPTY_PROPERTIES,
  );
  const {
    value: properties,
    setValue: setProperties,
    savedSnapshot,
    markSaved,
  } = draft;
  const loading = resourceQuery.isFetching;
  const loadError = Boolean(resourceQuery.error);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState("properties");
  const [showRawModal, setShowRawModal] = useState(false);
  const [showHiddenProperties, setShowHiddenProperties] = useState(false);
  const rawQuery = useResourceQuery("rawProperties", selectedServer, {
    enabled: showRawModal || showHiddenProperties,
  });
  const rawContent = rawQuery.data?.raw_content ?? "";
  const hiddenProperties = useMemo(() => {
    if (!showHiddenProperties || !rawContent) return EMPTY_PROPERTIES;
    return parseCommentedProperties(
      rawContent,
      properties.map((p) => p.key),
    );
  }, [showHiddenProperties, rawContent, properties]);
  const { addToast } = useToast();
  const write = useResourceMutation(
    ({ id, options }, { session }) =>
      callOperation(id, { ...options, session }),
    [queryKeys.serverProperties(selectedServer)],
  );
  /** @type {typeof callOperation} */
  const writeOperation = (id, ...args) =>
    write.mutateAsync({ id, options: args[0] });

  const saving = write.isPending;

  const location = useLocation();
  const navigate = useNavigate();
  const setupFlow = location.state?.setupFlow;

  // Custom Property State
  const [newPropKey, setNewPropKey] = useState("");
  const [newPropValue, setNewPropValue] = useState("");

  // Collapsible state for sections
  const [collapsedSections, setCollapsedSections] = useState({});

  const handleRefresh = async () => {
    const success = await draft.refresh(async () => {
      const result = await resourceQuery.refetch();
      return {
        ...result,
        data: result.data?.properties
          ? Object.entries(result.data.properties)
              .map(([key, value]) => ({ key, value: String(value) }))
              .sort((a, b) => a.key.localeCompare(b.key))
          : undefined,
      };
    });
    if (success) {
      addToast("Properties refreshed", "success");
    }
  };
  const validationErrors = useMemo(() => {
    const errors = {};
    for (const prop of properties) {
      const err = validateNetworkProperty(prop.key, prop.value);
      if (err) errors[prop.key] = err;
    }
    return errors;
  }, [properties]);
  const hasValidationErrors = Object.keys(validationErrors).length > 0;

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selectedServer) return;
    if (saving || loadError || draft.conflicted) return;
    if (hasValidationErrors) {
      addToast(
        "Fix validation errors in server properties before saving.",
        "error",
      );
      return;
    }

    const propsObj = properties.reduce((acc, curr) => {
      acc[curr.key] = curr.value;
      return acc;
    }, {});
    try {
      await writeOperation("set_properties", {
        path: { server_name: selectedServer },
        body: {
          properties: propsObj,
        },
      });
      markSaved(properties);
      addToast("Server properties saved successfully.", "success");
      if (setupFlow) {
        navigate("/access-control", {
          state: {
            setupFlow: true,
            tab: "allowlist",
          },
        });
      }
    } catch (error) {
      addToast(error.message || "Failed to save properties.", "error");
    }
  };
  const handleChange = (key, newValue) => {
    setProperties((prev) => {
      const exists = prev.some((p) => p.key === key);
      if (exists) {
        return prev.map((p) =>
          p.key === key
            ? {
                ...p,
                value: newValue,
              }
            : p,
        );
      }
      return [...prev, { key, value: newValue }].sort((a, b) =>
        a.key.localeCompare(b.key),
      );
    });
  };
  const toggleSection = (section) => {
    setCollapsedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };
  const handleAddCustomProperty = (e) => {
    e.preventDefault();
    if (!newPropKey.trim()) {
      addToast("Property key cannot be empty.", "error");
      return;
    }
    const exists = properties.some((p) => p.key === newPropKey.trim());
    if (exists) {
      addToast(`Property '${newPropKey}' already exists.`, "warning");
      return;
    }
    setProperties((prev) => [
      ...prev,
      {
        key: newPropKey.trim(),
        value: newPropValue,
      },
    ]);
    setNewPropKey("");
    setNewPropValue("");
    addToast(`Added property '${newPropKey}'. Click Save to apply.`, "info");
  };

  // Group properties based on PROPERTY_GROUPS and filter by searchTerm
  const groupedProperties = useMemo(() => {
    // Initialize groups defensively
    const groups = {
      Other: [],
    };
    Object.keys(PROPERTY_GROUPS).forEach((key) => {
      groups[key] = [];
    });
    const lowerSearch = searchTerm.toLowerCase();
    const visibleProperties = showHiddenProperties
      ? [...properties, ...hiddenProperties]
      : properties;
    visibleProperties.forEach((prop) => {
      if (!prop.key.toLowerCase().includes(lowerSearch)) return;
      let placed = false;
      for (const [groupName, keys] of Object.entries(PROPERTY_GROUPS)) {
        if (keys.includes(prop.key)) {
          if (!groups[groupName]) groups[groupName] = []; // Defensive init
          groups[groupName].push(prop);
          placed = true;
          break;
        }
      }
      if (!placed) {
        groups.Other.push(prop);
      }
    });
    return groups;
  }, [properties, hiddenProperties, showHiddenProperties, searchTerm]);
  const renderInput = (prop) => {
    const key = prop.key;
    const value = prop.value;

    // Determine field type based on key or value
    const isBoolean =
      BOOLEAN_PROPERTIES.has(key) || value === "true" || value === "false";
    if (isBoolean) {
      const isChecked = value === "true";
      return (
        <ToggleSwitch
          id={key}
          checked={isChecked}
          stateLabel={isChecked ? "Enabled" : "Disabled"}
          className="switch-wrapper-spaced"
          onChange={(checked) => handleChange(key, checked ? "true" : "false")}
        />
      );
    }
    if (Object.hasOwn(ENUM_OPTIONS, key)) {
      const options = ENUM_OPTIONS[key];
      const list =
        value !== "" && !options.includes(value)
          ? [value, ...options]
          : options;
      return (
        <select
          id={key}
          className="form-input"
          value={value}
          onChange={(e) => handleChange(key, e.target.value)}
        >
          {list.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      );
    }

    // Default text input
    const error = !prop.hidden ? validationErrors[key] : null;
    return (
      <input
        type="text"
        id={key}
        className={`form-input${error ? " is-invalid" : ""}`}
        aria-invalid={error ? "true" : undefined}
        value={value}
        onChange={(e) => handleChange(key, e.target.value)}
      />
    );
  };
  if (!selectedServer) {
    return (
      <EmptyServerState message="Please select a server to configure properties." />
    );
  }
  return (
    <div className="container">
      <QueryStatus query={resourceQuery} />
      <DraftConflictNotice draft={draft} />
      <div className="header">
        <h1>Server Properties: {selectedServer}</h1>
        <div className="header-actions">
          {!setupFlow && (
            <button
              className="action-button secondary"
              onClick={handleRefresh}
              disabled={loading || saving}
              title="Reload properties"
              type="button"
            >
              <RefreshCw
                size={16}
                aria-hidden="true"
                className={loading ? "spin" : ""}
              />
              Refresh
            </button>
          )}
          <button
            className="action-button secondary"
            onClick={() => setShowRawModal(true)}
            title="View Properties File"
            type="button"
          >
            <FileText size={16} aria-hidden="true" />
            View File
          </button>
          <button
            className="action-button"
            form="server-properties-form"
            disabled={loading || saving || loadError || draft.conflicted}
            type="submit"
          >
            {setupFlow ? (
              <>
                Save & Continue
                <ArrowRight size={16} aria-hidden="true" />
              </>
            ) : (
              <>
                <Save size={16} aria-hidden="true" />
                Save Changes
              </>
            )}
          </button>
        </div>
      </div>

      {setupFlow && (
        <div className="message-box message-info server-setup-banner">
          <strong>Setup Wizard (Step 1/5):</strong> Configure your server
          properties below.
        </div>
      )}

      {!setupFlow && (
        <Tabs
          idPrefix="server-properties"
          ariaLabel="Server configuration files"
          activeTab={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: "properties", label: "server.properties" },
            { id: "packet-limits", label: "Packet Rate Limiter" },
          ]}
        />
      )}

      {!setupFlow && (
        <TabPanel
          id="packet-limits"
          idPrefix="server-properties"
          active={activeTab === "packet-limits"}
        >
          <PacketLimitConfigEditor serverName={selectedServer} />
        </TabPanel>
      )}

      {(setupFlow || activeTab === "properties") && (
        <div
          id={setupFlow ? undefined : "server-properties-panel-properties"}
          role={setupFlow ? undefined : "tabpanel"}
          aria-labelledby={
            setupFlow ? undefined : "server-properties-tab-properties"
          }
        >
          {savedSnapshot !== null &&
            savedSnapshot !== JSON.stringify(properties) && (
              <p className="save-state" role="status">
                Unsaved changes
              </p>
            )}
          {/* Search Bar & Section Collapse Controls */}
          <div className="properties-search-row">
            <div className="properties-search-bar">
              <Search
                size={18}
                className="properties-search-icon"
                aria-hidden="true"
              />
              <input
                type="text"
                placeholder="Filter properties..."
                aria-label="Filter server properties"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="form-input properties-search-input"
              />
            </div>
            <button
              type="button"
              className="action-button secondary"
              aria-pressed={showHiddenProperties}
              onClick={() => setShowHiddenProperties((prev) => !prev)}
              title="Show commented-out optional properties from server.properties"
            >
              {showHiddenProperties ? (
                <EyeOff size={16} aria-hidden="true" />
              ) : (
                <Eye size={16} aria-hidden="true" />
              )}
              {showHiddenProperties
                ? rawQuery.isFetching && !rawContent
                  ? "Loading hidden…"
                  : `Hide hidden (${hiddenProperties.length})`
                : "Show hidden properties"}
            </button>
            <button
              type="button"
              className="action-button secondary"
              onClick={() => {
                const groupNames = Object.keys(groupedProperties).filter(
                  (name) => groupedProperties[name].length > 0,
                );
                const allCollapsed = groupNames.every(
                  (name) => collapsedSections[name],
                );
                const next = {};
                for (const name of groupNames) next[name] = !allCollapsed;
                setCollapsedSections(next);
              }}
            >
              {Object.keys(groupedProperties)
                .filter((name) => groupedProperties[name].length > 0)
                .every((name) => collapsedSections[name])
                ? "Expand all"
                : "Collapse all"}
            </button>
          </div>

          {loading && properties.length === 0 ? (
            <div className="server-loading-state" role="status">
              <div className="spinner" aria-hidden="true" /> Loading properties…
            </div>
          ) : (
            <form
              id="server-properties-form"
              onSubmit={handleSave}
              className="form-group"
              aria-busy={saving}
            >
              <fieldset
                className="form-fields"
                disabled={loading || saving || loadError}
              >
                {Object.entries(groupedProperties).map(
                  ([groupName, groupProps]) => {
                    if (groupProps.length === 0) return null;
                    const isCollapsed = collapsedSections[groupName];
                    return (
                      <div key={groupName} className="property-section-card">
                        <button
                          type="button"
                          aria-expanded={!isCollapsed}
                          className={`property-section-toggle ${isCollapsed ? "is-collapsed" : ""}`.trim()}
                          onClick={() => toggleSection(groupName)}
                        >
                          <span>
                            {groupName} Properties ({groupProps.length})
                          </span>
                          {isCollapsed ? (
                            <ChevronDown size={18} aria-hidden="true" />
                          ) : (
                            <ChevronUp size={18} aria-hidden="true" />
                          )}
                        </button>

                        {!isCollapsed && (
                          <div className="property-section-grid">
                            {groupProps.map((prop) => (
                              <div
                                key={prop.key}
                                className={`property-field${prop.hidden ? " is-hidden-property" : ""}`}
                              >
                                <div className="property-label-row">
                                  <label
                                    htmlFor={prop.key}
                                    className="form-label"
                                    title={prop.key}
                                  >
                                    {prop.key.replace(/-/g, " ")}
                                  </label>
                                  {prop.hidden && (
                                    <span className="property-hidden-actions">
                                      <span className="property-hidden-badge">
                                        Commented
                                      </span>
                                      <button
                                        type="button"
                                        className="property-enable-button"
                                        onClick={() =>
                                          handleChange(prop.key, prop.value)
                                        }
                                        title={`Uncomment ${prop.key} with default value`}
                                      >
                                        Enable
                                      </button>
                                    </span>
                                  )}
                                </div>
                                {renderInput(prop)}
                                {!prop.hidden && validationErrors[prop.key] && (
                                  <span
                                    className="property-field-error"
                                    role="alert"
                                  >
                                    {validationErrors[prop.key]}
                                  </span>
                                )}
                                {PROPERTY_HINTS[prop.key] && (
                                  <span className="property-field-hint">
                                    {PROPERTY_HINTS[prop.key]}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  },
                )}

                {/* Custom Property Section */}
                <div className="property-section-card">
                  <div className="property-section-header">
                    Add Custom Property
                  </div>
                  <div className="property-custom-body">
                    <div className="custom-entry-row">
                      <div className="custom-entry-field">
                        <label
                          className="form-label"
                          htmlFor="serverproperties-field-1"
                        >
                          Property Key
                        </label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="e.g. max-threads"
                          value={newPropKey}
                          onChange={(e) => setNewPropKey(e.target.value)}
                          id="serverproperties-field-1"
                        />
                      </div>
                      <div className="custom-entry-field">
                        <label
                          className="form-label"
                          htmlFor="serverproperties-field-2"
                        >
                          Value
                        </label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Value"
                          value={newPropValue}
                          onChange={(e) => setNewPropValue(e.target.value)}
                          id="serverproperties-field-2"
                        />
                      </div>
                      <button
                        className="action-button secondary"
                        onClick={handleAddCustomProperty}
                        type="button"
                      >
                        Add Property
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bottom Save Button for convenience */}
                <div className="server-form-footer">
                  <button
                    type="button"
                    className="action-button secondary"
                    onClick={() => setShowRawModal(true)}
                    title="View Properties File"
                  >
                    <FileText size={16} aria-hidden="true" />
                    View File
                  </button>
                  <button
                    type="submit"
                    className="action-button"
                    disabled={
                      loading || saving || loadError || draft.conflicted
                    }
                  >
                    {setupFlow ? (
                      <>
                        Save & Continue
                        <ArrowRight size={16} aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        <Save size={16} aria-hidden="true" />
                        {saving ? "Saving…" : "Save Changes"}
                      </>
                    )}
                  </button>
                </div>
              </fieldset>
            </form>
          )}
          <StickySaveBar
            dirty={
              savedSnapshot !== null &&
              savedSnapshot !== JSON.stringify(properties)
            }
            saving={saving}
            disabled={loading || loadError || draft.conflicted}
            formId="server-properties-form"
            saveLabel={setupFlow ? "Save & Continue" : "Save Changes"}
            onDiscard={handleRefresh}
          />
        </div>
      )}

      {/* Raw Content Modal */}
      {showRawModal && (
        <Modal
          title={
            <>
              <FileText size={20} aria-hidden="true" />
              Raw server.properties
            </>
          }
          onClose={() => setShowRawModal(false)}
          closeDisabled={saving}
          className="addon-dialog"
        >
          <div className="raw-modal-body">
            <QueryStatus query={rawQuery} />
            {rawQuery.isPending ? (
              <p role="status">Loading raw properties…</p>
            ) : rawContent ? (
              <SyntaxHighlighter
                language="properties"
                style={atomOneDark}
                customStyle={{
                  background: "rgba(0, 0, 0, 0.3)",
                  padding: "calc(15px * var(--bsm-spacing-scale))",
                  borderRadius: "5px",
                  border: "1px solid rgba(255, 255, 255, 0.1)",
                  margin: 0,
                  fontSize: "0.95em",
                  lineHeight: "1.5",
                }}
                wrapLines={true}
                wrapLongLines={true}
              >
                {rawContent}
              </SyntaxHighlighter>
            ) : (
              <div className="empty-state-box">No raw content available.</div>
            )}
          </div>
          <div className="raw-modal-footer">
            <button
              className="action-button secondary"
              onClick={() => setShowRawModal(false)}
              type="button"
            >
              Close
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
};
export default ServerProperties;
