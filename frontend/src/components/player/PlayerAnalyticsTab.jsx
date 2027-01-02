import React, { useCallback, useEffect, useState } from "react";
import { Activity, Clock, Trophy, Users } from "lucide-react";
import { callOperation } from "../../api/operations";
import { LoadingState } from "../ui";
import { formatDuration, formatRelativeTime } from "../../utils/time";

const WINDOW_OPTIONS = [
  { value: "", label: "All Time" },
  { value: "7", label: "Last 7 Days" },
  { value: "30", label: "Last 30 Days" },
  { value: "90", label: "Last 90 Days" },
];

const INACTIVE_OPTIONS = [
  { value: 14, label: "14+ days" },
  { value: 30, label: "30+ days" },
  { value: 60, label: "60+ days" },
  { value: 90, label: "90+ days" },
];

export function PlayerAnalyticsTab({ servers = [], onOpenPlayer = null }) {
  const [serverFilter, setServerFilter] = useState("");
  const [metric, setMetric] = useState(
    /** @type {"playtime" | "sessions"} */ ("playtime"),
  );
  const [windowDays, setWindowDays] = useState("");
  const [inactiveDays, setInactiveDays] = useState(30);

  const [leaderboard, setLeaderboard] = useState(/** @type {any[]} */ ([]));
  const [activity, setActivity] = useState(/** @type {any} */ (null));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const lbQuery = {
        metric,
        limit: 25,
        ...(serverFilter ? { server_name: serverFilter } : {}),
        ...(windowDays ? { window_days: Number(windowDays) } : {}),
      };
      const actQuery = {
        inactive_days: inactiveDays,
        inactive_limit: 50,
        ...(serverFilter ? { server_name: serverFilter } : {}),
      };
      const [lbRes, actRes] = await Promise.all([
        callOperation("get_player_leaderboard", { query: lbQuery }),
        callOperation("get_player_activity", { query: actQuery }),
      ]);
      setLeaderboard(lbRes?.entries ?? []);
      setActivity(actRes ?? null);
    } catch (err) {
      setError(err?.message || "Failed to load player analytics.");
    } finally {
      setLoading(false);
    }
  }, [metric, serverFilter, windowDays, inactiveDays]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  return (
    <div className="global-players-panel player-fleet-tab-panel">
      <div className="player-fleet-mod-form">
        <div className="player-fleet-mod-form-row">
          <select
            className="form-input"
            aria-label="Filter analytics by server"
            value={serverFilter}
            onChange={(e) => setServerFilter(e.target.value)}
          >
            <option value="">All Servers</option>
            {servers.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            className="form-input"
            aria-label="Leaderboard ranking metric"
            value={metric}
            onChange={(e) =>
              setMetric(/** @type {"playtime" | "sessions"} */ (e.target.value))
            }
          >
            <option value="playtime">Rank by Playtime</option>
            <option value="sessions">Rank by Sessions</option>
          </select>

          <select
            className="form-input"
            aria-label="Leaderboard time window"
            value={windowDays}
            onChange={(e) => setWindowDays(e.target.value)}
          >
            {WINDOW_OPTIONS.map((opt) => (
              <option key={opt.label} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingState message="Loading player analytics..." />
      ) : error ? (
        <p className="global-players-history-empty">{error}</p>
      ) : (
        <>
          {activity && (
            <div className="player-fleet-kpi-grid">
              <div className="player-fleet-kpi-card">
                <span className="player-fleet-kpi-label">
                  <Users size={14} aria-hidden="true" /> Active Players (7d /
                  30d)
                </span>
                <strong className="player-fleet-kpi-value">
                  {activity.active_7d} / {activity.active_30d}
                </strong>
                <span className="player-fleet-kpi-sub">
                  of {activity.total_known_players} known player
                  {activity.total_known_players === 1 ? "" : "s"}
                </span>
              </div>

              <div className="player-fleet-kpi-card">
                <span className="player-fleet-kpi-label">
                  <Activity size={14} aria-hidden="true" /> Peak Concurrent
                  (30d)
                </span>
                <strong className="player-fleet-kpi-value">
                  {activity.peak_concurrent_30d}
                </strong>
                <span className="player-fleet-kpi-sub">
                  {activity.peak_concurrent_at
                    ? `Peak ${formatRelativeTime(activity.peak_concurrent_at)}`
                    : "No recent sessions"}
                </span>
              </div>

              <div className="player-fleet-kpi-card">
                <span className="player-fleet-kpi-label">
                  <Clock size={14} aria-hidden="true" /> Lifetime Playtime
                </span>
                <strong className="player-fleet-kpi-value">
                  {formatDuration(activity.total_playtime_seconds || 0)}
                </strong>
                <span className="player-fleet-kpi-sub">
                  {activity.total_sessions || 0} total session
                  {activity.total_sessions === 1 ? "" : "s"}
                </span>
              </div>

              <div className="player-fleet-kpi-card">
                <span className="player-fleet-kpi-label">
                  <Trophy size={14} aria-hidden="true" /> Inactive (
                  {activity.inactive_days}d+)
                </span>
                <strong className="player-fleet-kpi-value">
                  {(activity.inactive_players || []).length}
                </strong>
                <span className="player-fleet-kpi-sub">
                  Inactive player candidates
                </span>
              </div>
            </div>
          )}

          <section className="player-fleet-mod-form">
            <div className="player-fleet-live-header">
              <Trophy size={14} aria-hidden="true" />
              <strong>
                Leaderboard ({metric === "sessions" ? "Sessions" : "Playtime"}
                {windowDays ? ` · ${windowDays}d` : " · All Time"})
              </strong>
            </div>
            {leaderboard.length === 0 ? (
              <p className="global-players-history-empty">
                No playtime or session data recorded yet.
              </p>
            ) : (
              <div className="player-fleet-bans-list">
                {leaderboard.map((entry) => (
                  <div key={entry.player_id} className="player-fleet-ban-row">
                    <div className="player-fleet-ban-info">
                      <div>
                        <strong>#{entry.rank}</strong>{" "}
                        <button
                          type="button"
                          className="player-card-server-pill"
                          onClick={() => onOpenPlayer?.(entry.player_id)}
                        >
                          {entry.name}
                        </button>
                        {entry.alias && (
                          <span className="player-fleet-ban-meta">
                            {" "}
                            ({entry.alias})
                          </span>
                        )}
                      </div>
                      <span className="player-fleet-ban-meta">
                        {formatDuration(entry.total_playtime_seconds || 0)} ·{" "}
                        {entry.total_sessions} session
                        {entry.total_sessions === 1 ? "" : "s"}
                        {entry.last_seen_at
                          ? ` · last seen ${formatRelativeTime(entry.last_seen_at)}`
                          : ""}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {activity && (
            <section className="player-fleet-mod-form">
              <div className="player-group-card-head">
                <div className="player-fleet-live-header">
                  <Clock size={14} aria-hidden="true" />
                  <strong>
                    Inactive Players ({(activity.inactive_players || []).length}
                    )
                  </strong>
                </div>
                <select
                  className="form-input player-fleet-duration-select"
                  aria-label="Inactivity threshold"
                  value={inactiveDays}
                  onChange={(e) => setInactiveDays(Number(e.target.value))}
                >
                  {INACTIVE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              {(activity.inactive_players || []).length === 0 ? (
                <p className="global-players-history-empty">
                  No players inactive for more than {inactiveDays} days.
                </p>
              ) : (
                <div className="player-fleet-bans-list">
                  {activity.inactive_players.map((p) => (
                    <div key={p.player_id} className="player-fleet-ban-row">
                      <div className="player-fleet-ban-info">
                        <div>
                          <button
                            type="button"
                            className="player-card-server-pill"
                            onClick={() => onOpenPlayer?.(p.player_id)}
                          >
                            {p.name}
                          </button>
                          {p.alias && (
                            <span className="player-fleet-ban-meta">
                              {" "}
                              ({p.alias})
                            </span>
                          )}
                        </div>
                        <span className="player-fleet-ban-meta">
                          {p.days_inactive}d inactive
                          {p.last_server ? ` · last on ${p.last_server}` : ""}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
