import React, { useMemo, useState } from "react";
import { RefreshCw, Search, X } from "lucide-react";
import { useResourceQuery } from "../../app/resourceQueries";
import { useToast } from "../../contexts/ToastContext";
import QueryStatus from "../QueryStatus";
import TaskOutcome from "../TaskOutcome";

const STATUS_FILTERS = [
  { id: "all", label: "All" },
  { id: "running", label: "Running" },
  { id: "completed", label: "Completed" },
  { id: "failed", label: "Failed" },
  { id: "cancelled", label: "Cancelled" },
];

function normalizeStatus(status) {
  const lower = String(status ?? "unknown").toLowerCase();
  if (lower === "in_progress" || lower === "pending" || lower === "queued") {
    return "running";
  }
  return lower;
}

export default function BackgroundTasksPanel() {
  const { addToast } = useToast();
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  const tasksQuery = useResourceQuery("tasks");
  const tasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data]);
  const loading = tasksQuery.isFetching;

  const counts = useMemo(() => {
    const map = {
      all: tasks.length,
      running: 0,
      completed: 0,
      failed: 0,
      cancelled: 0,
    };
    for (const task of tasks) {
      const key = normalizeStatus(task.status);
      if (key in map) map[key] += 1;
    }
    return map;
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return tasks.filter((task) => {
      if (
        statusFilter !== "all" &&
        normalizeStatus(task.status) !== statusFilter
      ) {
        return false;
      }
      if (!needle) return true;
      const haystack = `${task.id ?? ""} ${task.status ?? ""} ${task.message ?? ""} ${task.error?.message ?? ""}`;
      return haystack.toLowerCase().includes(needle);
    });
  }, [tasks, statusFilter, search]);

  const hasFilters = statusFilter !== "all" || Boolean(search.trim());

  const handleRefresh = async () => {
    const result = await tasksQuery.refetch();
    if (result.isSuccess) addToast("Tasks list refreshed", "success");
  };

  return (
    <div>
      <div className="diagnostics-panel-toolbar">
        <div
          className="log-level-chips"
          role="group"
          aria-label="Task status filters"
        >
          {STATUS_FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`log-level-chip ${
                item.id === "failed"
                  ? "level-error"
                  : item.id === "running"
                    ? "level-info"
                    : item.id === "cancelled"
                      ? "level-warning"
                      : "level-debug"
              } ${statusFilter === item.id ? "active" : ""}`}
              aria-pressed={statusFilter === item.id}
              onClick={() => setStatusFilter(item.id)}
            >
              <span>{item.label}</span>
              <span className="chip-count">{counts[item.id] ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="log-toolbar-actions">
          <div className="log-search-input">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              className="form-input"
              aria-label="Search background tasks"
              placeholder="Search task ID or message…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {hasFilters && (
            <button
              type="button"
              className="action-button secondary"
              onClick={() => {
                setStatusFilter("all");
                setSearch("");
              }}
            >
              <X size={14} aria-hidden="true" />
              Reset
            </button>
          )}
          <button
            type="button"
            className="action-button secondary"
            disabled={loading}
            onClick={handleRefresh}
          >
            <RefreshCw
              size={15}
              aria-hidden="true"
              className={loading ? "spin" : ""}
            />
            Refresh
          </button>
        </div>
      </div>

      <QueryStatus query={tasksQuery} />

      {loading && tasks.length === 0 ? (
        <div role="status" className="empty-state-box">
          Loading tasks…
        </div>
      ) : (
        <div className="task-history">
          {filteredTasks.map((task) => (
            <article
              className="task-history-card"
              key={task.id}
              aria-label={`Task ${task.id}`}
            >
              <header>
                <code>{task.id}</code>
                <span
                  className={`status-indicator ${
                    task.status === "completed"
                      ? "status-running"
                      : ["failed", "cancelled"].includes(task.status)
                        ? "status-stopped"
                        : "status-starting"
                  }`}
                >
                  {String(task.status ?? "unknown").toUpperCase()}
                </span>
              </header>
              <p>{task.message}</p>
              <TaskOutcome result={task.result} error={task.error} />
            </article>
          ))}
          {filteredTasks.length === 0 && !tasksQuery.isError && (
            <p>
              {hasFilters
                ? "No background tasks match the current filters."
                : "No background tasks found."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
