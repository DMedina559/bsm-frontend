import React, { useMemo } from "react";
import Timestamp from "../Timestamp";
import { formatRelativeTime } from "../../utils/time";

const RESOLVABLE_ACTIONS = new Set(["warn", "ban", "kick"]);
const AUDIT_ACTIONS = new Set(["dispute", "void", "restore"]);
const AUDIT_EVENT_RE = /^Event #(\d+)(?::\s*(.*)|\s+(.*))?$/;

const AUDIT_LABELS = {
  dispute: "Disputed",
  void: "Voided",
  restore: "Restored",
};

function parseAuditReference(ev) {
  if (!AUDIT_ACTIONS.has(ev.action) || typeof ev.reason !== "string") {
    return null;
  }
  const match = ev.reason.match(AUDIT_EVENT_RE);
  if (!match) return null;
  const parentId = Number(match[1]);
  if (!Number.isFinite(parentId)) return null;
  const note = (match[2] || "").trim();
  return { parentId, note };
}

export function ModerationEventList({
  events = [],
  canManage = false,
  disabled = false,
  onUpdateStatus = null,
  showActor = true,
}) {
  const { primaryEvents, timelineByParent } = useMemo(() => {
    const parentIds = new Set(
      events.filter((ev) => !AUDIT_ACTIONS.has(ev.action)).map((ev) => ev.id),
    );
    const grouped = new Map();
    const primary = [];

    for (const ev of events) {
      const ref = parseAuditReference(ev);
      if (ref && parentIds.has(ref.parentId)) {
        const list = grouped.get(ref.parentId) || [];
        list.push({ ...ev, _auditNote: ref.note });
        grouped.set(ref.parentId, list);
      } else {
        primary.push(ev);
      }
    }

    // Order each parent's nested timeline oldest -> newest
    for (const [pid, list] of grouped.entries()) {
      list.sort((a, b) => {
        const ta = new Date(a.created_at || 0).getTime();
        const tb = new Date(b.created_at || 0).getTime();
        return ta !== tb ? ta - tb : a.id - b.id;
      });
      grouped.set(pid, list);
    }

    return { primaryEvents: primary, timelineByParent: grouped };
  }, [events]);

  if (!primaryEvents.length) {
    return (
      <p className="global-players-history-empty">
        No moderation events recorded for this player.
      </p>
    );
  }

  return (
    <div className="moderation-event-list">
      {primaryEvents.map((ev) => {
        const isResolvable = RESOLVABLE_ACTIONS.has(ev.action);
        const evStatus = ev.status || "active";
        const timeline = timelineByParent.get(ev.id) || [];
        return (
          <article
            key={ev.id}
            className={`moderation-event-card${
              isResolvable && evStatus === "voided"
                ? " moderation-event-card-voided"
                : ""
            }`}
          >
            <div className="moderation-event-card-header">
              <div className="moderation-event-card-badges">
                <span className="global-players-badge global-players-badge-muted">
                  {ev.action}
                </span>
                {isResolvable && (
                  <span
                    className={`moderation-status-badge moderation-status-${evStatus}`}
                  >
                    {evStatus}
                  </span>
                )}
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
              {timeline.length > 0 ? (
                <ol className="moderation-timeline" aria-label="Status history">
                  {timeline.map((step) => (
                    <li
                      key={step.id}
                      className={`moderation-timeline-item is-${step.action}`}
                    >
                      <span
                        className="moderation-timeline-dot"
                        aria-hidden="true"
                      />
                      <div className="moderation-timeline-content">
                        <div className="moderation-timeline-meta">
                          <strong>
                            {AUDIT_LABELS[step.action] || step.action}
                          </strong>
                          {step.actor_username && (
                            <span>by {step.actor_username}</span>
                          )}
                          <span className="moderation-timeline-time">
                            <Timestamp value={step.created_at} />
                          </span>
                        </div>
                        {step._auditNote && (
                          <p className="moderation-timeline-note">
                            {step._auditNote}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                isResolvable &&
                (ev.resolution_note || ev.resolved_by) && (
                  <div className="moderation-resolution-callout">
                    {ev.resolved_by && <strong>{ev.resolved_by}: </strong>}
                    <span>{ev.resolution_note || `Marked as ${evStatus}`}</span>
                  </div>
                )
              )}
            </div>

            <div className="moderation-event-card-footer">
              {showActor && (
                <span className="moderation-event-actor">
                  By {ev.actor_username || "system"}
                </span>
              )}
              {isResolvable && evStatus === "voided" && (
                <span className="moderation-event-scope">
                  Permanently voided
                </span>
              )}
              {isResolvable &&
                evStatus !== "voided" &&
                canManage &&
                onUpdateStatus && (
                  <div className="moderation-status-actions">
                    {evStatus === "active" && (
                      <button
                        type="button"
                        className="action-button secondary-button compact"
                        disabled={disabled}
                        onClick={() => onUpdateStatus(ev.id, "disputed")}
                      >
                        Dispute
                      </button>
                    )}
                    {evStatus === "disputed" && (
                      <button
                        type="button"
                        className="action-button secondary-button compact"
                        disabled={disabled}
                        onClick={() => onUpdateStatus(ev.id, "active")}
                      >
                        Restore
                      </button>
                    )}
                    <button
                      type="button"
                      className="action-button secondary-button compact"
                      disabled={disabled}
                      onClick={() => onUpdateStatus(ev.id, "voided")}
                    >
                      Void
                    </button>
                  </div>
                )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
