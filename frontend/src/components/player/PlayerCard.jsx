import React, { memo } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Ban,
  Clock,
  FileText,
  History,
  Link2,
  MessageSquare,
  Pencil,
  Server,
  ShieldAlert,
  Tag,
  Trash2,
  UserMinus,
} from "lucide-react";
import { formatRelativeTime, timestampDetails } from "../../utils/time";
import "../../styles/server-card.css";

function getInitials(name, alias) {
  const src = (name || alias || "?").trim();
  if (!src) return "?";
  const parts = src.split(/[\s_-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

function PlayerCard({
  player,
  globalBan = null,
  compact = false,
  selected = false,
  canSelect = false,
  canViewHistory = false,
  canViewModeration = false,
  canEdit = false,
  canRemove = false,
  canMessage = false,
  canKick = false,
  canTransfer = false,
  busy = false,
  onToggleSelect,
  onOpenProfile,
  onOpenServer,
  onOpenHistory,
  onOpenModeration,
  onEdit,
  onRemove,
  onMessage,
  onKick,
  onTransfer,
}) {
  const isOnline = Boolean(player.isOnline);
  const isPending = !player.xuid;
  const isBanned = Boolean(globalBan);
  const statusKey = isOnline
    ? "online"
    : isBanned
      ? "banned"
      : isPending
        ? "pending"
        : "offline";
  const statusLabel = isOnline
    ? `Online · ${player.onlineServers.join(", ") || "server"}`
    : isBanned
      ? "Globally Banned"
      : isPending
        ? "Pending"
        : "Offline";
  const primaryServer = player.onlineServers?.[0] || null;
  const displayName = player.name || player.xuid || "Unknown player";

  const stopAnd = (fn) => (e) => {
    e.stopPropagation();
    fn?.();
  };

  return (
    <article
      className={`server-card overview-server-card player-fleet-card is-status-${statusKey}${compact ? " is-compact" : ""}${selected ? " is-selected" : ""}`}
      aria-label={`${displayName} player`}
    >
      {typeof player.id === "number" && (
        <button
          type="button"
          className="server-card-open"
          onClick={() => onOpenProfile?.(player)}
          aria-label={`Open ${displayName} profile`}
        />
      )}

      <div className="card-header overview-card-header player-card-header">
        <div
          className={`player-card-avatar is-${statusKey}`}
          aria-hidden="true"
        >
          {getInitials(player.name, player.alias)}
        </div>

        <div className="overview-server-identity player-card-identity">
          <div className="player-card-title-row">
            <h3 title={displayName}>{displayName}</h3>
            {player.alias && (
              <span className="player-card-alias" title="Administrative alias">
                <Tag size={11} aria-hidden="true" /> {player.alias}
              </span>
            )}
          </div>
          <div className="overview-server-status-row">
            <div
              className={`overview-server-status player-card-status-${statusKey}`}
            >
              <span className="overview-status-dot" aria-hidden="true" />
              <span>{statusLabel}</span>
            </div>
            {isOnline && isBanned && (
              <span className="player-card-ban-pill">
                <Ban size={11} aria-hidden="true" /> BANNED
              </span>
            )}
            {(player.active_warnings || 0) > 0 && (
              <span
                className="player-card-warn-pill"
                title={`${player.active_warnings} active warning${player.active_warnings === 1 ? "" : "s"}`}
              >
                <AlertTriangle size={11} aria-hidden="true" />{" "}
                {player.active_warnings}
              </span>
            )}
            {player.linkedUsername && (
              <span
                className="player-card-linked-pill"
                title={`Linked BSM account: ${player.linkedUsername}`}
              >
                <Link2 size={11} aria-hidden="true" />@{player.linkedUsername}
              </span>
            )}
          </div>
        </div>

        {canSelect && typeof player.id === "number" && (
          <label
            className="player-card-select"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              type="checkbox"
              checked={selected}
              onChange={() => onToggleSelect?.(player.id)}
              aria-label={`Select ${displayName}`}
            />
          </label>
        )}
      </div>

      <div className="player-card-body">
        <div className="player-card-meta-row">
          <Server
            size={13}
            aria-hidden="true"
            className="player-card-meta-icon"
          />
          {isOnline ? (
            <div className="player-card-server-pills">
              {player.onlineServers.map((srv) => (
                <button
                  key={srv}
                  type="button"
                  className="player-card-server-pill"
                  onClick={stopAnd(() => onOpenServer?.(srv))}
                  title={`Open ${srv} monitor`}
                >
                  {srv}
                </button>
              ))}
            </div>
          ) : player.last_server ? (
            <span className="player-card-meta-text">
              Last on <strong>{player.last_server}</strong>
            </span>
          ) : (
            <span className="player-card-meta-muted">
              No server activity yet
            </span>
          )}
        </div>

        <div className="player-card-meta-row">
          <Clock
            size={13}
            aria-hidden="true"
            className="player-card-meta-icon"
          />
          {isOnline && player.last_seen_at ? (
            <span
              className="player-card-meta-text"
              title={timestampDetails(player.last_seen_at)}
            >
              Active · joined {formatRelativeTime(player.last_seen_at)}
            </span>
          ) : player.last_seen_at ? (
            <span
              className="player-card-meta-text"
              title={timestampDetails(player.last_seen_at)}
            >
              Last seen {formatRelativeTime(player.last_seen_at)}
            </span>
          ) : (
            <span className="player-card-meta-muted">Never seen online</span>
          )}
        </div>

        {!compact && (
          <div className="player-card-meta-row">
            <span className="mono-text player-card-xuid">
              {player.xuid ? `XUID ${player.xuid}` : "Pending XUID"}
            </span>
          </div>
        )}

        {!compact && globalBan && (
          <div className="player-card-ban-note">
            <Ban size={12} aria-hidden="true" />
            <span>
              {globalBan.reason || "Globally banned"}
              {globalBan.expires_at
                ? ` · expires ${formatRelativeTime(globalBan.expires_at)}`
                : " · permanent"}
            </span>
          </div>
        )}

        {!compact &&
          Array.isArray(player.groups) &&
          player.groups.length > 0 && (
            <div className="player-card-groups">
              {player.groups.map((grp) => (
                <span
                  key={grp.id}
                  className="player-card-group-chip"
                  style={
                    grp.color
                      ? { borderColor: grp.color, color: grp.color }
                      : undefined
                  }
                >
                  {grp.name}
                </span>
              ))}
            </div>
          )}

        {!compact && player.notes && (
          <div className="player-card-notes" title={player.notes}>
            <FileText size={12} aria-hidden="true" />
            <span>{player.notes}</span>
          </div>
        )}
      </div>

      <div className="player-card-actions" onClick={(e) => e.stopPropagation()}>
        {isOnline && primaryServer && (
          <>
            {canMessage && (
              <button
                type="button"
                className="action-button secondary compact"
                disabled={busy}
                onClick={stopAnd(() => onMessage?.(player, primaryServer))}
                title={`Message ${displayName} on ${primaryServer}`}
              >
                <MessageSquare size={13} aria-hidden="true" /> Message
              </button>
            )}
            {canTransfer && (
              <button
                type="button"
                className="action-button secondary compact"
                disabled={busy}
                onClick={stopAnd(() => onTransfer?.(player, primaryServer))}
                title={`Transfer ${displayName} from ${primaryServer}`}
              >
                <ArrowRightLeft size={13} aria-hidden="true" /> Transfer
              </button>
            )}
            {canKick && (
              <button
                type="button"
                className="action-button danger-button compact"
                disabled={busy}
                onClick={stopAnd(() => onKick?.(player, primaryServer))}
                title={`Kick ${displayName} from ${primaryServer}`}
              >
                <UserMinus size={13} aria-hidden="true" /> Kick
              </button>
            )}
          </>
        )}

        {canViewHistory && typeof player.id === "number" && (
          <button
            type="button"
            className="action-button secondary compact"
            disabled={busy}
            onClick={stopAnd(() => onOpenHistory?.(player))}
            title={`View session history for ${displayName}`}
            aria-label={`History for ${displayName}`}
          >
            <History size={13} aria-hidden="true" /> History
          </button>
        )}

        {canViewModeration && typeof player.id === "number" && (
          <button
            type="button"
            className="action-button secondary compact"
            disabled={busy}
            onClick={stopAnd(() => onOpenModeration?.(player))}
            title={`Moderation & bans for ${displayName}`}
            aria-label={`Moderation for ${displayName}`}
          >
            <ShieldAlert size={13} aria-hidden="true" /> Moderate
          </button>
        )}

        {canEdit && (
          <button
            type="button"
            className="action-button secondary compact"
            disabled={busy}
            onClick={stopAnd(() => onEdit?.(player))}
            title={`Edit ${displayName}`}
            aria-label={`Edit ${displayName}`}
          >
            <Pencil size={13} aria-hidden="true" /> Edit
          </button>
        )}

        {canRemove && typeof player.id === "number" && (
          <button
            type="button"
            className="action-button danger-button compact"
            disabled={busy}
            onClick={stopAnd(() => onRemove?.(player))}
            title={`Remove ${displayName}`}
            aria-label={`Remove ${displayName}`}
          >
            <Trash2 size={13} aria-hidden="true" />
          </button>
        )}
      </div>
    </article>
  );
}

export default memo(PlayerCard);
