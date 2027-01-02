import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Ban,
  Clock,
  History,
  RefreshCw,
  Server,
  Shield,
  ShieldAlert,
  Sparkles,
  User,
} from "lucide-react";
import { callOperation } from "../api/operations";
import Timestamp from "../components/Timestamp";
import { ModerationEventList } from "../components/player/ModerationEventList";
import { EmptyState, LoadingState } from "../components/ui";
import { formatDuration, formatRelativeTime } from "../utils/time";
import "./GlobalPlayers.css";
import "./PlayerDetail.css";

function getInitials(name) {
  const src = (name || "?").trim();
  if (!src) return "?";
  const parts = src.split(/[\s_-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

export default function MyPlayerProfile() {
  const [profiles, setProfiles] = useState(/** @type {any[]} */ ([]));
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [activeTab, setActiveTab] = useState(
    /** @type {"overview" | "sessions" | "access" | "moderation"} */ (
      "overview"
    ),
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await callOperation("get_my_player_profile");
      setProfiles(res?.players ?? []);
      setSelectedIndex(0);
    } catch (err) {
      setError(err?.message || "Failed to load your linked player profile.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  if (loading) {
    return (
      <div className="player-detail-page">
        <LoadingState message="Loading your player profile..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="player-detail-page">
        <EmptyState
          icon={User}
          title="Could not load player profile"
          description={error}
          action={
            <button
              type="button"
              className="action-button primary-button"
              onClick={() => void loadProfile()}
            >
              <RefreshCw size={14} aria-hidden="true" /> Retry
            </button>
          }
        />
      </div>
    );
  }

  if (profiles.length === 0) {
    return (
      <div className="player-detail-page">
        <EmptyState
          icon={User}
          title="No linked Bedrock player yet"
          description="Ask a server administrator to link your Bedrock gamertag to your BSM account to view your playtime, server access, and status here."
          action={
            <button
              type="button"
              className="action-button secondary"
              onClick={() => void loadProfile()}
            >
              <RefreshCw size={14} aria-hidden="true" /> Refresh
            </button>
          }
        />
      </div>
    );
  }

  const current = profiles[selectedIndex] || profiles[0];
  const player = current.player;
  const pluginSections = Array.isArray(current.plugin_sections)
    ? current.plugin_sections
    : [];

  return (
    <div className="player-detail-page">
      {profiles.length > 1 && (
        <div className="tabs" role="tablist" aria-label="Linked players">
          {profiles.map((item, idx) => (
            <button
              key={item.player.id}
              type="button"
              role="tab"
              aria-selected={idx === selectedIndex}
              className={`tab-button${idx === selectedIndex ? " active" : ""}`}
              onClick={() => setSelectedIndex(idx)}
            >
              {item.player.name}
            </button>
          ))}
        </div>
      )}

      <header className="player-detail-hero">
        <div className="player-detail-hero-main">
          <div
            className={`player-detail-avatar${
              player.is_online
                ? " is-online"
                : current.global_ban
                  ? " is-banned"
                  : ""
            }`}
            aria-hidden="true"
          >
            {getInitials(player.name)}
          </div>
          <div className="player-detail-hero-info">
            <div className="player-detail-hero-title-row">
              <h1>{player.name}</h1>
              <span
                className={`global-players-badge ${
                  player.is_online
                    ? "global-players-badge-success"
                    : "global-players-badge-muted"
                }`}
              >
                {player.is_online
                  ? `Online (${(player.online_servers || []).join(", ")})`
                  : "Offline"}
              </span>
              {current.global_ban && (
                <span className="player-card-ban-pill">
                  <Ban size={11} aria-hidden="true" /> Globally Banned
                </span>
              )}
              {(player.active_warnings || 0) > 0 && (
                <span className="player-card-warn-pill">
                  <AlertTriangle size={11} aria-hidden="true" />{" "}
                  {player.active_warnings} warning
                  {player.active_warnings === 1 ? "" : "s"}
                </span>
              )}
            </div>
            <div className="player-detail-hero-meta">
              {player.xuid && <span className="mono-text">{player.xuid}</span>}
              {player.last_seen_at && (
                <span>
                  <Clock size={12} aria-hidden="true" /> Last seen{" "}
                  {formatRelativeTime(player.last_seen_at)}
                </span>
              )}
            </div>
            {Array.isArray(player.groups) && player.groups.length > 0 && (
              <div className="player-card-groups-row">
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
          </div>
        </div>
        <div className="player-detail-hero-actions">
          <button
            type="button"
            className="action-button secondary compact"
            onClick={() => void loadProfile()}
          >
            <RefreshCw size={14} aria-hidden="true" /> Refresh
          </button>
        </div>
      </header>

      <nav className="player-detail-tabs" aria-label="My player sections">
        <button
          type="button"
          className={`player-detail-tab${activeTab === "overview" ? " is-active" : ""}`}
          onClick={() => setActiveTab("overview")}
        >
          <User size={14} aria-hidden="true" /> Overview
        </button>
        <button
          type="button"
          className={`player-detail-tab${activeTab === "sessions" ? " is-active" : ""}`}
          onClick={() => setActiveTab("sessions")}
        >
          <History size={14} aria-hidden="true" /> Sessions (
          {current.total_sessions || 0})
        </button>
        <button
          type="button"
          className={`player-detail-tab${activeTab === "access" ? " is-active" : ""}`}
          onClick={() => setActiveTab("access")}
        >
          <Shield size={14} aria-hidden="true" /> Server Access (
          {(current.server_access || []).length})
        </button>
        <button
          type="button"
          className={`player-detail-tab${activeTab === "moderation" ? " is-active" : ""}`}
          onClick={() => setActiveTab("moderation")}
        >
          <ShieldAlert size={14} aria-hidden="true" /> Moderation (
          {(current.moderation_events || []).length})
        </button>
      </nav>

      {activeTab === "overview" && (
        <div className="player-detail-section-stack">
          <div className="player-detail-stats-grid">
            <div className="global-players-history-stat">
              <span className="global-players-history-stat-label">
                Lifetime Playtime
              </span>
              <span className="global-players-history-stat-value">
                {formatDuration(current.total_playtime_seconds || 0)}
              </span>
            </div>
            <div className="global-players-history-stat">
              <span className="global-players-history-stat-label">
                Total Sessions
              </span>
              <span className="global-players-history-stat-value">
                {current.total_sessions || 0}
              </span>
            </div>
            <div className="global-players-history-stat">
              <span className="global-players-history-stat-label">
                Servers Played
              </span>
              <span className="global-players-history-stat-value">
                {(current.per_server || []).length}
              </span>
            </div>
            <div className="global-players-history-stat">
              <span className="global-players-history-stat-label">
                Active Warnings
              </span>
              <span className="global-players-history-stat-value">
                {player.active_warnings || 0}
              </span>
            </div>
          </div>

          {(current.per_server || []).length > 0 && (
            <section className="player-detail-panel">
              <h2>
                <Server size={15} aria-hidden="true" /> Playtime by Server
              </h2>
              <div className="global-players-history-server-grid">
                {current.per_server.map((srv) => (
                  <div
                    key={srv.server_name}
                    className="global-players-history-server-chip"
                  >
                    <span className="global-players-history-server-name">
                      {srv.server_name}
                    </span>
                    <span className="global-players-history-server-meta">
                      {formatDuration(srv.total_playtime_seconds || 0)} ·{" "}
                      {srv.session_count} session
                      {srv.session_count === 1 ? "" : "s"}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {pluginSections.map((section) => {
            const entries = Object.entries(section.data || {});
            if (entries.length === 0) return null;
            return (
              <section
                key={`${section.plugin_name}:${section.provider_name}`}
                className="player-detail-panel"
              >
                <h2>
                  <Sparkles size={15} aria-hidden="true" /> {section.title}
                </h2>
                {section.description && (
                  <p className="player-group-card-desc">
                    {section.description}
                  </p>
                )}
                <div className="global-players-history-server-grid">
                  {entries.map(([key, val]) => (
                    <div
                      key={key}
                      className="global-players-history-server-chip"
                    >
                      <span className="global-players-history-server-name">
                        {key}
                      </span>
                      <span className="global-players-history-server-meta">
                        {typeof val === "object"
                          ? JSON.stringify(val)
                          : String(val)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}

          {(current.name_history || []).length > 0 && (
            <section className="player-detail-panel">
              <h2>Previous Gamertags</h2>
              <div className="player-fleet-server-players">
                {current.name_history.map((entry) => (
                  <span
                    key={`${entry.name}-${entry.replaced_by}-${entry.changed_at}`}
                    className="player-fleet-live-chip"
                  >
                    <strong>{entry.name}</strong> → {entry.replaced_by} (
                    {formatRelativeTime(entry.changed_at)})
                  </span>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {activeTab === "sessions" && (
        <section className="player-detail-panel">
          <h2>Recent Sessions</h2>
          {(current.recent_sessions || []).length > 0 ? (
            <div className="table-responsive-wrapper">
              <table className="server-table">
                <thead>
                  <tr>
                    <th>Server</th>
                    <th>Joined</th>
                    <th>Left</th>
                    <th>Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {current.recent_sessions.map((s) => (
                    <tr key={s.id}>
                      <td>{s.server_name}</td>
                      <td>
                        <Timestamp value={s.connected_at} />
                      </td>
                      <td>
                        {s.is_active ? (
                          <span className="global-players-badge global-players-badge-success">
                            Active now
                          </span>
                        ) : (
                          <Timestamp value={s.disconnected_at} />
                        )}
                      </td>
                      <td>{formatDuration(s.duration_seconds || 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="global-players-history-empty">
              No sessions recorded yet.
            </p>
          )}
        </section>
      )}

      {activeTab === "access" && (
        <section className="player-detail-panel">
          <h2>
            <Shield size={15} aria-hidden="true" /> Server Access
          </h2>
          {(current.server_access || []).length > 0 ? (
            <div className="player-fleet-bans-list">
              {current.server_access.map((row) => (
                <div key={row.server_name} className="player-fleet-ban-row">
                  <div className="player-fleet-ban-info">
                    <strong>{row.server_name}</strong>
                    <span className="player-fleet-ban-meta">
                      {row.allowlisted ? "Allowlisted" : "Not on allowlist"} ·
                      Role: {row.permission_level || "default"}
                      {row.banned ? " · BANNED" : ""}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="global-players-history-empty">
              No servers configured.
            </p>
          )}
        </section>
      )}

      {activeTab === "moderation" && (
        <section className="player-detail-panel">
          <h2>
            Moderation History ({(current.moderation_events || []).length})
          </h2>
          <ModerationEventList
            events={current.moderation_events || []}
            canManage={false}
            showActor={false}
          />
        </section>
      )}
    </div>
  );
}
