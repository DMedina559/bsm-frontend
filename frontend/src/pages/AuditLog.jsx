import Timestamp from "../components/Timestamp";
import { useResourceQuery } from "../app/resourceQueries";
import React, { useState } from "react";
import TaskOutcome from "../components/TaskOutcome";
import LogViewer from "../components/LogViewer";
import QueryStatus from "../components/QueryStatus";
import { useToast } from "../contexts/ToastContext";
import { RefreshCw, Activity, User, FileText, Trash2 } from "lucide-react";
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
        <h1
          style={{
            margin: 0,
          }}
        >
          System Logs & Tasks
        </h1>
        <button
          className="action-button secondary"
          onClick={handleRefresh}
          disabled={loading && activeTab !== "app_log"}
          type="button"
        >
          {activeTab === "app_log" ? (
            <Trash2
              size={16}
              aria-hidden="true"
              style={{
                marginRight: "calc(5px * var(--bsm-spacing-scale))",
              }}
            />
          ) : (
            <RefreshCw
              size={16}
              aria-hidden="true"
              style={{
                marginRight: "calc(5px * var(--bsm-spacing-scale))",
              }}
              className={loading ? "spin" : ""}
            />
          )}
          {activeTab === "app_log" ? "Clear" : "Refresh"}
        </button>
      </div>

      <div className="tabs">
        <button
          className={`tab-button ${activeTab === "users" ? "active" : ""}`}
          onClick={() => setActiveTab("users")}
          type="button"
          aria-pressed={activeTab === "users"}
        >
          <User
            size={16}
            style={{
              marginRight: "calc(5px * var(--bsm-spacing-scale))",
            }}
          />{" "}
          User Actions
        </button>
        <button
          className={`tab-button ${activeTab === "app_log" ? "active" : ""}`}
          onClick={() => setActiveTab("app_log")}
          type="button"
          aria-pressed={activeTab === "app_log"}
        >
          <FileText
            size={16}
            style={{
              marginRight: "calc(5px * var(--bsm-spacing-scale))",
            }}
          />{" "}
          App Log
        </button>
        <button
          className={`tab-button ${activeTab === "tasks" ? "active" : ""}`}
          onClick={() => setActiveTab("tasks")}
          type="button"
          aria-pressed={activeTab === "tasks"}
        >
          <Activity
            size={16}
            style={{
              marginRight: "calc(5px * var(--bsm-spacing-scale))",
            }}
          />{" "}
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
              <div
                role="status"
                className="container"
                style={{
                  textAlign: "center",
                  padding: "calc(20px * var(--bsm-spacing-scale))",
                }}
              >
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
                {logs.length === 0 && <p>No user audit logs found.</p>}
              </div>
            )}
          </>
        )}

        {activeTab === "app_log" && (
          <LogViewer
            topic="app_log"
            label="Application log output"
            emptyMessage="Waiting for application logs..."
            refreshKey={logRefreshKey}
            style={{
              height: "calc(100vh - 250px)",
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
              <div
                role="status"
                className="container"
                style={{
                  textAlign: "center",
                  padding: "calc(20px * var(--bsm-spacing-scale))",
                }}
              >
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
                {tasks.length === 0 && <p>No background tasks found.</p>}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
export default AuditLog;
