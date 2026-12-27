import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Columns2,
  FileText,
  Maximize2,
  Minimize2,
  Plus,
  Rows2,
  Server,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useAccess } from "../app/useAccess";
import { usePreference } from "../app/usePreference";
import { EmptyState } from "../components/ui";
import LogFileExplorer from "../components/LogFileExplorer";
import LoggingSettingsPanel from "../components/LoggingSettingsPanel";
import { useServer } from "../contexts/ServerContext";

const MAX_PANES = 6;
const DEFAULT_WORKSPACE = { layout: "single", panes: [] };

function paneKey(pane) {
  return pane.scope === "app" ? "app" : `server:${pane.serverName}`;
}

export default function Logs() {
  const { can } = useAccess();
  const { servers, selectedServer } = useServer();
  const [searchParams, setSearchParams] = useSearchParams();
  const [workspace, setWorkspace] = usePreference(
    "logsWorkspace",
    DEFAULT_WORKSPACE,
  );
  const [maximizedKey, setMaximizedKey] = useState(null);
  const [addChoice, setAddChoice] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);

  const canManageSettings = can("update_logging_config");

  const canAppLog =
    can("list_log_files", undefined, { query: { scope: "app" } }) ||
    can("get_log_history", undefined, { query: { topic: "app_log" } });

  const allowedServers = useMemo(
    () =>
      (Array.isArray(servers) ? servers : []).filter(
        (srv) =>
          can("list_log_files", srv.name, { query: { scope: "server" } }) ||
          can("get_log_history", srv.name, {
            query: { topic: `server_log:${srv.name}` },
          }),
      ),
    [servers, can],
  );

  const serverMap = useMemo(
    () => new Map(allowedServers.map((srv) => [srv.name, srv])),
    [allowedServers],
  );

  const availableSources = useMemo(() => {
    const items = [];
    if (canAppLog) {
      items.push({
        key: "app",
        scope: "app",
        serverName: null,
        label: "Application Log",
      });
    }
    for (const srv of allowedServers) {
      items.push({
        key: `server:${srv.name}`,
        scope: "server",
        serverName: srv.name,
        label: `Server: ${srv.name}`,
      });
    }
    return items;
  }, [canAppLog, allowedServers]);

  const savedPanes = useMemo(() => {
    const raw = Array.isArray(workspace?.panes) ? workspace.panes : [];
    const seen = new Set();
    return raw.filter((pane) => {
      const key = paneKey(pane);
      if (seen.has(key)) return false;
      if (pane.scope === "app" && !canAppLog) return false;
      if (pane.scope === "server" && !serverMap.has(pane.serverName))
        return false;
      seen.add(key);
      return true;
    });
  }, [workspace, canAppLog, serverMap]);

  const effectivePanes = useMemo(() => {
    if (savedPanes.length > 0) return savedPanes;
    if (canAppLog) return [{ scope: "app", serverName: null }];
    if (selectedServer && serverMap.has(selectedServer)) {
      return [{ scope: "server", serverName: selectedServer }];
    }
    if (allowedServers.length > 0) {
      return [{ scope: "server", serverName: allowedServers[0].name }];
    }
    return [];
  }, [savedPanes, canAppLog, selectedServer, serverMap, allowedServers]);

  // Honor deep-link query params (?source=app or ?server=<name>)
  useEffect(() => {
    const requestedServer = searchParams.get("server");
    const requestedSource = searchParams.get("source");
    let target = null;
    if (requestedServer && serverMap.has(requestedServer)) {
      target = { scope: "server", serverName: requestedServer };
    } else if (requestedSource === "app" && canAppLog) {
      target = { scope: "app", serverName: null };
    }
    if (!target) return;

    const targetKey = paneKey(target);
    const exists = effectivePanes.some((p) => paneKey(p) === targetKey);
    if (!exists) {
      const nextPanes = [...effectivePanes, target].slice(-MAX_PANES);
      setWorkspace({
        layout: nextPanes.length > 1 ? "grid" : workspace?.layout || "single",
        panes: nextPanes,
      });
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("server");
        next.delete("source");
        return next;
      },
      { replace: true },
    );
  }, [
    searchParams,
    setSearchParams,
    serverMap,
    canAppLog,
    effectivePanes,
    workspace,
    setWorkspace,
  ]);

  const openKeys = useMemo(
    () => new Set(effectivePanes.map(paneKey)),
    [effectivePanes],
  );
  const addableSources = useMemo(
    () => availableSources.filter((src) => !openKeys.has(src.key)),
    [availableSources, openKeys],
  );

  const selectedAddKey =
    addChoice && addableSources.some((src) => src.key === addChoice)
      ? addChoice
      : (addableSources[0]?.key ?? "");

  const layout = workspace?.layout === "grid" ? "grid" : "single";

  const handleSetLayout = (nextLayout) => {
    setWorkspace({
      layout: nextLayout,
      panes: effectivePanes,
    });
  };

  const handleAddPane = (event) => {
    event.preventDefault();
    if (!selectedAddKey || effectivePanes.length >= MAX_PANES) return;
    const source = addableSources.find((src) => src.key === selectedAddKey);
    if (!source) return;
    const nextPanes = [
      ...effectivePanes,
      { scope: source.scope, serverName: source.serverName },
    ];
    setWorkspace({
      layout: nextPanes.length > 1 ? "grid" : layout,
      panes: nextPanes,
    });
    setAddChoice("");
  };

  const handleClosePane = (keyToRemove) => {
    const nextPanes = effectivePanes.filter(
      (pane) => paneKey(pane) !== keyToRemove,
    );
    if (maximizedKey === keyToRemove) setMaximizedKey(null);
    setWorkspace({
      layout,
      panes: nextPanes,
    });
  };

  const visiblePanes =
    maximizedKey && effectivePanes.some((p) => paneKey(p) === maximizedKey)
      ? effectivePanes.filter((p) => paneKey(p) === maximizedKey)
      : effectivePanes;

  return (
    <div className="container logs-workspace">
      <div className="logs-workspace-header">
        <div>
          <h1>Logs Workspace</h1>
        </div>

        <div className="logs-workspace-controls">
          {addableSources.length > 0 && effectivePanes.length < MAX_PANES && (
            <form
              className="logs-add-pane-form"
              onSubmit={handleAddPane}
              aria-label="Add log pane"
            >
              <select
                className="form-input"
                aria-label="Select log source to add"
                value={selectedAddKey}
                onChange={(e) => setAddChoice(e.target.value)}
              >
                {addableSources.map((src) => (
                  <option key={src.key} value={src.key}>
                    {src.label}
                  </option>
                ))}
              </select>
              <button type="submit" className="action-button primary">
                <Plus size={15} aria-hidden="true" />
                Add pane
              </button>
            </form>
          )}

          {effectivePanes.length > 1 && !maximizedKey && (
            <div
              className="log-mode-toggle"
              role="group"
              aria-label="Workspace layout"
            >
              <button
                type="button"
                className={layout === "single" ? "active" : ""}
                aria-pressed={layout === "single"}
                aria-label="Single column layout"
                onClick={() => handleSetLayout("single")}
                title="Single column layout"
              >
                <Rows2 size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={layout === "grid" ? "active" : ""}
                aria-pressed={layout === "grid"}
                aria-label="Side-by-side grid layout"
                onClick={() => handleSetLayout("grid")}
                title="Side-by-side grid layout"
              >
                <Columns2 size={15} aria-hidden="true" />
              </button>
            </div>
          )}
          {canManageSettings && (
            <button
              type="button"
              className="action-button secondary"
              aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen((open) => !open)}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              Settings
            </button>
          )}
        </div>
      </div>

      {settingsOpen && canManageSettings && (
        <div className="logs-settings-panel-wrap">
          <LoggingSettingsPanel />
        </div>
      )}

      {visiblePanes.length === 0 ? (
        <EmptyState
          icon={<FileText size={22} />}
          title={
            availableSources.length === 0
              ? "No accessible application or server log sources are available."
              : "No log panes open."
          }
          description={
            availableSources.length === 0
              ? undefined
              : "Choose a source above and click Add pane."
          }
        />
      ) : (
        <div
          className={`logs-pane-grid ${
            layout === "grid" && visiblePanes.length > 1 ? "layout-grid" : ""
          }`}
        >
          {visiblePanes.map((pane) => {
            const key = paneKey(pane);
            const isApp = pane.scope === "app";
            const serverInfo = isApp ? null : serverMap.get(pane.serverName);
            const isMaximized = maximizedKey === key;
            const title = isApp
              ? "Application Log"
              : `Server: ${pane.serverName}`;

            return (
              <section
                key={key}
                className={`logs-pane-card ${isMaximized ? "maximized" : ""}`}
                aria-label={title}
              >
                <header className="logs-pane-header">
                  <div className="logs-pane-title">
                    {isApp ? (
                      <FileText size={16} aria-hidden="true" />
                    ) : (
                      <Server size={16} aria-hidden="true" />
                    )}
                    <h2>{title}</h2>
                    {serverInfo?.status && (
                      <span
                        className={`status-indicator ${
                          serverInfo.status === "running"
                            ? "status-running"
                            : serverInfo.status === "starting"
                              ? "status-starting"
                              : "status-stopped"
                        }`}
                      >
                        {serverInfo.status.toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="logs-pane-actions">
                    {effectivePanes.length > 1 && (
                      <button
                        type="button"
                        className="action-button secondary"
                        onClick={() =>
                          setMaximizedKey(isMaximized ? null : key)
                        }
                        aria-label={
                          isMaximized ? `Restore ${title}` : `Maximize ${title}`
                        }
                        title={isMaximized ? "Restore pane" : "Maximize pane"}
                      >
                        {isMaximized ? (
                          <Minimize2 size={14} aria-hidden="true" />
                        ) : (
                          <Maximize2 size={14} aria-hidden="true" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      className="action-button secondary"
                      onClick={() => handleClosePane(key)}
                      aria-label={`Close ${title}`}
                      title="Close pane"
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>
                </header>
                <div className="logs-pane-body">
                  <LogFileExplorer
                    scope={pane.scope}
                    serverName={pane.serverName}
                    topic={isApp ? "app_log" : `server_log:${pane.serverName}`}
                    label={`${title} output`}
                    emptyMessage={
                      isApp
                        ? "Waiting for application logs..."
                        : `Waiting for ${pane.serverName} logs...`
                    }
                    structuredDefault
                    showSettings={false}
                    style={{
                      height: "100%",
                      minHeight: "280px",
                      fontSize: "var(--bsm-small-size)",
                    }}
                  />
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
