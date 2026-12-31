import { Link } from "react-router-dom";
import { useAccess } from "../app/useAccess";
import { useTimeFormat } from "../app/useTimeFormat";
import { useMetricFormat } from "../app/useMetricFormat";
import { callOperation } from "../api/operations";
import LogFileExplorer from "../components/LogFileExplorer";
import EmptyServerState from "../components/EmptyServerState";
import ServerStoragePanel from "../components/server/ServerStoragePanel";
import "../styles/monitor.css";
import { queryKeys } from "../app/queryKeys";
import QueryStatus from "../components/QueryStatus";
import { useResourceQuery, useResourceMutation } from "../app/resourceQueries";
import React, { useState, useEffect, useRef } from "react";
import { useWebSocket } from "../contexts/WebSocketContext";
import { useServer } from "../contexts/ServerContext";
import { useToast } from "../contexts/ToastContext";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import {
  Play,
  Square,
  RotateCcw,
  Terminal,
  FileText,
  Users,
  RefreshCw,
} from "lucide-react";
import { logger } from "../utils/logger";
const Monitor = () => {
  const { can } = useAccess();
  const { format } = useTimeFormat();
  const { memory, number, scale, units } = useMetricFormat();
  const {
    isConnected,
    isFallback,
    subscribe,
    unsubscribe,
    addMessageListener,
  } = useWebSocket();
  const { selectedServer, servers } = useServer();
  const { addToast } = useToast();
  const monitorQuery = useResourceQuery("monitor", selectedServer, {
    refetchInterval: isFallback ? 2000 : false,
  });
  const processInfo = monitorQuery.data ?? null;
  const [usageHistory, setUsageHistory] = useState([]);
  const [command, setCommand] = useState("");
  const [logRefreshKey, setLogRefreshKey] = useState(0);
  const [chartReady, setChartReady] = useState(false);
  const chartContainerRef = useRef(null);
  const wasRunningRef = useRef(false);

  // Use a ResizeObserver to wait until the chart container actually has dimensions
  useEffect(() => {
    if (!chartContainerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0 && entry.contentRect.height > 0) {
          setChartReady(true);
        } else {
          setChartReady(false);
        }
      }
    });
    observer.observe(chartContainerRef.current);
    return () => {
      observer.disconnect();
    };
  }, [selectedServer]);
  const { refetch: fetchStatus } = monitorQuery;
  useEffect(() => {
    if (!isFallback || !processInfo) return;
    setUsageHistory((previous) =>
      [
        ...previous,
        {
          time: Date.now(),
          cpu: processInfo.cpu_percent || 0,
          memory: processInfo.memory_mb || 0,
        },
      ].slice(-20),
    );
  }, [isFallback, processInfo, monitorQuery.dataUpdatedAt]);

  useEffect(() => {
    setUsageHistory([]);
    setCommand("");
    wasRunningRef.current = false;
  }, [selectedServer]);

  useEffect(() => {
    const runningNow = Boolean(processInfo?.pid);
    if (runningNow && !wasRunningRef.current) {
      setLogRefreshKey((k) => k + 1);
    }
    wasRunningRef.current = runningNow;
  }, [processInfo?.pid]);

  // Handle WebSocket subscriptions
  useEffect(() => {
    if (isConnected && selectedServer) {
      const topic = `resource-monitor:${selectedServer}`;
      subscribe(topic);

      // Perform an initial fetch of the status when we connect or switch servers
      fetchStatus();
      return () => {
        unsubscribe(topic);
      };
    }
  }, [isConnected, selectedServer, subscribe, unsubscribe, fetchStatus]);

  // Direct listeners preserve every resource update frame even when React batches renders.
  useEffect(() => {
    if (!selectedServer) return;
    return addMessageListener((lastMessage) => {
      const resourceTopic = `resource-monitor:${selectedServer}`;
      if (
        lastMessage.topic === resourceTopic &&
        lastMessage.type === "resource_update"
      ) {
        const info = lastMessage.data?.process_info;
        if (info) {
          setUsageHistory((prev) => {
            const newPoint = {
              time: Date.now(),
              cpu: info.cpu_percent || 0,
              memory: info.memory_mb || 0,
            };
            // Limit history
            const newData = [...prev, newPoint];
            if (newData.length > 20) newData.shift();
            return newData;
          });
        }
      }
    });
  }, [addMessageListener, selectedServer]);
  const write = useResourceMutation(
    ({ id, options }, { session }) =>
      callOperation(id, { ...options, session }),
    [queryKeys.servers(), queryKeys.serverMonitor(selectedServer)],
  );
  /** @type {typeof callOperation} */
  const writeOperation = (id, ...args) =>
    write.mutateAsync({ id, options: args[0] });

  const loadingAction = write.isPending;

  const handleCommand = async (e) => {
    e.preventDefault();
    if (!command.trim()) return;
    if (!selectedServer) return;
    logger.info(`[Monitor] Sending command`, {
      server: selectedServer,
      command: command.trim(),
    });

    try {
      await writeOperation("send_command", {
        path: { server_name: selectedServer },
        body: {
          command: command.trim(),
        },
      });
      addToast("Command sent successfully.", "success");
      setCommand("");
    } catch (error) {
      logger.error(`[Monitor] Command failed`, {
        error,
        server: selectedServer,
        command: command.trim(),
      });
      addToast(error.message || "Failed to send command.", "error");
    }
  };
  /** @param {"start" | "stop" | "restart"} action */
  const sendAction = async (action) => {
    if (loadingAction || !selectedServer) return;
    logger.info(`[Monitor] Sending signal`, {
      action,
      server: selectedServer,
    });

    addToast(`Requesting server ${action}...`, "info");
    try {
      const response = await writeOperation(
        /** @type {const} */ ({
          start: "start_server",
          stop: "stop_server",
          restart: "restart_server",
        })[action],
        { path: { server_name: selectedServer } },
      );
      addToast(response?.message || "Server action completed.", "success");
      if (action === "start" || action === "restart") {
        setLogRefreshKey((k) => k + 1);
      }
    } catch (error) {
      logger.error(`[Monitor] Action failed`, {
        error,
        action,
        server: selectedServer,
      });
      addToast(error.message || `Failed to ${action} server.`, "error");
    }
  };
  if (!selectedServer) {
    return (
      <EmptyServerState message="Please select a server from the sidebar to view its monitor." />
    );
  }
  const isRunning = Boolean(processInfo?.pid);
  const server = servers.find((item) => item.name === selectedServer);
  const status = isRunning
    ? "RUNNING"
    : String(server?.status ?? "unknown").toUpperCase();
  const memoryScale = scale(
    usageHistory.map((sample) => sample.memory * 1024 ** 2),
    "memory",
  );
  const metrics = [
    ["PID", processInfo?.pid ?? "—"],
    ["Uptime", processInfo?.uptime ?? "—"],
    [
      "CPU",
      processInfo?.cpu_percent != null
        ? number(processInfo.cpu_percent, "%")
        : "—",
    ],
    [
      "Memory",
      processInfo?.memory_mb != null ? memory(processInfo.memory_mb) : "—",
    ],
    [
      "Players",
      server?.players_available === false
        ? "Unavailable"
        : (server?.player_count ?? "—"),
    ],
  ];
  return (
    <div className="container monitor-page">
      <QueryStatus query={monitorQuery} />
      <div className="monitor-heading">
        <div>
          <h1>Server Monitor: {selectedServer}</h1>
          <div className="monitor-state">
            <span
              className={`status-indicator ${
                isRunning
                  ? "status-running"
                  : status === "ERROR" || status === "UNHEALTHY"
                    ? "status-error"
                    : [
                          "STARTING",
                          "STOPPING",
                          "RESTARTING",
                          "DEGRADED",
                        ].includes(status)
                      ? "status-starting"
                      : "status-stopped"
              }`}
            >
              {status}
            </span>
            <span className="monitor-connection">
              {isConnected
                ? "Live updates"
                : isFallback
                  ? "Polling mode"
                  : "Disconnected"}
            </span>
          </div>
        </div>
        <div
          className="monitor-actions"
          role="group"
          aria-label="Server controls"
        >
          <button
            type="button"
            className="action-button start-button"
            onClick={() => sendAction("start")}
            disabled={
              loadingAction || isRunning || !can("start_server", selectedServer)
            }
            title={
              !can("start_server", selectedServer)
                ? "You do not have permission to start this server"
                : isRunning
                  ? "Server is already running"
                  : undefined
            }
          >
            <Play size={16} aria-hidden="true" /> Start
          </button>
          <button
            type="button"
            className="action-button danger-button"
            onClick={() => sendAction("stop")}
            disabled={
              loadingAction || !isRunning || !can("stop_server", selectedServer)
            }
            title={
              !can("stop_server", selectedServer)
                ? "You do not have permission to stop this server"
                : !isRunning
                  ? "Server is already stopped"
                  : undefined
            }
          >
            <Square size={16} aria-hidden="true" /> Stop
          </button>
          <button
            type="button"
            className="action-button warning-button"
            onClick={() => sendAction("restart")}
            disabled={loadingAction || !can("restart_server", selectedServer)}
            title={
              !can("restart_server", selectedServer)
                ? "You do not have permission to restart this server"
                : undefined
            }
          >
            <RotateCcw size={16} aria-hidden="true" /> Restart
          </button>
          <button
            type="button"
            className="action-button secondary"
            onClick={() => fetchStatus()}
            disabled={monitorQuery.isFetching}
            aria-label="Refresh server status"
          >
            <RefreshCw size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      <section
        className="monitor-status"
        aria-labelledby="monitor-status-title"
      >
        <h2 id="monitor-status-title" className="sr-only">
          Process Status
        </h2>
        <dl className="monitor-metrics">
          {metrics.map(([label, value]) => (
            <div key={label}>
              <dt>
                {label === "Players" && <Users size={14} aria-hidden="true" />}
                {label}
              </dt>
              <dd
                title={
                  label === "Players"
                    ? server?.players
                        ?.map((player) => player.name)
                        .join("\n") || "No players online"
                    : undefined
                }
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
        {!processInfo && !monitorQuery.isPending && (
          <p className="monitor-hint">
            Server process not running or status unavailable.
          </p>
        )}
      </section>
      <div className="monitor-panels">
        <section
          className="monitor-panel monitor-resources"
          aria-labelledby="monitor-resource-title"
        >
          <div className="monitor-panel-heading">
            <h2 id="monitor-resource-title">Resource Usage</h2>
            <div className="monitor-chart-key">
              <span>CPU %</span>
              <span>RAM ({memoryScale.unit})</span>
            </div>
          </div>
          <div className="monitor-chart" ref={chartContainerRef}>
            {chartReady && usageHistory && usageHistory.length > 0 ? (
              <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={10}
                minHeight={10}
              >
                <LineChart data={usageHistory}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border-color)"
                  />
                  <XAxis dataKey="time" hide />
                  <YAxis
                    yAxisId="left"
                    domain={[0, 100]}
                    stroke="var(--text-color-secondary)"
                    width={40}
                  />
                  <YAxis
                    yAxisId="right"
                    tickFormatter={(value) =>
                      number((value * 1024 ** 2) / memoryScale.factor)
                    }
                    orientation="right"
                    stroke="var(--bsm-chart-2)"
                    width={40}
                  />
                  <Tooltip
                    labelFormatter={(value) => format(value)}
                    formatter={(value, label) => [
                      label === "CPU %"
                        ? number(value, "%")
                        : `${number((value * 1024 ** 2) / memoryScale.factor, "", units.precision)} ${memoryScale.unit}`,
                      label,
                    ]}
                    contentStyle={{
                      backgroundColor: "var(--bsm-surface-raised)",
                      border: "1px solid var(--border-color)",
                    }}
                    labelStyle={{
                      color: "var(--text-color-secondary)",
                    }}
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="cpu"
                    stroke="var(--bsm-chart-1)"
                    name="CPU %"
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="memory"
                    stroke="var(--bsm-chart-2)"
                    name={`RAM (${memoryScale.unit})`}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="monitor-chart-placeholder">
                Waiting for resource data…
              </div>
            )}
          </div>
          <p className="monitor-hint">
            Recent samples · CPU on the left, memory on the right
          </p>
        </section>
        <section
          className="monitor-panel monitor-console"
          aria-labelledby="monitor-log-title"
        >
          <div className="monitor-panel-heading">
            <h2 id="monitor-log-title">
              <FileText size={18} aria-hidden="true" /> Server Log
            </h2>
            <Link
              to={`/logs?server=${encodeURIComponent(selectedServer)}`}
              className="action-button secondary"
            >
              Open in Logs
            </Link>
          </div>
          {isRunning ? (
            <LogFileExplorer
              scope="server"
              serverName={selectedServer}
              topic={`server_log:${selectedServer}`}
              label="Server log output"
              structuredDefault
              activeOnly
              defaultFiltersOpen={false}
              refreshKey={logRefreshKey}
              style={{
                height: "360px",
                fontSize: "var(--bsm-small-size)",
                borderRadius: "var(--bsm-radius-md)",
              }}
            />
          ) : (
            <div role="status" className="monitor-log-placeholder">
              Server is stopped. Start the server to stream live logs, or click
              Open in Logs to browse previous sessions.
            </div>
          )}
          <form className="monitor-command" onSubmit={handleCommand}>
            <div className="monitor-command-input">
              <Terminal size={18} aria-hidden="true" />
              <input
                type="text"
                className="form-input"
                value={command}
                onChange={(event) => setCommand(event.target.value)}
                placeholder={
                  !can("send_command", selectedServer)
                    ? "You do not have permission to send commands"
                    : isRunning
                      ? "Enter command..."
                      : "Start the server to send commands"
                }
                aria-label="Console command"
                title={
                  !can("send_command", selectedServer)
                    ? "You do not have permission to send commands"
                    : undefined
                }
                disabled={
                  loadingAction ||
                  !isRunning ||
                  !can("send_command", selectedServer)
                }
              />
            </div>
            <button
              type="submit"
              className="action-button"
              disabled={
                loadingAction ||
                !command.trim() ||
                !isRunning ||
                !can("send_command", selectedServer)
              }
            >
              Send
            </button>
          </form>
        </section>
      </div>
      <ServerStoragePanel serverName={selectedServer} />
    </div>
  );
};
export default Monitor;
