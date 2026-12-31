import { useAccess } from "../app/useAccess";
import { useStableCallback } from "../app/useStableCallback";
import { callOperation } from "../api/operations";
import { useResourceMutation, useResourceQuery } from "../app/resourceQueries";
import { queryKeys } from "../app/queryKeys";
import { usePreference } from "../app/usePreference";
import "./Overview.css";
import ApplicationHealth from "../components/metrics/ApplicationHealth";
import ApplicationMetricsSummary from "../components/metrics/ApplicationMetricsSummary";
import OverviewStorageSummary from "../components/metrics/OverviewStorageSummary";
import { ConnectedServerCard as ServerCard } from "../components/server/ServerCard";
import UnmanagedProcessAlert from "../components/server/UnmanagedProcessAlert";
import OverviewFleetMetrics from "./OverviewFleetMetrics";
import { useDialog } from "../contexts/DialogContext";
import React, { useEffect, useRef, useState } from "react";
import { useServer } from "../contexts/ServerContext";
import { useToast } from "../contexts/ToastContext";
import { getApiProxyBasePath } from "../utils/basePath";
import { useWebSocket } from "../contexts/WebSocketContext";
import { Link, useNavigate } from "react-router-dom";

import { logger } from "../utils/logger";
import { sortServers, SERVER_SORTS } from "../utils/serverSort";
import {
  DEFAULT_SERVER_CARD_FIELDS,
  SERVER_CARD_FIELD_ITEMS,
  normalizeServerCardFields,
} from "../utils/serverCardFields";
import {
  Activity,
  RefreshCw,
  LayoutGrid,
  List,
  Grid2X2,
  Server,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import { CardGridSkeleton, EmptyState } from "../components/ui";
const LAYOUTS = [
  { id: "grid", label: "Grid", Icon: LayoutGrid },
  { id: "compact", label: "Compact", Icon: Grid2X2 },
  { id: "list", label: "List", Icon: List },
];

const Overview = () => {
  const { can } = useAccess();
  const { confirmAction, promptAction } = useDialog();
  const {
    servers,
    setSelectedServer,
    refreshServers,
    loading,
    error,
    offlineSnapshot,
  } = useServer();
  const { addToast } = useToast();
  const { isConnected, reconnect } = useWebSocket();
  const navigate = useNavigate();
  const [refreshing, setRefreshing] = useState(false);
  const [refreshingStorage, setRefreshingStorage] = useState(false);
  const [refreshedStorage, setRefreshedStorage] = useState(null);
  const storageQuery = useResourceQuery("applicationStorage", undefined, {
    enabled: can("get_application_storage"),
    retry: false,
  });
  const storageData = refreshedStorage ?? storageQuery.data ?? null;
  const storageByServer = new Map(
    (storageData?.servers ?? []).map((item) => [item.server_name, item]),
  );
  const handleRefreshStorage = useStableCallback(async () => {
    setRefreshingStorage(true);
    try {
      const next = await callOperation("get_application_storage", {
        query: { refresh: true },
      });
      if (next) setRefreshedStorage(next);
    } catch (err) {
      addToast(err.message || "Failed to refresh storage usage.", "error");
    } finally {
      setRefreshingStorage(false);
    }
  });
  const [layout, updateLayout] = usePreference("overviewLayout", "grid");
  const [sort, setSort] = usePreference("serverSort", {
    key: "name",
    direction: "asc",
  });
  const [rawCardFields, setCardFields] = usePreference(
    "serverCardFields",
    DEFAULT_SERVER_CARD_FIELDS,
  );
  const cardFields = normalizeServerCardFields(rawCardFields);
  const [showCardFieldsMenu, setShowCardFieldsMenu] = useState(false);
  const cardFieldsMenuRef = useRef(null);
  const sortedServers = sortServers(servers, sort.key, sort.direction);
  const unmanagedServers = sortedServers.filter(
    (server) => server.unmanaged === true,
  );
  const updateSort = (patch) => setSort({ ...sort, ...patch });
  const toggleCardField = (key) =>
    setCardFields({ ...cardFields, [key]: !cardFields[key] });

  useEffect(() => {
    if (!showCardFieldsMenu) return undefined;
    const handlePointerDown = (event) => {
      if (
        cardFieldsMenuRef.current &&
        !cardFieldsMenuRef.current.contains(event.target)
      ) {
        setShowCardFieldsMenu(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setShowCardFieldsMenu(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showCardFieldsMenu]);

  const write = useResourceMutation(
    ({ id, options }, { session }) =>
      callOperation(id, { ...options, session }),
    [queryKeys.servers()],
  );
  /** @type {typeof callOperation} */
  const writeOperation = (id, ...args) =>
    write.mutateAsync({ id, options: args[0] });
  const isServerPending = (name) =>
    write.pendingVariables.some(
      (variables) => variables?.options?.path?.server_name === name,
    );

  const handleServerClick = useStableCallback(
    async (serverName, path = "/monitor") => {
      if ((await setSelectedServer(serverName)) !== false) navigate(path);
    },
  );
  const handleRefresh = useStableCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    logger.debug("[Overview] Manually refreshing server list");
    addToast("Refreshing server list...", "info");
    try {
      const refreshed = await refreshServers();
      if (refreshed === false)
        throw new Error("Server list could not be refreshed.");
      addToast("Server list refreshed.", "success");
    } catch (error) {
      logger.error("[Overview] Failed to refresh server list", {
        error,
      });
      addToast("Failed to refresh server list.", "error");
    } finally {
      setRefreshing(false);
    }
  });
  const handleAction = useStableCallback(
    /** @param {import("react").MouseEvent} e @param {string} serverName @param {"start" | "stop" | "restart"} action */ async (
      e,
      serverName,
      action,
    ) => {
      // Prevent click from bubbling up to the card click handler
      e.stopPropagation();

      // Trigger WS reconnect if disconnected, regardless of action outcome
      if (!isConnected) {
        reconnect();
      }
      if (isServerPending(serverName)) return;
      logger.info("[Overview] Sending server action", {
        server: serverName,
        action,
      });
      addToast(`Requesting ${action} for ${serverName}...`, "info");
      try {
        const response = await writeOperation(
          /** @type {const} */ ({
            start: "start_server",
            stop: "stop_server",
            restart: "restart_server",
          })[action],
          { path: { server_name: serverName } },
        );
        addToast(
          response?.message || `Server action completed for ${serverName}.`,
          "success",
        );
      } catch (error) {
        logger.error("[Overview] Failed to send server action", {
          error,
          server: serverName,
          action,
        });
        addToast(error.message || `Failed to ${action} server.`, "error");
      }
    },
  );
  const handleUpdate = useStableCallback(async (e, serverName) => {
    e.stopPropagation();

    // Trigger WS reconnect if disconnected
    if (!isConnected) {
      reconnect();
    }
    if (
      !(await confirmAction({
        title: `Update ${serverName}`,
        message: `Are you sure you want to update ${serverName}? The server will stop if running.`,
        confirmLabel: "Update server",
      }))
    )
      return;
    logger.info("[Overview] Initiating server update", {
      server: serverName,
    });
    addToast(`Updating ${serverName}...`, "info");
    try {
      await writeOperation("update_server", {
        path: { server_name: serverName },
      });
      addToast(`Update initiated for ${serverName}.`, "success");
    } catch (error) {
      logger.error("[Overview] Failed to initiate update", {
        error,
        server: serverName,
      });
      addToast(error.message || `Failed to update ${serverName}.`, "error");
    }
  });
  const handleSendCommand = useStableCallback(async (e, serverName) => {
    e.stopPropagation();
    e.preventDefault();

    // Trigger WS reconnect if disconnected
    if (!isConnected) {
      reconnect();
    }
    const command = await promptAction(
      `Enter command to send to ${serverName}:`,
    );
    if (!command) return;
    logger.info("[Overview] Sending console command", {
      server: serverName,
      command,
    });
    try {
      await writeOperation("send_command", {
        path: { server_name: serverName },
        body: {
          command,
        },
      });
      addToast(`Command sent to ${serverName}.`, "success");
    } catch (error) {
      logger.error("[Overview] Failed to send console command", {
        error,
        server: serverName,
        command,
      });
      addToast(
        error.message || `Failed to send command to ${serverName}.`,
        "error",
      );
    }
  });
  const handleStopUnmanaged = useStableCallback(async (serverName) => {
    if (!isConnected) {
      reconnect();
    }
    if (isServerPending(serverName)) return;
    if (
      !(await confirmAction({
        title: `Stop unmanaged process for ${serverName}`,
        message: `Terminate the external Bedrock process for ${serverName}? Because BSM has no stdin control channel, it will signal the OS process to stop. If another service or supervisor started it, disable it there first so it does not respawn.`,
        confirmLabel: "Stop process",
        danger: true,
      }))
    ) {
      return;
    }
    addToast(`Stopping unmanaged process for ${serverName}...`, "info");
    try {
      const response = await writeOperation("stop_server", {
        path: { server_name: serverName },
      });
      addToast(
        response?.message || `Stopped unmanaged process for ${serverName}.`,
        "success",
      );
    } catch (error) {
      logger.error("[Overview] Failed to stop unmanaged process", {
        error,
        server: serverName,
      });
      addToast(
        error.message || `Failed to stop unmanaged process for ${serverName}.`,
        "error",
      );
    }
  });
  const handleRestartUnmanaged = useStableCallback(async (serverName) => {
    if (!isConnected) {
      reconnect();
    }
    if (isServerPending(serverName)) return;
    if (
      !(await confirmAction({
        title: `Restart ${serverName} under BSM`,
        message: `Stop the unmanaged process for ${serverName} and start a fresh BSM-managed instance? This restores console commands, live backups, ban enforcement, player tracking, and live logs.`,
        confirmLabel: "Restart under BSM",
        danger: true,
      }))
    ) {
      return;
    }
    addToast(`Restarting ${serverName} under BSM management...`, "info");
    try {
      const response = await writeOperation("restart_server", {
        path: { server_name: serverName },
      });
      addToast(
        response?.message || `${serverName} restarted under BSM management.`,
        "success",
      );
    } catch (error) {
      logger.error("[Overview] Failed to restart unmanaged process", {
        error,
        server: serverName,
      });
      addToast(
        error.message || `Failed to restart ${serverName} under BSM.`,
        "error",
      );
    }
  });
  const unavailable = (loading || error) && servers.length === 0;
  return (
    <div className="container workspace-overview">
      <header className="overview-page-heading">
        <div className="overview-heading-copy">
          <h1>Overview</h1>
        </div>
        <div className="overview-heading-actions">
          {can("install_server") && (
            <Link
              to="/server-install"
              className="action-button primary-button overview-install-cta"
            >
              <Plus size={16} aria-hidden="true" />
              Install Server
            </Link>
          )}
          <button
            className="action-button secondary overview-refresh"
            onClick={handleRefresh}
            disabled={refreshing}
            type="button"
          >
            <RefreshCw size={16} aria-hidden="true" />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </header>

      <UnmanagedProcessAlert
        servers={unmanagedServers}
        canStop={can("stop_server")}
        canRestart={can("restart_server")}
        isServerPending={isServerPending}
        onStopProcess={handleStopUnmanaged}
        onRestartManaged={handleRestartUnmanaged}
      />

      <section
        className="overview-monitor-card overview-intro"
        aria-label="Application overview"
      >
        <div className="overview-monitor-header">
          <div className="overview-monitor-brand">
            <Link
              to="/application-monitor"
              className="overview-monitor-link"
              aria-label="Open application monitor"
              title="Application Monitor"
            >
              <img
                src={`${getApiProxyBasePath()}/app/image/icon/web-app-manifest-512x512.png`}
                alt=""
              />
            </Link>
            <h2>Bedrock Server Manager</h2>
          </div>
          <div className="overview-monitor-header-right">
            <Link
              to="/application-monitor"
              className="action-button secondary overview-monitor-cta"
            >
              <Activity size={14} aria-hidden="true" />
              Monitor
            </Link>
            <ApplicationHealth />
          </div>
        </div>
        <div className="overview-monitor-body">
          <OverviewFleetMetrics servers={servers} unavailable={unavailable} />
          {can("get_application_metrics") && <ApplicationMetricsSummary />}
          {storageData && (
            <OverviewStorageSummary
              storage={storageData}
              loading={refreshingStorage || storageQuery.isFetching}
              onRefresh={handleRefreshStorage}
            />
          )}
        </div>
      </section>
      <div className="fleet-heading">
        <h2>Server fleet</h2>
        <div className="fleet-sort-controls">
          <div
            className="overview-layout-switch"
            role="group"
            aria-label="Server layout"
          >
            {LAYOUTS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                className={`overview-layout-button ${layout === id ? "is-active" : ""}`}
                aria-pressed={layout === id}
                onClick={() => updateLayout(id)}
                title={`${label} layout`}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <div className="overview-card-fields-menu" ref={cardFieldsMenuRef}>
            <button
              type="button"
              className="action-button secondary compact overview-card-fields-trigger"
              aria-haspopup="true"
              aria-expanded={showCardFieldsMenu}
              onClick={() => setShowCardFieldsMenu((open) => !open)}
              title="Choose which fields appear on server cards"
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
              <span>Fields</span>
            </button>
            {showCardFieldsMenu && (
              <div
                className="overview-card-fields-popover"
                role="region"
                aria-label="Server card fields"
              >
                <div className="overview-card-fields-header">
                  <strong>Card fields</strong>
                  <button
                    type="button"
                    className="overview-card-fields-reset"
                    onClick={() => setCardFields(DEFAULT_SERVER_CARD_FIELDS)}
                  >
                    Reset
                  </button>
                </div>
                <div className="overview-card-fields-list">
                  {SERVER_CARD_FIELD_ITEMS.map((item) => {
                    const checked = item.mandatory
                      ? true
                      : Boolean(cardFields[item.key]);
                    return (
                      <label
                        key={item.key}
                        className={`overview-card-fields-option ${item.mandatory ? "is-locked" : ""}`.trim()}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={item.mandatory}
                          onChange={() => toggleCardField(item.key)}
                        />
                        <span>{item.label}</span>
                        {item.mandatory && (
                          <span className="overview-card-fields-required">
                            Required
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          <span className="overview-server-count">
            {servers.length} servers
          </span>
          <label className="sr-only" htmlFor="fleet-sort">
            Sort by
          </label>
          <select
            id="fleet-sort"
            className="form-input"
            aria-label="Sort servers by"
            value={sort.key}
            onChange={(e) => updateSort({ key: e.target.value })}
          >
            {Object.entries(SERVER_SORTS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="fleet-sort-direction">
            Sort direction
          </label>
          <select
            id="fleet-sort-direction"
            className="form-input"
            aria-label="Sort direction"
            value={sort.direction}
            onChange={(e) => updateSort({ direction: e.target.value })}
          >
            <option value="asc">Ascending</option>
            <option value="desc">Descending</option>
          </select>
        </div>
      </div>
      {error && (
        <div className="message-box message-error" role="alert">
          Unable to load fleet status: {error}. Displayed servers may be out of
          date.
        </div>
      )}
      {loading && servers.length === 0 ? (
        <CardGridSkeleton count={4} label="Loading server fleet..." />
      ) : error && servers.length === 0 ? null : servers.length === 0 ? (
        <EmptyState
          className="overview-empty"
          icon={<Server size={20} />}
          title="No servers found."
          description={
            can("install_server")
              ? "Install your first Bedrock server to start managing worlds, backups, and players."
              : "No servers are currently available for your account."
          }
          action={
            can("install_server") ? (
              <Link
                to="/server-install"
                className="action-button primary-button"
              >
                Install Server
              </Link>
            ) : null
          }
        />
      ) : (
        <div
          className={`server-grid overview-server-grid overview-layout-${layout}`}
        >
          {sortedServers.map((server) => (
            <ServerCard
              key={server.name}
              serverName={server.name}
              cardFields={cardFields}
              storage={storageByServer.get(server.name) ?? null}
              busy={Boolean(offlineSnapshot) || isServerPending(server.name)}
              onOpen={handleServerClick}
              onAction={handleAction}
              onUpdate={handleUpdate}
              onCommand={handleSendCommand}
            />
          ))}
        </div>
      )}
    </div>
  );
};
export default Overview;
