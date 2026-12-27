import React from "react";
import { Link } from "react-router-dom";
import { Archive, Clock, HardDrive, ShieldCheck } from "lucide-react";
import Timestamp from "../Timestamp";

function readinessTone(readiness) {
  const normalized = String(readiness || "").toLowerCase();
  if (normalized === "ready" || normalized === "healthy") return "is-ready";
  if (normalized === "unavailable" || normalized === "failed")
    return "is-unavailable";
  return "is-warning";
}

export default function BackupHealthCard({
  health,
  canManageSettings,
  onShowFailed,
  formatBytes,
}) {
  if (!health) return null;

  const readiness = health.readiness ?? "Checking";
  const reasons = health.readiness_reasons ?? [];

  return (
    <section
      className="backup-health backup-monitor-card"
      aria-label="Backup health"
    >
      <div className="backup-monitor-header">
        <div className="backup-monitor-title">
          <ShieldCheck size={18} aria-hidden="true" />
          <h2>Recovery readiness</h2>
        </div>
        <span className={`backup-readiness ${readinessTone(readiness)}`}>
          {readiness}
        </span>
      </div>
      {reasons.length > 0 && (
        <ul className="backup-readiness-reasons">
          {reasons.map((reason) => (
            <li key={reason}>
              <span>{reason}</span>
              {canManageSettings &&
              /destination|external|key|scheduled/.test(
                reason.toLowerCase(),
              ) ? (
                <Link to="/bsm-settings?tab=backups">Review settings</Link>
              ) : /verification/.test(reason.toLowerCase()) ? (
                <button
                  type="button"
                  className="action-button secondary compact"
                  onClick={onShowFailed}
                >
                  Show affected archives
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <dl className="backup-stats">
        <div className="backup-stat-tile">
          <dt>
            <Archive size={13} aria-hidden="true" />
            <span>Recovery points</span>
          </dt>
          <dd>{health.count}</dd>
        </div>
        <div className="backup-stat-tile">
          <dt>
            <HardDrive size={13} aria-hidden="true" />
            <span>Storage used</span>
          </dt>
          <dd>{formatBytes(health.total_bytes)}</dd>
        </div>
        <div className="backup-stat-tile">
          <dt>
            <Clock size={13} aria-hidden="true" />
            <span>Last backup</span>
          </dt>
          <dd>
            {health.last_success_at ? (
              <Timestamp value={health.last_success_at} />
            ) : (
              "Never"
            )}
          </dd>
        </div>
        <div className="backup-stat-tile">
          <dt>
            <ShieldCheck size={13} aria-hidden="true" />
            <span>Last verified</span>
          </dt>
          <dd>
            {health.last_verified_at ? (
              <Timestamp value={health.last_verified_at} />
            ) : (
              "Never"
            )}
          </dd>
        </div>
      </dl>
      <details className="backup-health-details">
        <summary>Recovery and destination details</summary>
        {health.recovery_backup_id && (
          <p>
            Latest usable recovery point:{" "}
            <code>{health.recovery_backup_id}</code>
          </p>
        )}
        {health.drill && (
          <p>
            Last isolated drill: {health.drill.status} ·{" "}
            <Timestamp value={health.drill.checked_at} /> ·{" "}
            {health.drill.checked_files ?? 0} files checked
          </p>
        )}
        {Object.entries(health.destinations ?? {}).map(
          ([name, destination]) => (
            <p key={name}>
              {name}:{" "}
              {!destination.enabled
                ? "Disabled"
                : !destination.available
                  ? "Unavailable"
                  : `${formatBytes(destination.available_bytes)} free${destination.low_space ? " — low space" : ""}`}
            </p>
          ),
        )}
      </details>
      {(health.failed_count > 0 || health.destination_failures > 0) && (
        <p className="message-warning" role="alert">
          {health.failed_count} failed verification ·{" "}
          {health.destination_failures} destination copies need attention
        </p>
      )}
      {!!health.missing_key_ids?.length && (
        <p role="alert">
          Recovery keys are missing for {health.missing_key_ids.join(", ")}. Use
          their emergency kits.
        </p>
      )}
      {!!health.older_key_ids?.length && (
        <p>
          Older backups still require {health.older_key_ids.length} previous
          encryption keys. Keep their emergency kits.
        </p>
      )}
      {health.schedule && (
        <p>
          Schedule: {health.schedule.enabled ? "Enabled" : "Paused"}. Next run:{" "}
          {health.schedule.next_run_at ? (
            <Timestamp value={health.schedule.next_run_at} />
          ) : (
            "None"
          )}
          . Last result: {health.schedule.last_status ?? "Not run"}.{" "}
          {health.schedule.last_error ?? ""}
        </p>
      )}
      {health.last_error && <p role="alert">{health.last_error}</p>}
    </section>
  );
}
