import Timestamp from "../components/Timestamp";
import { useResourceQuery } from "../app/resourceQueries";
import { useAccess } from "../app/useAccess";
import React, { useState } from "react";
import TaskOutcome from "../components/TaskOutcome";
import LogFileExplorer from "../components/LogFileExplorer";
import QueryStatus from "../components/QueryStatus";
import { useToast } from "../contexts/ToastContext";
import { RefreshCw, Activity, User, FileText } from "lucide-react";
const AuditLog = () => {
  const [activeTab, setActiveTab] = useState("users");
  const [offset, setOffset] = useState(0);
  const pageSize = 100;
  const logsQuery = useResourceQuery(
    "audit",
    { limit: pageSize + 1, offset },
    {
      enabled: activeTab === "users",
    },
  );
  const tasksQuery = useResourceQuery("tasks", undefined, {
    enabled: activeTab === "tasks",
  });
  const logs = (logsQuery.data ?? []).slice(0, pageSize);
  const hasOlder = (logsQuery.data?.length ?? 0) > pageSize;
  const tasks = tasksQuery.data ?? [];
  const loading =
    activeTab === "users"
      ? logsQuery.isFetching
      : activeTab === "tasks"
        ? tasksQuery.isFetching
        : false;

  const [logRefreshKey, setLogRefreshKey] = useState(0);
  const { can } = useAccess();
  const canViewAppLog =
    can("list_log_files", undefined, { query: { scope: "app" } }) ||
    can("get_log_history", undefined, { query: { topic: "app_log" } });
  const { addToast } = useToast();
  const fetchLogs = async () => (await logsQuery.refetch()).isSuccess;
  const fetchTasks = async () => (await tasksQuery.refetch()).isSuccess;
  const handleRefresh = async () => {
    if (activeTab === "users") {
      const success = await fetchLogs();
      if (success) addToast("Audit logs refreshed", "success");
    } else if (activeTab === "tasks") {
      const success = await fetchTasks();
      if (success) addToast("Tasks list refreshed", "success");
    } else if (activeTab === "app_log") {
      setLogRefreshKey((key) => key + 1);
    }
  };
  return (
    <div className="container">
      <div className="header">
        <h1>System Logs & Tasks</h1>
        {activeTab !== "app_log" && (
          <div className="header-actions">
            <button
              className="action-button secondary"
              onClick={handleRefresh}
              disabled={loading}
              type="button"
            >
              <RefreshCw
                size={16}
                aria-hidden="true"
                className={loading ? "spin" : ""}
              />
              Refresh
            </button>
          </div>
        )}
      </div>

      <div className="tabs">
        <button
          className={`tab-button ${activeTab === "users" ? "active" : ""}`}
          onClick={() => setActiveTab("users")}
          type="button"
          aria-pressed={activeTab === "users"}
        >
          <User size={16} aria-hidden="true" />
          User Actions
        </button>
        {canViewAppLog && (
          <button
            className={`tab-button ${activeTab === "app_log" ? "active" : ""}`}
            onClick={() => setActiveTab("app_log")}
            type="button"
            aria-pressed={activeTab === "app_log"}
          >
            <FileText size={16} aria-hidden="true" />
            App Log
          </button>
        )}
        <button
          className={`tab-button ${activeTab === "tasks" ? "active" : ""}`}
          onClick={() => setActiveTab("tasks")}
          type="button"
          aria-pressed={activeTab === "tasks"}
        >
          <Activity size={16} aria-hidden="true" />
          Background Tasks
        </button>
      </div>

      <div className="tab-content">
        {activeTab !== "app_log" && (
          <QueryStatus query={activeTab === "users" ? logsQuery : tasksQuery} />
        )}
        {activeTab === "users" && (
          <>
            <nav className="form-actions" aria-label="Audit log pages">
              <button
                type="button"
                className="action-button secondary"
                disabled={offset === 0 || loading}
                onClick={() =>
                  setOffset((value) => Math.max(0, value - pageSize))
                }
              >
                Newer events
              </button>
              <span role="status">
                {logs.length
                  ? `Events ${offset + 1}–${offset + logs.length}`
                  : "No events on this page"}
              </span>
              <button
                type="button"
                className="action-button secondary"
                disabled={!hasOlder || loading || logsQuery.isError}
                onClick={() => setOffset((value) => value + pageSize)}
              >
                Older events
              </button>
            </nav>
            {offset > 0 && (
              <p className="help-text">
                New events can shift pages. Return to the newest page to refresh
                your view.
              </p>
            )}
            {loading && logs.length === 0 ? (
              <div role="status" className="empty-state-box">
                Loading logs…
              </div>
            ) : (
              <div className="task-history">
                {logs.map((log) => (
                  <article
                    className="task-history-card"
                    key={log.id}
                    aria-label={`Audit event ${log.action}`}
                  >
                    <header>
                      <strong>{log.action}</strong>
                      <Timestamp value={log.timestamp} />
                    </header>
                    <p>User ID: {log.user_id ?? "System"}</p>
                    <TaskOutcome
                      result={log.details}
                      rawLabel="View event details"
                    />
                  </article>
                ))}
                {logs.length === 0 && !logsQuery.isError && (
                  <p>No user audit logs found.</p>
                )}
              </div>
            )}
          </>
        )}

        {activeTab === "app_log" && (
          <LogFileExplorer
            scope="app"
            topic="app_log"
            label="Application log output"
            emptyMessage="Waiting for application logs..."
            structuredDefault
            showSettings
            refreshKey={logRefreshKey}
            style={{
              height: "calc(100vh - 340px)",
              minHeight: "400px",
              fontSize: "var(--bsm-small-size)",
              borderRadius: "5px",
              border: "1px solid var(--border-color)",
            }}
          />
        )}

        {activeTab === "tasks" && (
          <>
            {loading && tasks.length === 0 ? (
              <div role="status" className="empty-state-box">
                Loading tasks…
              </div>
            ) : (
              <div className="task-history">
                {tasks.map((task) => (
                  <article
                    className="task-history-card"
                    key={task.id}
                    aria-label={`Task ${task.id}`}
                  >
                    <header>
                      <code>{task.id}</code>
                      <span
                        className={`status-indicator ${task.status === "completed" ? "status-running" : ["failed", "cancelled"].includes(task.status) ? "status-stopped" : "status-starting"}`}
                      >
                        {String(task.status ?? "unknown").toUpperCase()}
                      </span>
                    </header>
                    <p>{task.message}</p>
                    <TaskOutcome result={task.result} error={task.error} />
                  </article>
                ))}
                {tasks.length === 0 && !tasksQuery.isError && (
                  <p>No background tasks found.</p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
export default AuditLog;
