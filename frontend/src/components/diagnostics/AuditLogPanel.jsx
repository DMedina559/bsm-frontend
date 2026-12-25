import React, { useMemo, useState } from "react";
import { Download, RefreshCw, Search, X } from "lucide-react";
import { useResourceQuery } from "../../app/resourceQueries";
import { useToast } from "../../contexts/ToastContext";
import { triggerBlobDownload } from "../../utils/download";
import QueryStatus from "../QueryStatus";
import TaskOutcome from "../TaskOutcome";
import Timestamp from "../Timestamp";

const PAGE_SIZE = 100;

export default function AuditLogPanel() {
  const { addToast } = useToast();
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");

  const logsQuery = useResourceQuery("audit", {
    limit: PAGE_SIZE + 1,
    offset,
  });

  const rawLogs = useMemo(
    () => (logsQuery.data ?? []).slice(0, PAGE_SIZE),
    [logsQuery.data],
  );
  const hasOlder = (logsQuery.data?.length ?? 0) > PAGE_SIZE;
  const loading = logsQuery.isFetching;

  const actions = useMemo(() => {
    const set = new Set();
    for (const item of rawLogs) {
      if (item?.action) set.add(item.action);
    }
    return Array.from(set).sort();
  }, [rawLogs]);

  const filteredLogs = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rawLogs.filter((log) => {
      if (actionFilter && log.action !== actionFilter) return false;
      if (!needle) return true;
      const detailsText = log.details ? JSON.stringify(log.details) : "";
      const haystack = `${log.action ?? ""} ${log.user_id ?? "system"} ${detailsText}`;
      return haystack.toLowerCase().includes(needle);
    });
  }, [rawLogs, actionFilter, search]);

  const hasFilters = Boolean(search.trim() || actionFilter);

  const handleRefresh = async () => {
    const result = await logsQuery.refetch();
    if (result.isSuccess) addToast("Audit log refreshed", "success");
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(filteredLogs, null, 2)], {
      type: "application/json; charset=utf-8",
    });
    triggerBlobDownload(blob, `bsm-audit-log-offset-${offset}.json`);
    addToast("Exported audit log entries", "success");
  };

  return (
    <div>
      <div className="diagnostics-panel-toolbar">
        <div
          className="diagnostics-filter-row"
          role="group"
          aria-label="Audit log filters"
        >
          <div className="log-search-input">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              className="form-input"
              aria-label="Search audit events"
              placeholder="Search action, user ID, or details…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="form-input log-filter-select"
            aria-label="Filter by action"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
          >
            <option value="">All actions</option>
            {actions.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>

          {hasFilters && (
            <button
              type="button"
              className="action-button secondary"
              onClick={() => {
                setSearch("");
                setActionFilter("");
              }}
            >
              <X size={14} aria-hidden="true" />
              Reset
            </button>
          )}
        </div>

        <div className="log-toolbar-actions">
          <button
            type="button"
            className="action-button secondary"
            disabled={filteredLogs.length === 0}
            onClick={handleExport}
          >
            <Download size={15} aria-hidden="true" />
            Export JSON
          </button>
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

      <QueryStatus query={logsQuery} />

      <nav className="form-actions" aria-label="Audit log pages">
        <button
          type="button"
          className="action-button secondary"
          disabled={offset === 0 || loading}
          onClick={() => setOffset((value) => Math.max(0, value - PAGE_SIZE))}
        >
          Newer events
        </button>
        <span role="status">
          {rawLogs.length
            ? hasFilters
              ? `Showing ${filteredLogs.length} of ${rawLogs.length} events on page (${offset + 1}–${offset + rawLogs.length})`
              : `Events ${offset + 1}–${offset + rawLogs.length}`
            : "No events on this page"}
        </span>
        <button
          type="button"
          className="action-button secondary"
          disabled={!hasOlder || loading || logsQuery.isError}
          onClick={() => setOffset((value) => value + PAGE_SIZE)}
        >
          Older events
        </button>
      </nav>

      {offset > 0 && (
        <p className="help-text">
          New events can shift pages. Return to the newest page to refresh your
          view.
        </p>
      )}

      {loading && rawLogs.length === 0 ? (
        <div role="status" className="empty-state-box">
          Loading audit events…
        </div>
      ) : (
        <div className="task-history">
          {filteredLogs.map((log) => (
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
              <TaskOutcome result={log.details} rawLabel="View event details" />
            </article>
          ))}
          {filteredLogs.length === 0 && !logsQuery.isError && (
            <p>
              {hasFilters
                ? "No audit events match the current filters."
                : "No user audit logs found."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
