import React from "react";
import Timestamp from "../Timestamp";
import { formatRelativeTime } from "../../utils/time";

export function ModerationEventList({
  events = [],
  canManage = false,
  disabled = false,
  onUpdateStatus = null,
}) {
  if (!events.length) {
    return (
      <p className="global-players-history-empty">
        No moderation events recorded for this player.
      </p>
    );
  }

  return (
    <div className="moderation-event-list">
      {events.map((ev) => {
        const evStatus = ev.status || "active";
        return (
          <article
            key={ev.id}
            className={`moderation-event-card${
              evStatus === "voided" ? " moderation-event-card-voided" : ""
            }`}
          >
            <div className="moderation-event-card-header">
              <div className="moderation-event-card-badges">
                <span className="global-players-badge global-players-badge-muted">
                  {ev.action}
                </span>
                <span
                  className={`moderation-status-badge moderation-status-${evStatus}`}
                >
                  {evStatus}
                </span>
                <span className="moderation-event-scope">
                  {ev.server_name || "Global"}
                </span>
              </div>
              <span className="moderation-event-time">
                <Timestamp value={ev.created_at} />
              </span>
            </div>

            <div className="moderation-event-card-body">
              <p className="moderation-event-reason">
                {ev.reason || "No reason provided."}
              </p>
              {ev.expires_at && (
                <p className="moderation-event-expiry">
                  Expires {formatRelativeTime(ev.expires_at)}
                </p>
              )}
              {(ev.resolution_note || ev.resolved_by) && (
                <div className="moderation-resolution-callout">
                  {ev.resolved_by && <strong>{ev.resolved_by}: </strong>}
                  <span>{ev.resolution_note || `Marked as ${evStatus}`}</span>
                </div>
              )}
            </div>

            <div className="moderation-event-card-footer">
              <span className="moderation-event-actor">
                By {ev.actor_username || "system"}
              </span>
              {canManage && onUpdateStatus && (
                <div className="moderation-status-actions">
                  {evStatus !== "disputed" && (
                    <button
                      type="button"
                      className="action-button secondary-button compact"
                      disabled={disabled}
                      onClick={() => onUpdateStatus(ev.id, "disputed")}
                    >
                      Dispute
                    </button>
                  )}
                  {evStatus !== "voided" && (
                    <button
                      type="button"
                      className="action-button secondary-button compact"
                      disabled={disabled}
                      onClick={() => onUpdateStatus(ev.id, "voided")}
                    >
                      Void
                    </button>
                  )}
                  {evStatus !== "active" && (
                    <button
                      type="button"
                      className="action-button secondary-button compact"
                      disabled={disabled}
                      onClick={() => onUpdateStatus(ev.id, "active")}
                    >
                      Restore
                    </button>
                  )}
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
