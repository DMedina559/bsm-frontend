import React from "react";
import { Link } from "react-router-dom";
import Timestamp from "../Timestamp";

export default function BackupHealthCard({
  health,
  canManageSettings,
  onShowFailed,
  formatBytes,
}) {
  if (!health) return null;

  return (
    <section className="card backup-health" aria-label="Backup health">
      <div className="backup-section-heading">
        <h2>Recovery readiness</h2>
        <span className="backup-readiness">
          {health.readiness ?? "Checking"}
        </span>
      </div>
      <ul>
        {(health.readiness_reasons ?? []).map((reason) => (
          <li key={reason}>
            {reason}
            {canManageSettings &&
            /destination|external|key|scheduled/.test(reason.toLowerCase()) ? (
              <Link to="/bsm-settings?tab=backups"> Review settings</Link>
            ) : /verification/.test(reason.toLowerCase()) ? (
              <button
                type="button"
                className="action-button secondary"
                onClick={onShowFailed}
              >
                Show affected archives
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <dl className="backup-stats">
        <div>
          <dt>Recovery points</dt>
          <dd>{health.count}</dd>
        </div>
        <div>
          <dt>Storage used</dt>
          <dd>{formatBytes(health.total_bytes)}</dd>
        </div>
        <div>
          <dt>Last backup</dt>
          <dd>
            {health.last_success_at ? (
              <Timestamp value={health.last_success_at} />
            ) : (
              "Never"
            )}
          </dd>
        </div>
        <div>
          <dt>Last verified</dt>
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
