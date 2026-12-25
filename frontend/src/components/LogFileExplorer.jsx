import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Download,
  Filter,
  Pause,
  Radio,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { callOperation } from "../api/operations";
import { useAccess } from "../app/useAccess";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { useWebSocket } from "../contexts/WebSocketContext";
import { triggerBlobDownload } from "../utils/download";
import { logger } from "../utils/logger";
import LogViewer from "./LogViewer";
import LoggingSettingsPanel from "./LoggingSettingsPanel";
import Timestamp from "./Timestamp";

const LEVELS = ["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"];
const PAGE_SIZE = 200;

function formatBytes(bytes) {
  if (typeof bytes !== "number" || Number.isNaN(bytes)) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

export default function LogFileExplorer({
  scope = "app",
  serverName = null,
  topic,
  label = "Log output",
  emptyMessage = "Waiting for logs...",
  structuredDefault = false,
  showSettings = false,
  activeOnly = false,
  refreshKey = 0,
  style,
}) {
  const { user, sessionGeneration } = useAuth();
  const { can } = useAccess();
  const { addToast } = useToast();
  const { subscribe, unsubscribe, addMessageListener } = useWebSocket();
  const identity = user?.id ?? user?.username ?? null;
  const logScope = scope === "server" ? "server" : "app";

  const [files, setFiles] = useState([]);
  const [activeFilename, setActiveFilename] = useState(null);
  const [selectedFile, setSelectedFile] = useState("");
  const [filesLoading, setFilesLoading] = useState(false);
  const [filesError, setFilesError] = useState("");
  const [localRefresh, setLocalRefresh] = useState(0);
  const [downloading, setDownloading] = useState(false);

  const [viewMode, setViewMode] = useState(
    structuredDefault ? "structured" : "raw",
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(true);
  const filterBarId = useId();

  // Structured app log filter state
  const [selectedLevels, setSelectedLevels] = useState([]);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loggerFilter, setLoggerFilter] = useState("");
  const [entryServerFilter, setEntryServerFilter] = useState("");
  const [order, setOrder] = useState("desc");
  const [offset, setOffset] = useState(0);

  const [structuredData, setStructuredData] = useState(null);
  const [entriesLoading, setEntriesLoading] = useState(false);
  const [entriesError, setEntriesError] = useState("");
  const [liveFollow, setLiveFollow] = useState(true);
  const [liveRefreshTick, setLiveRefreshTick] = useState(0);
  const [liveUpdatePending, setLiveUpdatePending] = useState(false);

  // Raw / server log file search state
  const [rawSearchInput, setRawSearchInput] = useState("");
  const [rawSearchResult, setRawSearchResult] = useState(null);
  const [rawSearchLoading, setRawSearchLoading] = useState(false);
  const [rawSearchError, setRawSearchError] = useState("");

  const debounceRef = useRef(null);
  const liveDebounceRef = useRef(null);
  const rawSearchAbortRef = useRef(null);
  const downloadAbortRef = useRef(null);
  const currentFileIdRef = useRef(null);
  const silentRefreshRef = useRef(false);
  const previousActiveRef = useRef(null);
  const userSelectedManualRef = useRef(false);

  const canManageSettings =
    showSettings &&
    scope === "app" &&
    (typeof can === "function" ? can("update_logging_config") : false);

  useEffect(() => {
    rawSearchAbortRef.current?.abort();
    previousActiveRef.current = null;
    userSelectedManualRef.current = false;
    setSelectedFile("");
    setFiles([]);
    setActiveFilename(null);
    setStructuredData(null);
    setSelectedLevels([]);
    setSearchInput("");
    setDebouncedSearch("");
    setLoggerFilter("");
    setEntryServerFilter("");
    setRawSearchInput("");
    setRawSearchResult(null);
    setRawSearchError("");
    setLiveUpdatePending(false);
    setOffset(0);
    setViewMode(structuredDefault ? "structured" : "raw");
  }, [scope, serverName, structuredDefault]);

  useEffect(() => {
    return () => {
      rawSearchAbortRef.current?.abort();
      downloadAbortRef.current?.abort();
      if (liveDebounceRef.current) clearTimeout(liveDebounceRef.current);
    };
  }, []);

  useEffect(() => {
    if (identity !== null) return;
    rawSearchAbortRef.current?.abort();
    setFiles([]);
    setActiveFilename(null);
    setSelectedFile("");
    setStructuredData(null);
    setRawSearchResult(null);
    setRawSearchError("");
    setLiveUpdatePending(false);
  }, [identity]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setOffset(0);
    }, 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [searchInput]);

  // Fetch list of available log files
  useEffect(() => {
    if (identity === null) return;
    if (scope === "server" && !serverName) return;

    let active = true;
    const controller = new AbortController();
    setFilesLoading(true);
    setFilesError("");

    callOperation("list_log_files", {
      query: {
        scope: logScope,
        ...(logScope === "server" && serverName
          ? { server_name: serverName }
          : {}),
      },
      signal: controller.signal,
    })
      .then((response) => {
        if (!active) return;
        const list = Array.isArray(response?.files) ? response.files : [];
        const activeName = response?.active_filename ?? null;
        const prevActive = previousActiveRef.current;
        previousActiveRef.current = activeName;
        const becameActive = activeName !== null && activeName !== prevActive;
        setFiles(list);
        setActiveFilename(activeName);
        if (activeOnly) {
          setSelectedFile(activeName ?? "");
          if (becameActive) {
            setOffset(0);
            setLiveFollow(true);
            setRawSearchResult(null);
            setRawSearchError("");
          }
          return;
        }
        if (becameActive && !userSelectedManualRef.current) {
          setSelectedFile(activeName);
          setOffset(0);
          setLiveFollow(true);
          setRawSearchResult(null);
          setRawSearchError("");
          return;
        }
        setSelectedFile((current) => {
          if (current && list.some((item) => item.filename === current)) {
            return current;
          }
          if (activeName) return activeName;
          return list[0]?.filename ?? "";
        });
      })
      .catch((err) => {
        if (!active || err?.name === "AbortError") return;
        logger.error("[LogFileExplorer] Failed to load log file list:", err);
        setFilesError(err?.message || "Could not load log file list.");
      })
      .finally(() => {
        if (active) setFilesLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    identity,
    sessionGeneration,
    scope,
    logScope,
    serverName,
    activeOnly,
    refreshKey,
    localRefresh,
  ]);

  const isSelectedActive =
    Boolean(selectedFile) &&
    activeFilename !== null &&
    selectedFile === activeFilename;

  // Fetch structured entries for app and server logs when in structured mode
  useEffect(() => {
    if (
      identity === null ||
      viewMode !== "structured" ||
      !selectedFile ||
      (logScope === "server" && !serverName)
    ) {
      return;
    }

    let active = true;
    const controller = new AbortController();
    const isSilent = silentRefreshRef.current;
    silentRefreshRef.current = false;
    if (!isSilent) {
      setEntriesLoading(true);
    }
    setEntriesError("");

    const sortOrder = order === "asc" ? "asc" : "desc";

    callOperation("get_log_file_entries", {
      path: { filename: selectedFile },
      query: {
        scope: logScope,
        ...(logScope === "server" && serverName
          ? { server_name: serverName }
          : {}),
        ...(selectedLevels.length > 0 ? { levels: selectedLevels } : {}),
        ...(loggerFilter ? { logger: loggerFilter } : {}),
        ...(logScope === "app" && entryServerFilter
          ? { entry_server: entryServerFilter }
          : {}),
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        order: sortOrder,
        offset,
        limit: PAGE_SIZE,
      },
      signal: controller.signal,
    })
      .then((result) => {
        if (!active) return;
        currentFileIdRef.current = result?.file_id ?? null;
        setStructuredData(result);
        setLiveUpdatePending(false);
      })
      .catch((err) => {
        if (!active || err?.name === "AbortError") return;
        logger.error("[LogFileExplorer] Failed to load log entries:", err);
        setEntriesError(err?.message || "Could not load log entries.");
      })
      .finally(() => {
        if (active) setEntriesLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    identity,
    sessionGeneration,
    logScope,
    serverName,
    viewMode,
    selectedFile,
    selectedLevels,
    loggerFilter,
    entryServerFilter,
    debouncedSearch,
    order,
    offset,
    refreshKey,
    localRefresh,
    liveRefreshTick,
  ]);

  // Live-stream updates over WebSocket on active app/server log, and detect newly started server runs
  useEffect(() => {
    if (identity === null || !topic) {
      return;
    }
    const watchForNewServerRun =
      logScope === "server" &&
      !isSelectedActive &&
      !userSelectedManualRef.current;
    const watchStructuredLive = viewMode === "structured" && isSelectedActive;
    if (!watchStructuredLive && !watchForNewServerRun) {
      return;
    }
    const removeListener = addMessageListener((message) => {
      if (message?.type !== "log_update" || message?.topic !== topic) return;
      if (watchForNewServerRun) {
        if (message.live === true) {
          setLiveFollow(true);
          setLocalRefresh((k) => k + 1);
        }
        return;
      }
      if (
        message.file_id &&
        currentFileIdRef.current &&
        message.file_id !== currentFileIdRef.current
      ) {
        setLocalRefresh((k) => k + 1);
        return;
      }
      if (liveFollow && offset === 0) {
        if (liveDebounceRef.current) clearTimeout(liveDebounceRef.current);
        liveDebounceRef.current = setTimeout(() => {
          silentRefreshRef.current = true;
          setLiveRefreshTick((k) => k + 1);
        }, 400);
      } else {
        setLiveUpdatePending(true);
      }
    });
    subscribe(topic);
    return () => {
      removeListener();
      unsubscribe(topic);
      if (liveDebounceRef.current) clearTimeout(liveDebounceRef.current);
    };
  }, [
    identity,
    logScope,
    viewMode,
    isSelectedActive,
    topic,
    liveFollow,
    offset,
    subscribe,
    unsubscribe,
    addMessageListener,
  ]);

  const handleDownload = useCallback(async () => {
    if (!selectedFile || downloading) return;
    downloadAbortRef.current?.abort();
    const controller = new AbortController();
    downloadAbortRef.current = controller;
    setDownloading(true);
    try {
      const blob = await callOperation("download_log_file", {
        path: { filename: selectedFile },
        query: {
          scope: logScope,
          ...(logScope === "server" && serverName
            ? { server_name: serverName }
            : {}),
        },
        responseType: "blob",
        signal: controller.signal,
      });
      triggerBlobDownload(blob, selectedFile);
      addToast(`Downloaded ${selectedFile}`, "success");
    } catch (err) {
      if (err?.name === "AbortError") return;
      logger.error("[LogFileExplorer] Failed to download log file:", err);
      addToast(err?.message || "Failed to download log file.", "error");
    } finally {
      if (downloadAbortRef.current === controller) {
        downloadAbortRef.current = null;
        setDownloading(false);
      }
    }
  }, [selectedFile, downloading, logScope, serverName, addToast]);

  const handleToggleLevel = (lvl) => {
    setSelectedLevels((prev) =>
      prev.includes(lvl) ? prev.filter((item) => item !== lvl) : [...prev, lvl],
    );
    setOffset(0);
  };

  const handleRawSearch = async (event) => {
    event.preventDefault();
    const term = rawSearchInput.trim();
    rawSearchAbortRef.current?.abort();
    if (!term || !selectedFile) {
      setRawSearchResult(null);
      setRawSearchError("");
      return;
    }
    const controller = new AbortController();
    rawSearchAbortRef.current = controller;
    setRawSearchLoading(true);
    setRawSearchError("");
    try {
      const result = await callOperation("search_log_file", {
        path: { filename: selectedFile },
        query: {
          scope: logScope,
          ...(logScope === "server" && serverName
            ? { server_name: serverName }
            : {}),
          search: term,
        },
        signal: controller.signal,
      });
      if (rawSearchAbortRef.current === controller) {
        setRawSearchResult(result);
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      logger.error("[LogFileExplorer] Failed to search log file:", err);
      if (rawSearchAbortRef.current === controller) {
        setRawSearchError(err?.message || "Search failed.");
      }
    } finally {
      if (rawSearchAbortRef.current === controller) {
        rawSearchAbortRef.current = null;
        setRawSearchLoading(false);
      }
    }
  };

  const clearRawSearch = () => {
    rawSearchAbortRef.current?.abort();
    setRawSearchInput("");
    setRawSearchResult(null);
    setRawSearchError("");
  };

  const activeFilterCount =
    (selectedLevels.length > 0 ? 1 : 0) +
    (debouncedSearch ? 1 : 0) +
    (loggerFilter ? 1 : 0) +
    (entryServerFilter ? 1 : 0);
  const hasFilters = activeFilterCount > 0;

  const resetFilters = () => {
    setSelectedLevels([]);
    setSearchInput("");
    setDebouncedSearch("");
    setLoggerFilter("");
    setEntryServerFilter("");
    setOffset(0);
  };

  const levelCounts = structuredData?.level_counts ?? {};
  const availableLoggers = structuredData?.loggers ?? [];
  const availableServers = structuredData?.servers ?? [];
  const entries = structuredData?.entries ?? [];

  return (
    <div className="log-explorer">
      <div className="log-explorer-toolbar">
        {!activeOnly && (
          <div className="log-file-select-group">
            <select
              className="form-input"
              aria-label="Log file"
              value={selectedFile}
              disabled={filesLoading && files.length === 0}
              onChange={(e) => {
                const nextFile = e.target.value;
                rawSearchAbortRef.current?.abort();
                userSelectedManualRef.current =
                  Boolean(nextFile) && nextFile !== activeFilename;
                setSelectedFile(nextFile);
                setOffset(0);
                setLoggerFilter("");
                setEntryServerFilter("");
                setLiveUpdatePending(false);
                setRawSearchResult(null);
                setRawSearchError("");
              }}
            >
              {files.length === 0 && (
                <option value="">
                  {filesLoading
                    ? "Loading log files…"
                    : "Live log (no files yet)"}
                </option>
              )}
              {files.map((file) => {
                const tags = [];
                if (file.is_active) tags.push("Active");
                if (file.is_rotated) tags.push("Rotated");
                const suffix = tags.length ? ` [${tags.join(", ")}]` : "";
                return (
                  <option key={file.filename} value={file.filename}>
                    {file.filename} ({formatBytes(file.size_bytes)}){suffix}
                  </option>
                );
              })}
            </select>
          </div>
        )}

        <div className="log-toolbar-actions">
          <div
            className="log-mode-toggle"
            role="group"
            aria-label="Log view mode"
          >
            <button
              type="button"
              className={viewMode === "structured" ? "active" : ""}
              aria-pressed={viewMode === "structured"}
              onClick={() => setViewMode("structured")}
            >
              Structured
            </button>
            <button
              type="button"
              className={viewMode === "raw" ? "active" : ""}
              aria-pressed={viewMode === "raw"}
              onClick={() => setViewMode("raw")}
            >
              Raw
            </button>
          </div>

          {viewMode === "structured" && (
            <button
              type="button"
              className="action-button secondary"
              aria-expanded={filtersOpen}
              aria-controls={filterBarId}
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <Filter size={15} aria-hidden="true" />
              Filters
              {activeFilterCount > 0 && (
                <span className="log-filter-count-badge">
                  {activeFilterCount}
                </span>
              )}
              {filtersOpen ? (
                <ChevronUp size={14} aria-hidden="true" />
              ) : (
                <ChevronDown size={14} aria-hidden="true" />
              )}
            </button>
          )}

          {viewMode === "structured" && isSelectedActive && (
            <button
              type="button"
              className={`action-button ${liveFollow ? "primary" : "secondary"}`}
              aria-pressed={liveFollow}
              onClick={() => {
                setLiveFollow((prev) => {
                  const next = !prev;
                  if (next) {
                    setLiveUpdatePending(false);
                    setLiveRefreshTick((k) => k + 1);
                  }
                  return next;
                });
              }}
            >
              {liveFollow ? (
                <Radio size={15} aria-hidden="true" />
              ) : (
                <Pause size={15} aria-hidden="true" />
              )}
              {liveFollow ? "Live" : "Paused"}
            </button>
          )}

          <button
            type="button"
            className="action-button secondary"
            disabled={!selectedFile || downloading}
            onClick={handleDownload}
          >
            <Download size={15} aria-hidden="true" />
            {downloading ? "Downloading…" : "Download"}
          </button>

          <button
            type="button"
            className="action-button secondary"
            disabled={filesLoading}
            onClick={() => setLocalRefresh((k) => k + 1)}
            aria-label="Refresh log files"
          >
            <RefreshCw
              size={15}
              aria-hidden="true"
              className={filesLoading ? "spin" : ""}
            />
            Refresh
          </button>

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

      {filesError && (
        <div role="alert" className="validation-error">
          {filesError}
        </div>
      )}

      {settingsOpen && canManageSettings && (
        <LoggingSettingsPanel
          onSaved={() => {
            setLocalRefresh((k) => k + 1);
          }}
        />
      )}

      {viewMode === "structured" ? (
        <>
          {filtersOpen && (
            <div
              id={filterBarId}
              className="log-filter-bar"
              role="group"
              aria-label={
                logScope === "server"
                  ? "Server log filters"
                  : "Application log filters"
              }
            >
              <div
                className="log-level-chips"
                role="group"
                aria-label="Log levels"
              >
                {LEVELS.map((lvl) => {
                  const active =
                    selectedLevels.length === 0 || selectedLevels.includes(lvl);
                  const count = levelCounts[lvl] ?? 0;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      className={`log-level-chip level-${lvl.toLowerCase()} ${
                        active ? "active" : ""
                      }`}
                      aria-pressed={selectedLevels.includes(lvl)}
                      onClick={() => handleToggleLevel(lvl)}
                    >
                      <span>{lvl}</span>
                      <span className="chip-count">{count}</span>
                    </button>
                  );
                })}
                {hasFilters && (
                  <button
                    type="button"
                    className="action-button secondary"
                    onClick={resetFilters}
                  >
                    <X size={14} aria-hidden="true" />
                    Reset filters
                  </button>
                )}
              </div>

              <div className="log-filter-inputs">
                <div className="log-search-input">
                  <Search size={15} aria-hidden="true" />
                  <input
                    type="search"
                    className="form-input"
                    aria-label={
                      logScope === "server"
                        ? "Search server logs"
                        : "Search application logs"
                    }
                    placeholder={
                      logScope === "server"
                        ? "Search message, category, or details…"
                        : "Search message, logger, or traceback…"
                    }
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                  />
                </div>

                <div className="log-filter-selects">
                  <select
                    className="form-input log-filter-select"
                    aria-label={
                      logScope === "server"
                        ? "Filter by category"
                        : "Filter by logger"
                    }
                    value={loggerFilter}
                    onChange={(e) => {
                      setLoggerFilter(e.target.value);
                      setOffset(0);
                    }}
                  >
                    <option value="">
                      {logScope === "server" ? "All categories" : "All loggers"}
                    </option>
                    {availableLoggers.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>

                  {logScope === "app" && availableServers.length > 0 && (
                    <select
                      className="form-input log-filter-select"
                      aria-label="Filter by server"
                      value={entryServerFilter}
                      onChange={(e) => {
                        setEntryServerFilter(e.target.value);
                        setOffset(0);
                      }}
                    >
                      <option value="">All servers</option>
                      {availableServers.map((srv) => (
                        <option key={srv} value={srv}>
                          {srv}
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    className="form-input log-filter-select"
                    aria-label="Sort order"
                    value={order}
                    onChange={(e) => {
                      setOrder(e.target.value);
                      setOffset(0);
                    }}
                  >
                    <option value="desc">Newest first</option>
                    <option value="asc">Oldest first</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          <div className="log-status-row">
            <span role="status">
              {entriesLoading
                ? "Loading log entries…"
                : structuredData
                  ? `Showing ${entries.length} of ${structuredData.total_matched} matching entries (${structuredData.total_entries} total)${structuredData.truncated ? " · tail truncated" : ""}`
                  : selectedFile
                    ? "No entries loaded."
                    : "No application log files available."}
            </span>
            <div className="log-status-actions">
              {!filtersOpen && hasFilters && (
                <button
                  type="button"
                  className="action-button secondary"
                  onClick={resetFilters}
                >
                  <X size={14} aria-hidden="true" />
                  Reset filters
                </button>
              )}
              {liveUpdatePending && (
                <button
                  type="button"
                  className="action-button primary"
                  onClick={() => setLocalRefresh((k) => k + 1)}
                >
                  New entries available · Refresh
                </button>
              )}
            </div>
          </div>

          {entriesError && (
            <div role="alert" className="validation-error">
              {entriesError}
            </div>
          )}

          <div
            className="log-entries-viewport"
            role="region"
            aria-label={label}
            tabIndex={0}
            style={{
              height: "calc(100vh - 340px)",
              minHeight: "380px",
              ...style,
            }}
          >
            {entries.length === 0 && !entriesLoading ? (
              <div style={{ padding: "16px", color: "var(--bsm-muted)" }}>
                {hasFilters
                  ? "No log entries match the current filters."
                  : emptyMessage}
              </div>
            ) : (
              entries.map((entry) => {
                const lvlClass = `level-${String(entry.level || "info").toLowerCase()}`;
                return (
                  <article
                    key={`${entry.line_number}-${entry.timestamp || ""}`}
                    className={`log-entry-row ${lvlClass}`}
                  >
                    <div className="log-entry-meta">
                      <span className={`log-level-badge ${lvlClass}`}>
                        {entry.level}
                      </span>
                      {entry.timestamp && (
                        <span className="log-entry-time">
                          <Timestamp value={entry.timestamp} />
                        </span>
                      )}
                      <span className="log-entry-logger">{entry.logger}</span>
                      {logScope === "app" && entry.server_name && (
                        <span className="log-entry-server">
                          server={entry.server_name}
                        </span>
                      )}
                    </div>
                    <div className="log-entry-message">{entry.message}</div>
                    {entry.traceback && (
                      <details className="log-entry-traceback">
                        <summary>
                          {logScope === "server"
                            ? "Show details"
                            : "Show traceback"}
                        </summary>
                        <pre>{entry.traceback}</pre>
                      </details>
                    )}
                  </article>
                );
              })
            )}
          </div>

          {structuredData && (offset > 0 || structuredData.has_more) && (
            <nav className="log-pagination" aria-label="Log entry pages">
              <button
                type="button"
                className="action-button secondary"
                disabled={offset === 0 || entriesLoading}
                onClick={() =>
                  setOffset((prev) => Math.max(0, prev - PAGE_SIZE))
                }
              >
                Previous page
              </button>
              <span className="help-text">
                {entries.length > 0
                  ? `Entries ${offset + 1}–${offset + entries.length} of ${structuredData.total_matched}`
                  : `0 entries on this page (${structuredData.total_matched} total)`}
              </span>
              <button
                type="button"
                className="action-button secondary"
                disabled={!structuredData.has_more || entriesLoading}
                onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
              >
                Next page
              </button>
            </nav>
          )}
        </>
      ) : (
        <>
          {selectedFile && (
            <form
              className="log-filter-inputs"
              onSubmit={handleRawSearch}
              aria-label="Search log file"
            >
              <div className="log-search-input">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  className="form-input"
                  aria-label="Search selected log file"
                  placeholder={`Search inside ${selectedFile}…`}
                  value={rawSearchInput}
                  onChange={(e) => setRawSearchInput(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className="action-button secondary"
                disabled={rawSearchLoading || !rawSearchInput.trim()}
              >
                {rawSearchLoading ? "Searching…" : "Search file"}
              </button>
              {rawSearchResult && (
                <button
                  type="button"
                  className="action-button secondary"
                  onClick={clearRawSearch}
                >
                  <X size={14} aria-hidden="true" />
                  Clear search
                </button>
              )}
            </form>
          )}

          {rawSearchError && (
            <div role="alert" className="validation-error">
              {rawSearchError}
            </div>
          )}

          {rawSearchResult ? (
            <>
              <div className="log-status-row">
                <span role="status">
                  Found {rawSearchResult.total_matched} matching line(s) in{" "}
                  {rawSearchResult.filename}
                  {rawSearchResult.matches.length <
                  rawSearchResult.total_matched
                    ? ` (showing first ${rawSearchResult.matches.length})`
                    : ""}
                  {rawSearchResult.truncated ? " · tail truncated" : ""}
                </span>
              </div>
              <div
                className="log-search-matches"
                role="region"
                aria-label="Log search results"
                tabIndex={0}
              >
                {rawSearchResult.matches.length === 0 ? (
                  <div style={{ padding: "14px", color: "var(--bsm-muted)" }}>
                    No matching lines found.
                  </div>
                ) : (
                  rawSearchResult.matches.map((item) => (
                    <div
                      key={item.line_number}
                      className="log-search-match-row"
                    >
                      <span className="log-search-match-line-no">
                        {item.line_number}
                      </span>
                      <span className="log-search-match-text">{item.line}</span>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <LogViewer
              topic={topic}
              scope={scope}
              serverName={serverName}
              filename={!selectedFile || isSelectedActive ? null : selectedFile}
              label={label}
              emptyMessage={emptyMessage}
              refreshKey={refreshKey + localRefresh}
              style={style}
            />
          )}
        </>
      )}
    </div>
  );
}
