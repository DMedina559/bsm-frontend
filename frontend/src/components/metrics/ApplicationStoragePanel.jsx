import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  Database,
  FileText,
  HardDrive,
  Plug,
  RefreshCw,
  Server,
  Trash2,
} from "lucide-react";
import { callOperation } from "../../api/operations";
import { useAccess } from "../../app/useAccess";
import { useMetricFormat } from "../../app/useMetricFormat";
import { useDialog } from "../../contexts/DialogContext";
import { useToast } from "../../contexts/ToastContext";
import Timestamp from "../Timestamp";
import { LoadingState } from "../ui";

const DB_ENGINE_LABELS = {
  sqlite: "SQLite",
  mariadb: "MariaDB",
  mysql: "MySQL",
  postgresql: "PostgreSQL",
};

function formatDbEngine(dialect) {
  if (!dialect) return "Unknown";
  return (
    DB_ENGINE_LABELS[dialect.toLowerCase()] ||
    dialect.charAt(0).toUpperCase() + dialect.slice(1)
  );
}

function compactionLabelFor(dialect) {
  const key = String(dialect || "").toLowerCase();
  if (key === "sqlite") return "SQLite WAL checkpoint & VACUUM";
  if (key === "postgresql") return "PostgreSQL VACUUM ANALYZE";
  if (key === "mariadb" || key === "mysql") {
    return "Optimize tables (OPTIMIZE TABLE)";
  }
  return null;
}

const CATEGORY_COLORS = [
  "var(--bsm-accent)",
  "#3b82f6",
  "#10b981",
  "#14b8a6",
  "#f59e0b",
  "#f97316",
  "#8b5cf6",
  "#ec4899",
  "#ef4444",
  "#64748b",
  "#06b6d4",
];

export default function ApplicationStoragePanel() {
  const { can } = useAccess();
  const { bytes } = useMetricFormat();
  const { confirmAction = async () => true } = useDialog() || {};
  const { addToast = () => {} } = useToast() || {};

  const [storage, setStorage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyAction, setBusyAction] = useState(null);

  // Database maintenance state
  const [dbDays, setDbDays] = useState("30");
  const [dbOptions, setDbOptions] = useState({
    purge_audit_logs: false,
    purge_diagnostic_history: true,
    purge_scheduler_history: true,
    purge_expired_sessions: true,
    purge_auth_events: false,
    purge_player_sessions: false,
    purge_player_name_history: false,
    purge_player_moderation_events: false,
    purge_player_moderation_voided_only: false,
    vacuum: true,
  });
  const [dbPreview, setDbPreview] = useState(null);

  // Log pruning state
  const [logDays, setLogDays] = useState("30");
  const [logOptions, setLogOptions] = useState({
    include_app_logs: true,
    include_server_logs: true,
  });
  const [logPreview, setLogPreview] = useState(null);

  // Download cache pruning state
  const [downloadKeep, setDownloadKeep] = useState("3");

  const canManage = can("maintain_database_storage");
  const canPruneDownloads = can("prune_downloads");
  const canPruneBackups = can("prune_backups");

  const loadStorage = useCallback(async (refresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const data = await callOperation("get_application_storage", {
        ...(refresh ? { query: { refresh: true } } : {}),
      });
      setStorage(data);
    } catch (err) {
      setError(err.message || "Failed to load storage breakdown.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStorage(false);
  }, [loadStorage]);

  const categories = useMemo(() => {
    if (!storage) return [];
    const total = Math.max(1, storage.bsm_total_bytes || 0);
    return [
      {
        key: "servers",
        label: "Servers",
        bytes: storage.servers_total_bytes ?? 0,
      },
      {
        key: "backups",
        label: "Backups",
        bytes: storage.backups_total_bytes ?? 0,
      },
      {
        key: "content_worlds",
        label: "Content Worlds",
        bytes: storage.content_worlds_bytes ?? 0,
      },
      {
        key: "content_addons",
        label: "Content Addons",
        bytes: storage.content_addons_bytes ?? 0,
      },
      {
        key: "downloads_cache",
        label: "BDS Download Cache",
        bytes: storage.downloads_cache_bytes ?? 0,
      },
      {
        key: "downloads_custom",
        label: "Custom Install ZIPs",
        bytes: storage.downloads_custom_bytes ?? 0,
      },
      {
        key: "plugins",
        label: "Installed Plugins",
        bytes: storage.plugins_bytes ?? 0,
      },
      {
        key: "plugin_data",
        label: "Plugin Data",
        bytes: storage.plugin_data_bytes ?? 0,
      },
      {
        key: "database",
        label: "Database",
        bytes: storage.database?.total_bytes ?? 0,
      },
      {
        key: "app_logs",
        label: "Application Logs",
        bytes: storage.app_logs_bytes ?? 0,
      },
      { key: "themes", label: "Themes", bytes: storage.themes_bytes ?? 0 },
    ].map((item, idx) => ({
      ...item,
      color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
      percent: Math.round((item.bytes / total) * 1000) / 10,
    }));
  }, [storage]);

  const handleDbMaintenance = async (dryRun) => {
    const days = Math.max(0, Number.parseInt(dbDays, 10) || 0);
    const body = { ...dbOptions, older_than_days: days, dry_run: dryRun };
    if (
      !body.purge_audit_logs &&
      !body.purge_diagnostic_history &&
      !body.purge_scheduler_history &&
      !body.purge_expired_sessions &&
      !body.purge_auth_events &&
      !body.purge_player_sessions &&
      !body.purge_player_name_history &&
      !body.purge_player_moderation_events &&
      !body.vacuum
    ) {
      addToast("Select at least one database maintenance option.", "warning");
      return;
    }
    if (!dryRun) {
      const ok = await confirmAction({
        title: "Run database maintenance",
        message: `Permanently purge selected database records older than ${days} day(s)${body.vacuum ? " and run SQLite VACUUM" : ""}? This cannot be undone.`,
        confirmLabel: "Run maintenance",
        danger: true,
      });
      if (!ok) return;
    }
    setBusyAction(dryRun ? "db-preview" : "db-run");
    try {
      const res = await callOperation("maintain_database_storage", { body });
      setDbPreview(res);
      addToast(
        res.message ||
          (dryRun
            ? `Preview: ${res.total_rows_affected} row(s) eligible.`
            : `Purged ${res.total_rows_affected} row(s).`),
        dryRun ? "info" : "success",
      );
      if (!dryRun) void loadStorage(true);
    } catch (err) {
      addToast(err.message || "Database maintenance failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleLogPrune = async (dryRun) => {
    const days = Math.max(0, Number.parseInt(logDays, 10) || 0);
    const body = { ...logOptions, older_than_days: days, dry_run: dryRun };
    if (!body.include_app_logs && !body.include_server_logs) {
      addToast("Select application logs, server logs, or both.", "warning");
      return;
    }
    if (!dryRun) {
      const ok = await confirmAction({
        title: "Delete old rotated logs",
        message: `Permanently delete rotated log files older than ${days} day(s)? Active log files are preserved.`,
        confirmLabel: "Delete old logs",
        danger: true,
      });
      if (!ok) return;
    }
    setBusyAction(dryRun ? "log-preview" : "log-run");
    try {
      const res = await callOperation("prune_storage_logs", { body });
      setLogPreview(res);
      addToast(
        res.message ||
          (dryRun
            ? `Preview: ${res.files_matched} file(s) (${bytes(res.reclaimed_bytes)}).`
            : `Deleted ${res.files_deleted} file(s), reclaimed ${bytes(res.reclaimed_bytes)}.`),
        dryRun ? "info" : "success",
      );
      if (!dryRun) void loadStorage(true);
    } catch (err) {
      addToast(err.message || "Log pruning failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handlePurgePluginData = async (plugin) => {
    setBusyAction(`plugin:${plugin.plugin_name}`);
    try {
      const preview = await callOperation("purge_plugin_data", {
        path: { plugin_name: plugin.plugin_name },
        query: { dry_run: true },
      });
      if (!preview.files_count && !preview.reclaimed_bytes) {
        addToast(`No data files found for '${plugin.plugin_name}'.`, "info");
        return;
      }
      const ok = await confirmAction({
        title: plugin.is_orphaned
          ? `Remove orphaned plugin data: ${plugin.plugin_name}`
          : `Purge active plugin data: ${plugin.plugin_name}`,
        message: `Delete ${preview.files_count} file(s) (${bytes(preview.reclaimed_bytes)}) from '${plugin.plugin_name}' data directory?${
          plugin.is_orphaned
            ? " This plugin is no longer installed."
            : " WARNING: This plugin is currently installed and may lose saved state or settings."
        }`,
        confirmLabel: "Purge plugin data",
        danger: true,
      });
      if (!ok) return;
      const res = await callOperation("purge_plugin_data", {
        path: { plugin_name: plugin.plugin_name },
        query: { dry_run: false },
      });
      addToast(
        res.message ||
          `Purged ${bytes(res.reclaimed_bytes)} from ${plugin.plugin_name}.`,
        "success",
      );
      void loadStorage(true);
    } catch (err) {
      addToast(
        err.message || `Failed to purge data for ${plugin.plugin_name}.`,
        "error",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handlePruneDownloads = async () => {
    const keep = Math.max(0, Number.parseInt(downloadKeep, 10) || 0);
    const ok = await confirmAction({
      title: "Prune BDS download cache",
      message: `Remove older cached Bedrock release/preview ZIPs and keep only the newest ${keep} file(s) per channel? Custom install ZIPs are not affected.`,
      confirmLabel: "Prune downloads",
      danger: true,
    });
    if (!ok) return;
    setBusyAction("downloads");
    try {
      await callOperation("prune_downloads", {
        body: { directory: "release", keep },
      });
      await callOperation("prune_downloads", {
        body: { directory: "preview", keep },
      });
      addToast(
        "Download cache pruned for release and preview channels.",
        "success",
      );
      void loadStorage(true);
    } catch (err) {
      addToast(err.message || "Failed to prune download cache.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handlePruneServerBackups = async (serverName) => {
    const ok = await confirmAction({
      title: `Prune backups for ${serverName}`,
      message: `Apply configured backup retention policy to ${serverName} and remove expired backup archives?`,
      confirmLabel: "Prune backups",
      danger: true,
    });
    if (!ok) return;
    setBusyAction(`backup:${serverName}`);
    try {
      const res = await callOperation("prune_backups", {
        path: { server_name: serverName },
      });
      addToast(res?.message || `Pruned backups for ${serverName}.`, "success");
      void loadStorage(true);
    } catch (err) {
      addToast(
        err.message || `Failed to prune backups for ${serverName}.`,
        "error",
      );
    } finally {
      setBusyAction(null);
    }
  };

  if (loading && !storage) {
    return <LoadingState label="Scanning storage usage…" />;
  }

  if (error && !storage) {
    return (
      <div className="message-box message-error" role="alert">
        {error}
      </div>
    );
  }

  if (!storage) return null;

  const totalPluginBytes = Math.max(
    1,
    (storage.plugins_bytes ?? 0) + (storage.plugin_data_bytes ?? 0),
  );

  return (
    <div className="storage-console">
      <div className="monitor-live-strip">
        <div>
          <h2 className="monitor-view-title">Storage &amp; Maintenance</h2>
          <p className="monitor-muted">
            BSM total footprint:{" "}
            <strong>{bytes(storage.bsm_total_bytes ?? 0)}</strong>
            {storage.computed_at && (
              <>
                {" · "}Scanned <Timestamp value={storage.computed_at} />
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          className="action-button secondary"
          onClick={() => void loadStorage(true)}
          disabled={loading}
        >
          <RefreshCw size={15} aria-hidden="true" />
          {loading ? "Scanning…" : "Rescan Disk"}
        </button>
      </div>

      {/* 1. Host Disk Volumes */}
      {storage.disks?.length > 0 && (
        <section className="monitor-panel" aria-label="Host disk volumes">
          <h2>
            <HardDrive size={16} aria-hidden="true" /> Host Disk Volumes
          </h2>
          <div className="storage-disk-list">
            {storage.disks.map((disk) => {
              const level =
                disk.used_percent >= 90
                  ? "is-critical"
                  : disk.used_percent >= 80
                    ? "is-warning"
                    : "";
              return (
                <div className="storage-disk-card" key={disk.label}>
                  <div className="storage-disk-header">
                    <strong>{disk.label}</strong>
                    <span className="monitor-muted">
                      {bytes(disk.free_bytes)} free of {bytes(disk.total_bytes)}{" "}
                      ({disk.used_percent}% used)
                    </span>
                  </div>
                  <div
                    className="storage-bar-track"
                    role="progressbar"
                    aria-valuenow={Math.round(disk.used_percent)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${disk.label} disk usage`}
                  >
                    <div
                      className={`storage-bar-fill ${level}`.trim()}
                      style={{ width: `${Math.min(100, disk.used_percent)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. Separate Category Breakdown */}
      <section
        className="monitor-panel"
        aria-label="Storage category breakdown"
      >
        <h2>Storage Breakdown</h2>
        <div className="storage-stacked-bar" aria-hidden="true">
          {categories
            .filter((c) => c.bytes > 0)
            .map((cat) => (
              <div
                key={cat.key}
                className="storage-stacked-segment"
                style={{
                  width: `${Math.max(1.5, cat.percent)}%`,
                  backgroundColor: cat.color,
                }}
                title={`${cat.label}: ${bytes(cat.bytes)} (${cat.percent}%)`}
              />
            ))}
        </div>
        <dl className="monitor-detail-grid storage-category-grid">
          {categories.map((cat) => (
            <div key={cat.key}>
              <dt className="storage-category-label">
                <span
                  className="storage-swatch"
                  style={{ backgroundColor: cat.color }}
                  aria-hidden="true"
                />
                {cat.label}
              </dt>
              <dd>
                {bytes(cat.bytes)}{" "}
                <span className="storage-pct">({cat.percent}%)</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 3. Ranked Server Breakdown */}
      <section className="monitor-panel" aria-label="Server storage breakdown">
        <h2>
          <Server size={16} aria-hidden="true" /> Servers (Largest First)
        </h2>
        {storage.servers?.length > 0 ? (
          <div className="table-responsive-wrapper">
            <table className="server-table">
              <thead>
                <tr>
                  <th>Server</th>
                  <th>Total</th>
                  <th>Active World</th>
                  <th>Addons</th>
                  <th>Backups</th>
                  {canPruneBackups && (
                    <th className="actions-column">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {storage.servers.map((srv) => (
                  <tr key={srv.server_name}>
                    <td>
                      <strong>{srv.server_name}</strong>
                    </td>
                    <td>{bytes(srv.total_bytes)}</td>
                    <td>
                      {bytes(srv.active_world_bytes)}
                      {srv.active_world_name && (
                        <span className="storage-subtext">
                          {" "}
                          ({srv.active_world_name})
                        </span>
                      )}
                    </td>
                    <td>{bytes(srv.addons_bytes)}</td>
                    <td>
                      {bytes(srv.backups_bytes)}
                      <span className="storage-subtext">
                        {" "}
                        ({srv.backups_count})
                      </span>
                    </td>
                    {canPruneBackups && (
                      <td className="actions-column">
                        <button
                          type="button"
                          className="action-button secondary compact"
                          disabled={
                            busyAction !== null || srv.backups_count === 0
                          }
                          onClick={() =>
                            void handlePruneServerBackups(srv.server_name)
                          }
                        >
                          <Archive size={13} aria-hidden="true" />
                          Prune Backups
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="monitor-muted">No installed servers found.</p>
        )}
      </section>

      {/* 4. Ranked Plugin & Plugin Data Breakdown */}
      <section className="monitor-panel" aria-label="Plugin storage breakdown">
        <h2>
          <Plug size={16} aria-hidden="true" /> Plugins &amp; Plugin Data
          (Largest First)
        </h2>
        {storage.plugins?.length > 0 ? (
          <div className="table-responsive-wrapper">
            <table className="server-table">
              <thead>
                <tr>
                  <th>Plugin</th>
                  <th>Installed</th>
                  <th>Data</th>
                  <th>Total</th>
                  {canManage && <th className="actions-column">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {storage.plugins.map((plug) => {
                  const pct = Math.round(
                    ((plug.total_bytes || 0) / totalPluginBytes) * 100,
                  );
                  return (
                    <tr key={plug.plugin_name}>
                      <td>
                        <div className="storage-plugin-name">
                          <strong>{plug.plugin_name}</strong>
                          <span
                            className={`storage-source-badge ${plug.is_orphaned ? "is-orphaned" : ""}`.trim()}
                          >
                            {plug.is_orphaned
                              ? "Orphaned"
                              : plug.source === "builtin"
                                ? "Built-in"
                                : "User"}
                          </span>
                        </div>
                      </td>
                      <td>{bytes(plug.code_bytes)}</td>
                      <td>{bytes(plug.data_bytes)}</td>
                      <td>
                        {bytes(plug.total_bytes)}{" "}
                        <span className="storage-pct">({pct}%)</span>
                      </td>
                      {canManage && (
                        <td className="actions-column">
                          <button
                            type="button"
                            className="action-button danger-button compact"
                            disabled={
                              busyAction !== null || plug.data_bytes === 0
                            }
                            onClick={() => void handlePurgePluginData(plug)}
                          >
                            <Trash2 size={13} aria-hidden="true" />
                            {plug.is_orphaned ? "Remove Orphan" : "Purge Data"}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="monitor-muted">No plugin storage detected.</p>
        )}
      </section>

      {/* 5. Database Storage & Maintenance */}
      <section className="monitor-panel" aria-label="Database storage">
        <div className="storage-db-heading">
          <h2>
            <Database size={16} aria-hidden="true" /> Database
          </h2>
          <span
            className="storage-db-badge"
            title={`Active database engine: ${formatDbEngine(storage.database?.dialect)}`}
          >
            {formatDbEngine(storage.database?.dialect)}
          </span>
        </div>
        <dl className="monitor-detail-grid">
          <div>
            <dt>Total DB Footprint</dt>
            <dd>{bytes(storage.database?.total_bytes ?? 0)}</dd>
          </div>
          {storage.database?.is_sqlite && (
            <>
              <div>
                <dt>Main File (.db)</dt>
                <dd>{bytes(storage.database?.db_bytes ?? 0)}</dd>
              </div>
              <div>
                <dt>WAL Journal (-wal)</dt>
                <dd>{bytes(storage.database?.wal_bytes ?? 0)}</dd>
              </div>
            </>
          )}
          {(storage.database?.tables ?? []).map((tbl) => (
            <div key={tbl.table_name}>
              <dt>{tbl.table_name}</dt>
              <dd>{tbl.row_count.toLocaleString()} rows</dd>
            </div>
          ))}
        </dl>

        {canManage && (
          <div className="storage-maintenance-box">
            <h3>Database Cleanup &amp; Compaction</h3>
            <div className="storage-maintenance-controls">
              <label className="storage-inline-field">
                <span>Purge rows older than (days):</span>
                <input
                  type="number"
                  min="0"
                  max="3650"
                  className="form-input storage-days-input"
                  value={dbDays}
                  onChange={(e) => setDbDays(e.target.value)}
                />
              </label>
              <div className="storage-checkbox-grid">
                {[
                  ["purge_diagnostic_history", "Diagnostic history"],
                  ["purge_scheduler_history", "Completed scheduler runs"],
                  ["purge_expired_sessions", "Expired / revoked sessions"],
                  ["purge_audit_logs", "Audit logs"],
                  ["purge_auth_events", "Auth security events"],
                  ["purge_player_sessions", "Player sessions"],
                  ["purge_player_name_history", "Player name history"],
                  ["purge_player_moderation_events", "Player moderation logs"],
                  ...(dbOptions.purge_player_moderation_events
                    ? [
                        [
                          "purge_player_moderation_voided_only",
                          "Voided moderation logs only",
                        ],
                      ]
                    : []),
                  ...(compactionLabelFor(storage.database?.dialect)
                    ? [
                        [
                          "vacuum",
                          compactionLabelFor(storage.database?.dialect),
                        ],
                      ]
                    : []),
                ].map(([key, label]) => (
                  <label key={key} className="storage-checkbox-item">
                    <input
                      type="checkbox"
                      checked={Boolean(dbOptions[key])}
                      onChange={(e) =>
                        setDbOptions((prev) => ({
                          ...prev,
                          [key]: e.target.checked,
                        }))
                      }
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              <div className="storage-action-row">
                <button
                  type="button"
                  className="action-button secondary"
                  disabled={busyAction !== null}
                  onClick={() => void handleDbMaintenance(true)}
                >
                  Preview (Dry Run)
                </button>
                <button
                  type="button"
                  className="action-button danger-button"
                  disabled={busyAction !== null}
                  onClick={() => void handleDbMaintenance(false)}
                >
                  Run Maintenance
                </button>
              </div>
              {dbPreview && (
                <p className="monitor-muted" role="status">
                  {dbPreview.message}
                  {dbPreview.reclaimed_bytes > 0 &&
                    ` Reclaimed ${bytes(dbPreview.reclaimed_bytes)}.`}
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 6. Cache & Log Cleanup Operations */}
      {(canPruneDownloads || canManage) && (
        <section className="monitor-panel" aria-label="Cleanup operations">
          <h2>
            <FileText size={16} aria-hidden="true" /> Cache &amp; Log Cleanup
          </h2>
          <div className="storage-cleanup-grid">
            {canPruneDownloads && (
              <div className="storage-maintenance-box">
                <h3>BDS Download Cache</h3>
                <p className="monitor-muted">
                  Currently using {bytes(storage.downloads_cache_bytes ?? 0)}{" "}
                  across cached release/preview ZIPs.
                </p>
                <div className="storage-action-row">
                  <label className="storage-inline-field">
                    <span>Keep newest:</span>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      className="form-input storage-days-input"
                      value={downloadKeep}
                      onChange={(e) => setDownloadKeep(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="action-button danger-button"
                    disabled={busyAction !== null}
                    onClick={() => void handlePruneDownloads()}
                  >
                    Prune Downloads
                  </button>
                </div>
              </div>
            )}

            {canManage && (
              <div className="storage-maintenance-box">
                <h3>Old Rotated Logs</h3>
                <div className="storage-checkbox-grid">
                  <label className="storage-checkbox-item">
                    <input
                      type="checkbox"
                      checked={logOptions.include_app_logs}
                      onChange={(e) =>
                        setLogOptions((prev) => ({
                          ...prev,
                          include_app_logs: e.target.checked,
                        }))
                      }
                    />
                    <span>Application logs</span>
                  </label>
                  <label className="storage-checkbox-item">
                    <input
                      type="checkbox"
                      checked={logOptions.include_server_logs}
                      onChange={(e) =>
                        setLogOptions((prev) => ({
                          ...prev,
                          include_server_logs: e.target.checked,
                        }))
                      }
                    />
                    <span>Server logs</span>
                  </label>
                </div>
                <div className="storage-action-row">
                  <label className="storage-inline-field">
                    <span>Older than (days):</span>
                    <input
                      type="number"
                      min="0"
                      max="3650"
                      className="form-input storage-days-input"
                      value={logDays}
                      onChange={(e) => setLogDays(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="action-button secondary"
                    disabled={busyAction !== null}
                    onClick={() => void handleLogPrune(true)}
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    className="action-button danger-button"
                    disabled={busyAction !== null}
                    onClick={() => void handleLogPrune(false)}
                  >
                    Delete Old Logs
                  </button>
                </div>
                {logPreview && (
                  <p className="monitor-muted" role="status">
                    {logPreview.message} ({bytes(logPreview.reclaimed_bytes)})
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
