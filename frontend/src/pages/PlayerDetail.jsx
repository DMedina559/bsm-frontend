import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Ban,
  Clock,
  History,
  Link2,
  MessageSquare,
  Pencil,
  RefreshCw,
  Save,
  Server,
  Shield,
  ShieldAlert,
  Tag,
  Trash2,
  UserMinus,
  Users,
} from "lucide-react";
import { callOperation } from "../api/operations";
import { queryKeys } from "../app/queryKeys";
import { useAccess } from "../app/useAccess";
import { useResourceMutation, useResourceQuery } from "../app/resourceQueries";
import Modal from "../components/Modal";
import Timestamp from "../components/Timestamp";
import { ModerationEventList } from "../components/player/ModerationEventList";
import { EmptyState, LoadingState } from "../components/ui";
import { useDialog } from "../contexts/DialogContext";
import { useServer } from "../contexts/ServerContext";
import { useToast } from "../contexts/ToastContext";
import {
  formatDuration,
  formatRelativeTime,
  timestampDetails,
} from "../utils/time";
import { isValidXuid, XUID_ERROR_MESSAGE } from "../utils/xuid";
import {
  BAN_DURATION_PRESETS,
  defaultCustomBanDateTime,
  resolveBanExpiry,
} from "../utils/banDuration";
import "./GlobalPlayers.css";
import "./PlayerDetail.css";

const PlayerDetail = () => {
  const { playerId: rawPlayerId } = useParams();
  const playerId = Number(rawPlayerId);
  const navigate = useNavigate();
  const { access } = useAccess();
  const { servers, setSelectedServer } = useServer();
  const { confirmAction } = useDialog();
  const { addToast } = useToast();

  const canViewHistory = access("get_player_history").state !== "denied";
  const canViewAccess = access("get_player_access").state !== "denied";
  const canManageAccess = access("update_player_access").state !== "denied";
  const canViewGroups = access("list_player_groups").state !== "denied";
  const canManageGroups = access("set_player_group_members").state !== "denied";
  const canViewModeration = access("get_player_moderation").state !== "denied";
  const canWarn = access("add_player_warning").state !== "denied";
  const canViewGlobalBans = access("get_global_bans").state !== "denied";
  const canManageGlobalBans = access("add_global_ban").state !== "denied";
  const canEdit = access("update_player").state !== "denied";
  const canLinkUsers = access("link_player_user").state !== "denied";
  const canListUsers = access("list_users").state !== "denied";
  const canRemove = access("remove_players").state !== "denied";

  const [activeTab, setActiveTab] = useState(
    /** @type {"overview" | "access" | "moderation" | "settings"} */ (
      "overview"
    ),
  );
  const [player, setPlayer] = useState(/** @type {any} */ (null));
  const [history, setHistory] = useState(/** @type {any} */ (null));
  const [accessMatrix, setAccessMatrix] = useState(/** @type {any[]} */ ([]));
  const [allGroups, setAllGroups] = useState(/** @type {any[]} */ ([]));
  const [moderationEvents, setModerationEvents] = useState(
    /** @type {any[]} */ ([]),
  );
  const [globalBan, setGlobalBan] = useState(/** @type {any} */ (null));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Session history filter & pagination state
  const SESSION_PAGE_SIZE = 25;
  const [historyServer, setHistoryServer] = useState("");
  const [historySince, setHistorySince] = useState("");
  const [historyUntil, setHistoryUntil] = useState("");
  const [historyOffset, setHistoryOffset] = useState(0);

  // Edit form state
  const [editName, setEditName] = useState("");
  const [editXuid, setEditXuid] = useState("");
  const [editAlias, setEditAlias] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editUserId, setEditUserId] = useState("");

  // Merge duplicate player state
  const [mergeCandidates, setMergeCandidates] = useState(
    /** @type {any[]} */ ([]),
  );
  const [mergeTargetId, setMergeTargetId] = useState("");

  // Moderation form state
  const [warnReason, setWarnReason] = useState("");
  const [banReason, setBanReason] = useState("");
  const [banDuration, setBanDuration] = useState("");
  const [banCustomExpiry, setBanCustomExpiry] = useState("");

  // Live action modal state
  const [liveAction, setLiveAction] = useState(
    /** @type {"kick" | "message" | "transfer" | null} */ (null),
  );
  const [liveServer, setLiveServer] = useState("");
  const [kickReason, setKickReason] = useState("");
  const [messageText, setMessageText] = useState("");
  const [messageMode, setMessageMode] = useState(
    /** @type {"tell" | "title" | "actionbar"} */ ("tell"),
  );
  const [transferTargetServer, setTransferTargetServer] = useState("");
  const [transferHost, setTransferHost] = useState("");
  const [transferPort, setTransferPort] = useState("19132");

  const usersQuery = useResourceQuery("users", undefined, {
    enabled: canLinkUsers && canListUsers,
  });
  const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data]);

  const write = useResourceMutation(
    ({ id, options }, { session }) =>
      callOperation(id, { ...options, session }),
    [queryKeys.globalPlayers(), queryKeys.servers()],
  );
  /** @type {typeof callOperation} */
  const writeOperation = (id, ...args) =>
    write.mutateAsync({ id, options: args[0] });
  const busy = write.isPending;

  const loadAll = useCallback(async () => {
    if (!Number.isInteger(playerId) || playerId < 1) {
      setError("Invalid player ID.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const playerRes = await callOperation("get_player", {
        path: { player_id: playerId },
      });
      const rec = playerRes?.player ?? null;
      setPlayer(rec);
      if (rec) {
        setEditName(rec.name || "");
        setEditXuid(rec.xuid || "");
        setEditAlias(rec.alias || "");
        setEditNotes(rec.notes || "");
        setEditUserId(rec.user_id != null ? String(rec.user_id) : "");
      }

      const [histRes, modRes, bansRes, accessRes, groupsRes] =
        await Promise.allSettled([
          canViewHistory
            ? callOperation("get_player_history", {
                path: { player_id: playerId },
                query: {
                  limit: SESSION_PAGE_SIZE,
                  offset: historyOffset,
                  ...(historyServer ? { server_name: historyServer } : {}),
                  ...(historySince
                    ? {
                        since: new Date(
                          `${historySince}T00:00:00Z`,
                        ).toISOString(),
                      }
                    : {}),
                  ...(historyUntil
                    ? {
                        until: new Date(
                          `${historyUntil}T23:59:59Z`,
                        ).toISOString(),
                      }
                    : {}),
                },
              })
            : Promise.resolve(null),
          canViewModeration
            ? callOperation("get_player_moderation", {
                path: { player_id: playerId },
                query: { limit: 100, offset: 0 },
              })
            : Promise.resolve(null),
          canViewGlobalBans
            ? callOperation("get_global_bans", {
                query: { include_expired: false },
              })
            : Promise.resolve(null),
          canViewAccess
            ? callOperation("get_player_access", {
                path: { player_id: playerId },
              })
            : Promise.resolve(null),
          canViewGroups
            ? callOperation("list_player_groups", {})
            : Promise.resolve(null),
        ]);

      if (histRes.status === "fulfilled") setHistory(histRes.value);
      if (modRes.status === "fulfilled") {
        setModerationEvents(
          Array.isArray(modRes.value?.events) ? modRes.value.events : [],
        );
      }
      if (accessRes.status === "fulfilled") {
        setAccessMatrix(
          Array.isArray(accessRes.value?.servers)
            ? accessRes.value.servers
            : [],
        );
      }
      if (groupsRes.status === "fulfilled") {
        setAllGroups(
          Array.isArray(groupsRes.value?.groups) ? groupsRes.value.groups : [],
        );
      }
      if (bansRes.status === "fulfilled" && rec?.xuid) {
        const match = (bansRes.value?.bans ?? []).find(
          (b) => String(b.xuid || "").trim() === String(rec.xuid).trim(),
        );
        setGlobalBan(match ?? null);
      } else {
        setGlobalBan(null);
      }
    } catch (err) {
      setError(err.message || "Failed to load player profile.");
    } finally {
      setLoading(false);
    }
  }, [
    playerId,
    canViewHistory,
    canViewModeration,
    canViewGlobalBans,
    canViewAccess,
    canViewGroups,
    historyServer,
    historySince,
    historyUntil,
    historyOffset,
  ]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (activeTab !== "settings" || !canEdit || !Number.isFinite(playerId)) {
      return;
    }
    let cancelled = false;
    callOperation("list_players")
      .then((res) => {
        if (!cancelled) {
          setMergeCandidates(
            (res?.players ?? []).filter((p) => p.id !== playerId),
          );
        }
      })
      .catch(() => {
        if (!cancelled) setMergeCandidates([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, canEdit, playerId]);

  const handleMergePlayer = async () => {
    if (!player || !mergeTargetId) return;
    const targetId = Number(mergeTargetId);
    const target = mergeCandidates.find((p) => p.id === targetId);
    const confirmed = await confirmAction({
      title: `Merge "${player.name}" into "${target?.name || `#${targetId}`}"?`,
      message:
        "All sessions, lifetime playtime stats, moderation history, group memberships, and name history will be transferred to the target player, and this duplicate record will be permanently deleted.",
      confirmLabel: "Merge Player",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const res = await writeOperation("merge_players", {
        path: { player_id: player.id },
        body: { target_player_id: targetId },
      });
      addToast(
        res?.message || `Merged into ${target?.name || `#${targetId}`}.`,
        "success",
      );
      navigate(`/players/${targetId}`);
    } catch (err) {
      addToast(err.message || "Failed to merge players.", "error");
    }
  };

  const liveOnlineServers = useMemo(() => {
    if (!player) return [];
    const xuid = player.xuid ? String(player.xuid).trim() : "";
    const nameLower = (player.name || "").trim().toLowerCase();
    const set = new Set(
      Array.isArray(player.online_servers) ? player.online_servers : [],
    );
    for (const srv of servers ?? []) {
      if (!srv?.running) continue;
      for (const p of srv.players ?? []) {
        if (
          (xuid && String(p.xuid || "").trim() === xuid) ||
          (nameLower && (p.name || "").trim().toLowerCase() === nameLower)
        ) {
          set.add(srv.name);
        }
      }
    }
    return Array.from(set).sort();
  }, [player, servers]);

  const isOnline = liveOnlineServers.length > 0;
  const primaryServer = liveOnlineServers[0] || "";

  const handleOpenServer = async (serverName) => {
    if ((await setSelectedServer(serverName)) !== false) {
      navigate("/monitor");
    }
  };

  const handleSaveMetadata = async (e) => {
    e.preventDefault();
    if (!player) return;
    const cleanName = editName.trim();
    const cleanXuid = editXuid.trim();
    if (!cleanName) {
      addToast("Player gamertag is required.", "error");
      return;
    }
    if (cleanXuid && !isValidXuid(cleanXuid)) {
      addToast(XUID_ERROR_MESSAGE, "error");
      return;
    }
    try {
      await writeOperation("update_player", {
        path: { player_id: player.id },
        body: {
          name: cleanName,
          xuid: cleanXuid || null,
          alias: editAlias.trim() || null,
          notes: editNotes.trim() || null,
        },
      });
      if (canLinkUsers) {
        const nextUserId = editUserId ? Number(editUserId) : null;
        if (nextUserId !== (player.user_id ?? null)) {
          await writeOperation("link_player_user", {
            path: { player_id: player.id },
            body: { user_id: nextUserId },
          });
        }
      }
      addToast(`Saved changes for ${cleanName}.`, "success");
      await loadAll();
    } catch (err) {
      addToast(err.message || "Failed to update player.", "error");
    }
  };

  const handleDeletePlayer = async () => {
    if (!player) return;
    const confirmed = await confirmAction({
      title: `Remove ${player.name}?`,
      message:
        "This removes the player from the central player directory. Historical allowlist/permission files on servers are not altered.",
      confirmLabel: "Remove Player",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      await writeOperation("remove_players", {
        body: { player_ids: [player.id] },
      });
      addToast(`Removed ${player.name}.`, "success");
      navigate("/global-players");
    } catch (err) {
      addToast(err.message || "Failed to remove player.", "error");
    }
  };

  const handleUpdateServerAccess = async (serverName, patch) => {
    if (!player) return;
    try {
      const res = await writeOperation("update_player_access", {
        path: { player_id: player.id },
        body: {
          servers: [{ server_name: serverName, ...patch }],
        },
      });
      if (res?.errors && Object.keys(res.errors).length > 0) {
        addToast(Object.values(res.errors)[0], "error");
      } else {
        addToast(`Updated ${player.name} access on ${serverName}.`, "success");
      }
      if (Array.isArray(res?.servers)) {
        setAccessMatrix(res.servers);
      } else {
        await loadAll();
      }
    } catch (err) {
      addToast(err.message || "Failed to update server access.", "error");
    }
  };

  const handleToggleGroupMembership = async (group) => {
    if (!player) return;
    const isMember = (group.member_ids || []).includes(player.id);
    try {
      await writeOperation("set_player_group_members", {
        path: { group_id: group.id },
        body: isMember
          ? { remove_player_ids: [player.id] }
          : { add_player_ids: [player.id] },
      });
      addToast(
        isMember
          ? `Removed ${player.name} from ${group.name}.`
          : `Added ${player.name} to ${group.name}.`,
        "success",
      );
      await loadAll();
    } catch (err) {
      addToast(err.message || "Failed to update group membership.", "error");
    }
  };

  const handleIssueWarning = async (e) => {
    e.preventDefault();
    if (!player || !warnReason.trim()) return;
    try {
      await writeOperation("add_player_warning", {
        path: { player_id: player.id },
        body: { reason: warnReason.trim() },
      });
      addToast(`Warning recorded for ${player.name}.`, "success");
      setWarnReason("");
      await loadAll();
    } catch (err) {
      addToast(err.message || "Failed to record warning.", "error");
    }
  };

  const handleUpdateModerationStatus = async (eventId, nextStatus) => {
    if (!player) return;
    const promptMsg =
      nextStatus === "voided"
        ? "Voiding is permanent and cannot be restored. Optional reason:"
        : nextStatus === "disputed"
          ? "Optional reason for disputing this event:"
          : "Optional reason for restoring this event:";
    const prompted = window.prompt(promptMsg, "");
    if (prompted === null) return;
    const resolutionNote = prompted.trim() || null;
    try {
      await writeOperation("update_player_moderation_event", {
        path: { player_id: player.id, event_id: eventId },
        body: {
          status: nextStatus,
          ...(resolutionNote ? { resolution_note: resolutionNote } : {}),
        },
      });
      addToast(`Moderation event marked as ${nextStatus}.`, "success");
      await loadAll();
    } catch (err) {
      addToast(err.message || "Failed to update moderation status.", "error");
    }
  };

  const handleApplyGlobalBan = async () => {
    if (!player?.xuid) {
      addToast("Verified XUID is required to globally ban a player.", "error");
      return;
    }
    const { fields: expiryFields, error: expiryError } = resolveBanExpiry(
      banDuration,
      banCustomExpiry,
    );
    if (expiryError) {
      addToast(expiryError, "error");
      return;
    }
    const isTemporary = Boolean(
      expiryFields.duration_seconds || expiryFields.expires_at,
    );
    try {
      await writeOperation("add_global_ban", {
        body: {
          players: [
            {
              name: player.name,
              xuid: player.xuid,
              reason: banReason.trim() || null,
              ...expiryFields,
            },
          ],
        },
      });
      addToast(
        `${player.name} globally banned${isTemporary ? " (auto-unban scheduled)" : ""}.`,
        "success",
      );
      setBanReason("");
      setBanDuration("");
      setBanCustomExpiry("");
      await loadAll();
    } catch (err) {
      addToast(err.message || "Failed to apply global ban.", "error");
    }
  };

  const handleRemoveGlobalBan = async () => {
    if (!player?.xuid) return;
    const prompted = window.prompt(
      `Optional reason for removing global ban on ${player.name || player.xuid}:`,
      "",
    );
    if (prompted === null) return;
    const reason = prompted.trim() || "Unbanned from player profile";
    try {
      await writeOperation("remove_global_ban", {
        body: {
          players: [player.xuid],
          reason,
        },
      });
      addToast(`Removed global ban for ${player.name}.`, "success");
      await loadAll();
    } catch (err) {
      addToast(err.message || "Failed to remove global ban.", "error");
    }
  };

  const openLiveAction = (action) => {
    setLiveAction(action);
    setLiveServer(primaryServer);
    setKickReason("");
    setMessageText("");
    setMessageMode("tell");
    setTransferTargetServer("");
    setTransferHost("");
    setTransferPort("19132");
  };

  const handleSubmitLiveAction = async () => {
    if (!player || !liveServer || !liveAction) return;
    try {
      if (liveAction === "kick") {
        await writeOperation("kick_server_players", {
          path: { server_name: liveServer },
          body: {
            players: [player.name],
            reason: kickReason.trim() || null,
          },
        });
        addToast(`Kicked ${player.name} from ${liveServer}.`, "success");
      } else if (liveAction === "message") {
        await writeOperation("message_server_players", {
          path: { server_name: liveServer },
          body: {
            players: [player.name],
            message: messageText.trim(),
            mode: messageMode,
          },
        });
        addToast(`Message sent to ${player.name}.`, "success");
      } else if (liveAction === "transfer") {
        const parsedPort = transferPort.trim() ? Number(transferPort) : null;
        await writeOperation("transfer_server_players", {
          path: { server_name: liveServer },
          body: {
            players: [player.name],
            ...(transferTargetServer
              ? { target_server: transferTargetServer }
              : {}),
            ...(transferHost.trim() ? { host: transferHost.trim() } : {}),
            ...(parsedPort !== null ? { port: parsedPort } : {}),
          },
        });
        addToast(`Transfer initiated for ${player.name}.`, "success");
      }
      setLiveAction(null);
      await loadAll();
    } catch (err) {
      addToast(err.message || `Failed to ${liveAction} player.`, "error");
    }
  };

  if (loading && !player) {
    return (
      <div className="container player-detail-page">
        <LoadingState message="Loading player profile..." />
      </div>
    );
  }

  if (error && !player) {
    return (
      <div className="container player-detail-page">
        <EmptyState
          title="Player not available"
          description={error}
          action={
            <Link to="/global-players" className="action-button secondary">
              Back to Player Fleet
            </Link>
          }
        />
      </div>
    );
  }

  if (!player) return null;

  return (
    <div className="container player-detail-page">
      <div className="player-detail-breadcrumb">
        <Link to="/global-players" className="player-detail-back-link">
          <ArrowLeft size={14} aria-hidden="true" /> Player Fleet
        </Link>
      </div>

      <header className="player-detail-hero">
        <div className="player-detail-hero-main">
          <div
            className={`player-detail-avatar ${isOnline ? "is-online" : globalBan ? "is-banned" : "is-offline"}`}
            aria-hidden="true"
          >
            {(player.name || "?").slice(0, 2).toUpperCase()}
          </div>
          <div className="player-detail-hero-info">
            <div className="player-detail-hero-title-row">
              <h1>{player.name}</h1>
              {player.alias && (
                <span className="player-card-alias">
                  <Tag size={12} aria-hidden="true" /> {player.alias}
                </span>
              )}
              <span
                className={`overview-server-status ${isOnline ? "player-card-status-online" : globalBan ? "player-card-status-banned" : "player-card-status-offline"}`}
              >
                <span className="overview-status-dot" aria-hidden="true" />
                <span>
                  {isOnline
                    ? "ONLINE"
                    : globalBan
                      ? "GLOBALLY BANNED"
                      : "OFFLINE"}
                </span>
              </span>
            </div>
            <div className="player-detail-hero-meta">
              <span className="mono-text">
                {player.xuid ? `XUID ${player.xuid}` : "Pending XUID"}
              </span>
              {player.linked_username && (
                <span className="player-card-linked-pill">
                  <Link2 size={11} aria-hidden="true" />@
                  {player.linked_username}
                </span>
              )}
              {isOnline ? (
                <div className="player-card-server-pills">
                  {liveOnlineServers.map((srv) => (
                    <button
                      key={srv}
                      type="button"
                      className="player-card-server-pill"
                      onClick={() => handleOpenServer(srv)}
                    >
                      <Server size={11} aria-hidden="true" /> {srv}
                    </button>
                  ))}
                </div>
              ) : (
                player.last_seen_at && (
                  <span title={timestampDetails(player.last_seen_at)}>
                    <Clock size={12} aria-hidden="true" /> Last seen{" "}
                    {formatRelativeTime(player.last_seen_at)}
                    {player.last_server ? ` on ${player.last_server}` : ""}
                  </span>
                )
              )}
            </div>
          </div>
        </div>

        <div className="player-detail-hero-actions">
          {isOnline && primaryServer && (
            <>
              <button
                type="button"
                className="action-button secondary compact"
                disabled={busy}
                onClick={() => openLiveAction("message")}
              >
                <MessageSquare size={14} aria-hidden="true" /> Message
              </button>
              <button
                type="button"
                className="action-button secondary compact"
                disabled={busy}
                onClick={() => openLiveAction("transfer")}
              >
                <ArrowRightLeft size={14} aria-hidden="true" /> Transfer
              </button>
              <button
                type="button"
                className="action-button danger-button compact"
                disabled={busy}
                onClick={() => openLiveAction("kick")}
              >
                <UserMinus size={14} aria-hidden="true" /> Kick
              </button>
            </>
          )}
          <button
            type="button"
            className="action-button secondary compact"
            onClick={() => void loadAll()}
            disabled={loading || busy}
          >
            <RefreshCw
              size={14}
              className={loading ? "spin" : ""}
              aria-hidden="true"
            />
            Refresh
          </button>
          {canRemove && (
            <button
              type="button"
              className="action-button danger-button compact"
              onClick={handleDeletePlayer}
              disabled={busy}
            >
              <Trash2 size={14} aria-hidden="true" /> Remove
            </button>
          )}
        </div>
      </header>

      <div className="player-detail-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "overview"}
          className={`player-detail-tab${activeTab === "overview" ? " is-active" : ""}`}
          onClick={() => setActiveTab("overview")}
        >
          <History size={14} aria-hidden="true" /> Overview &amp; Sessions
        </button>
        {canViewAccess && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "access"}
            className={`player-detail-tab${activeTab === "access" ? " is-active" : ""}`}
            onClick={() => setActiveTab("access")}
          >
            <Shield size={14} aria-hidden="true" /> Server Access (
            {accessMatrix.length})
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "moderation"}
          className={`player-detail-tab${activeTab === "moderation" ? " is-active" : ""}`}
          onClick={() => setActiveTab("moderation")}
        >
          <ShieldAlert size={14} aria-hidden="true" /> Moderation &amp; Bans (
          {moderationEvents.length})
        </button>
        {canEdit && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "settings"}
            className={`player-detail-tab${activeTab === "settings" ? " is-active" : ""}`}
            onClick={() => setActiveTab("settings")}
          >
            <Pencil size={14} aria-hidden="true" /> Edit &amp; Account
          </button>
        )}
      </div>

      {activeTab === "overview" && (
        <div className="player-detail-section-stack">
          <div className="player-detail-stats-grid">
            <div className="player-fleet-kpi-card">
              <span className="player-fleet-kpi-label">Total Playtime</span>
              <strong className="player-fleet-kpi-value">
                {history
                  ? formatDuration(history.total_playtime_seconds || 0)
                  : "—"}
              </strong>
            </div>
            <div className="player-fleet-kpi-card">
              <span className="player-fleet-kpi-label">Total Sessions</span>
              <strong className="player-fleet-kpi-value">
                {history ? history.total_sessions : "—"}
              </strong>
            </div>
            <div className="player-fleet-kpi-card">
              <span className="player-fleet-kpi-label">First Seen</span>
              <strong className="player-fleet-kpi-value player-detail-stat-sm">
                {player.first_seen_at ? (
                  <Timestamp value={player.first_seen_at} />
                ) : (
                  "—"
                )}
              </strong>
            </div>
            <div className="player-fleet-kpi-card">
              <span className="player-fleet-kpi-label">Servers Visited</span>
              <strong className="player-fleet-kpi-value">
                {history?.per_server?.length ?? 0}
              </strong>
            </div>
          </div>

          {player.notes && (
            <section className="player-detail-panel">
              <h2>Administrative Notes</h2>
              <p className="player-detail-notes-body">{player.notes}</p>
            </section>
          )}

          {history?.per_server?.length > 0 && (
            <section className="player-detail-panel">
              <h2>Per-Server Playtime</h2>
              <div className="player-fleet-live-grid">
                {history.per_server.map((srv) => (
                  <div
                    key={srv.server_name}
                    className="player-fleet-server-card"
                  >
                    <div className="player-fleet-server-card-head">
                      <button
                        type="button"
                        className="player-card-server-pill"
                        onClick={() => handleOpenServer(srv.server_name)}
                      >
                        <Server size={12} aria-hidden="true" />{" "}
                        {srv.server_name}
                      </button>
                      <strong>
                        {formatDuration(srv.total_playtime_seconds || 0)}
                      </strong>
                    </div>
                    <span className="player-fleet-kpi-sub">
                      {srv.session_count} session
                      {srv.session_count === 1 ? "" : "s"}
                      {srv.last_seen_at
                        ? ` · last seen ${formatRelativeTime(srv.last_seen_at)}`
                        : ""}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {history?.name_history?.length > 0 && (
            <section className="player-detail-panel">
              <h2>Past Gamertags</h2>
              <div className="player-fleet-server-players">
                {history.name_history.map((entry) => (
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

          <section className="player-detail-panel">
            <h2>
              Session History (
              {history?.filtered_total ?? history?.sessions?.length ?? 0})
            </h2>
            <div className="player-fleet-mod-form-row">
              <select
                className="form-input"
                aria-label="Filter sessions by server"
                value={historyServer}
                onChange={(e) => {
                  setHistoryServer(e.target.value);
                  setHistoryOffset(0);
                }}
              >
                <option value="">All Servers</option>
                {(history?.per_server ?? []).map((srv) => (
                  <option key={srv.server_name} value={srv.server_name}>
                    {srv.server_name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                className="form-input"
                aria-label="Sessions since date"
                value={historySince}
                onChange={(e) => {
                  setHistorySince(e.target.value);
                  setHistoryOffset(0);
                }}
              />
              <input
                type="date"
                className="form-input"
                aria-label="Sessions until date"
                value={historyUntil}
                onChange={(e) => {
                  setHistoryUntil(e.target.value);
                  setHistoryOffset(0);
                }}
              />
              {(historyServer || historySince || historyUntil) && (
                <button
                  type="button"
                  className="action-button secondary compact"
                  onClick={() => {
                    setHistoryServer("");
                    setHistorySince("");
                    setHistoryUntil("");
                    setHistoryOffset(0);
                  }}
                >
                  Clear Filters
                </button>
              )}
            </div>
            {history?.sessions?.length > 0 ? (
              <>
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
                      {history.sessions.map((s) => (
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
                {(history?.filtered_total ?? 0) > SESSION_PAGE_SIZE && (
                  <div className="moderation-event-card-footer">
                    <span className="moderation-event-actor">
                      Showing {historyOffset + 1}–
                      {Math.min(
                        historyOffset + history.sessions.length,
                        history.filtered_total,
                      )}{" "}
                      of {history.filtered_total}
                    </span>
                    <div className="moderation-status-actions">
                      <button
                        type="button"
                        className="action-button secondary compact"
                        disabled={historyOffset === 0}
                        onClick={() =>
                          setHistoryOffset((prev) =>
                            Math.max(0, prev - SESSION_PAGE_SIZE),
                          )
                        }
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        className="action-button secondary compact"
                        disabled={
                          historyOffset + SESSION_PAGE_SIZE >=
                          (history?.filtered_total ?? 0)
                        }
                        onClick={() =>
                          setHistoryOffset((prev) => prev + SESSION_PAGE_SIZE)
                        }
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p className="global-players-history-empty">
                No sessions match the current filters.
              </p>
            )}
          </section>
        </div>
      )}

      {activeTab === "access" && canViewAccess && (
        <div className="player-detail-section-stack">
          {allGroups.length > 0 && (
            <section className="player-detail-panel">
              <h2>
                <Users size={15} aria-hidden="true" /> Player Groups
              </h2>
              <div className="player-fleet-server-players">
                {allGroups.map((grp) => {
                  const isMember = (grp.member_ids || []).includes(player.id);
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      disabled={busy || !canManageGroups}
                      className={`player-fleet-live-chip${isMember ? " is-member" : ""}`}
                      style={
                        isMember && grp.color
                          ? { borderColor: grp.color, color: grp.color }
                          : undefined
                      }
                      onClick={() => void handleToggleGroupMembership(grp)}
                      title={
                        isMember
                          ? `Remove from ${grp.name}`
                          : `Add to ${grp.name}`
                      }
                    >
                      {isMember ? "✓ " : "+ "}
                      {grp.name}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <section className="player-detail-panel">
            <h2>
              <Shield size={15} aria-hidden="true" /> Cross-Server Access Matrix
            </h2>
            {accessMatrix.length > 0 ? (
              <div className="table-responsive-wrapper">
                <table className="server-table">
                  <thead>
                    <tr>
                      <th>Server</th>
                      <th>Allowlist</th>
                      <th>Permission</th>
                      <th>Ban Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accessMatrix.map((row) => (
                      <tr key={row.server_name}>
                        <td>
                          <button
                            type="button"
                            className="player-card-server-pill"
                            onClick={() => handleOpenServer(row.server_name)}
                          >
                            <Server size={12} aria-hidden="true" />{" "}
                            {row.server_name}
                          </button>
                        </td>
                        <td>
                          <div className="moderation-status-actions">
                            <button
                              type="button"
                              className={`action-button compact ${row.allowlisted ? "primary-button" : "secondary"}`}
                              disabled={busy || !canManageAccess}
                              onClick={() =>
                                void handleUpdateServerAccess(row.server_name, {
                                  allowlisted: !row.allowlisted,
                                })
                              }
                            >
                              {row.allowlisted ? "Allowlisted" : "Not Listed"}
                            </button>
                            {row.allowlisted && (
                              <label className="player-fleet-select-all">
                                <input
                                  type="checkbox"
                                  checked={Boolean(row.ignores_player_limit)}
                                  disabled={busy || !canManageAccess}
                                  onChange={(e) =>
                                    void handleUpdateServerAccess(
                                      row.server_name,
                                      {
                                        allowlisted: true,
                                        ignores_player_limit: e.target.checked,
                                      },
                                    )
                                  }
                                />
                                <span>Ignore limit</span>
                              </label>
                            )}
                          </div>
                        </td>
                        <td>
                          <select
                            className="form-input"
                            aria-label={`Permission on ${row.server_name}`}
                            disabled={busy || !canManageAccess || !player.xuid}
                            value={row.permission_level || "none"}
                            onChange={(e) =>
                              void handleUpdateServerAccess(row.server_name, {
                                permission_level: e.target.value,
                              })
                            }
                          >
                            <option value="none">Default (None)</option>
                            <option value="visitor">Visitor</option>
                            <option value="member">Member</option>
                            <option value="operator">Operator</option>
                          </select>
                        </td>
                        <td>
                          {row.banned ? (
                            <button
                              type="button"
                              className="action-button danger-button compact"
                              disabled={
                                busy || !canManageAccess || !player.xuid
                              }
                              onClick={() => {
                                const prompted = window.prompt(
                                  `Optional reason for unbanning ${player.name || player.xuid} on ${row.server_name}:`,
                                  "",
                                );
                                if (prompted === null) return;
                                void handleUpdateServerAccess(row.server_name, {
                                  banned: false,
                                  ban_reason:
                                    prompted.trim() ||
                                    "Unbanned from access matrix",
                                });
                              }}
                            >
                              Banned (Unban)
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="action-button secondary compact"
                              disabled={
                                busy || !canManageAccess || !player.xuid
                              }
                              onClick={() =>
                                void handleUpdateServerAccess(row.server_name, {
                                  banned: true,
                                  ban_reason: "Banned from access matrix",
                                })
                              }
                            >
                              Not Banned (Ban)
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="global-players-history-empty">
                No configured servers found.
              </p>
            )}
          </section>
        </div>
      )}

      {activeTab === "moderation" && (
        <div className="player-detail-section-stack">
          {globalBan && (
            <div className="player-fleet-mod-banner">
              <div>
                <strong>Globally Banned</strong>
                <span>
                  {" "}
                  — {globalBan.reason || "No reason recorded"}
                  {globalBan.expires_at
                    ? ` · expires ${formatRelativeTime(globalBan.expires_at)}`
                    : " · permanent"}
                  {globalBan.unban_schedule_id ? " · auto-unban scheduled" : ""}
                </span>
              </div>
              {canManageGlobalBans && (
                <button
                  type="button"
                  className="action-button secondary compact"
                  disabled={busy}
                  onClick={handleRemoveGlobalBan}
                >
                  Remove Global Ban
                </button>
              )}
            </div>
          )}

          {canWarn && (
            <section className="player-detail-panel">
              <h2>
                <AlertTriangle size={15} aria-hidden="true" /> Issue Warning /
                Strike
              </h2>
              <form
                onSubmit={handleIssueWarning}
                className="player-fleet-mod-form-row"
              >
                <input
                  type="text"
                  className="form-input"
                  value={warnReason}
                  onChange={(e) => setWarnReason(e.target.value)}
                  placeholder="Enter warning reason..."
                />
                <button
                  type="submit"
                  className="action-button primary-button compact"
                  disabled={busy || !warnReason.trim()}
                >
                  Record Warning
                </button>
              </form>
            </section>
          )}

          {canManageGlobalBans && player.xuid && !globalBan && (
            <section className="player-detail-panel">
              <h2>
                <Ban size={15} aria-hidden="true" /> Global Ban (All Servers)
              </h2>
              <div className="player-fleet-mod-form-row">
                <select
                  className="form-input player-fleet-duration-select"
                  value={banDuration}
                  onChange={(e) => {
                    const next = e.target.value;
                    setBanDuration(next);
                    if (next === "custom" && !banCustomExpiry) {
                      setBanCustomExpiry(defaultCustomBanDateTime());
                    }
                  }}
                  aria-label="Global ban duration"
                >
                  {BAN_DURATION_PRESETS.map((p) => (
                    <option key={p.label} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
                {banDuration === "custom" && (
                  <input
                    type="datetime-local"
                    className="form-input"
                    aria-label="Global ban unban date and time"
                    value={banCustomExpiry}
                    onChange={(e) => setBanCustomExpiry(e.target.value)}
                    required
                  />
                )}
                <input
                  type="text"
                  className="form-input"
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  placeholder="Optional ban reason..."
                />
                <button
                  type="button"
                  className="action-button danger-button compact"
                  disabled={busy}
                  onClick={handleApplyGlobalBan}
                >
                  Global Ban
                </button>
              </div>
            </section>
          )}

          <section className="player-detail-panel">
            <h2>Moderation History ({moderationEvents.length})</h2>
            <ModerationEventList
              events={moderationEvents}
              canManage={canWarn}
              disabled={busy}
              onUpdateStatus={handleUpdateModerationStatus}
            />
          </section>
        </div>
      )}

      {activeTab === "settings" && canEdit && (
        <div className="player-detail-section-stack">
          <section className="player-detail-panel">
            <h2>Identity, Notes &amp; Linked Account</h2>
            <form
              onSubmit={handleSaveMetadata}
              className="player-detail-edit-form"
            >
              <div className="player-detail-edit-grid">
                <div>
                  <label className="form-label" htmlFor="pd-name">
                    Gamertag *
                  </label>
                  <input
                    id="pd-name"
                    type="text"
                    className="form-input"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="pd-xuid">
                    XUID
                  </label>
                  <input
                    id="pd-xuid"
                    type="text"
                    className="form-input"
                    value={editXuid}
                    onChange={(e) => setEditXuid(e.target.value)}
                    placeholder="Optional 16-digit XUID"
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="pd-alias">
                    Alias
                  </label>
                  <input
                    id="pd-alias"
                    type="text"
                    className="form-input"
                    value={editAlias}
                    onChange={(e) => setEditAlias(e.target.value)}
                    placeholder="Administrative nickname"
                  />
                </div>
                {canLinkUsers && (
                  <div>
                    <label className="form-label" htmlFor="pd-user">
                      Linked BSM Account
                    </label>
                    <select
                      id="pd-user"
                      className="form-input"
                      value={editUserId}
                      onChange={(e) => setEditUserId(e.target.value)}
                    >
                      <option value="">Not linked</option>
                      {users.map((u) => (
                        <option key={u.id} value={String(u.id)}>
                          {u.username} ({u.role})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div>
                <label className="form-label" htmlFor="pd-notes">
                  Notes
                </label>
                <textarea
                  id="pd-notes"
                  rows={4}
                  className="form-input"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Administrative notes..."
                />
              </div>
              <div>
                <button
                  type="submit"
                  className="action-button primary-button"
                  disabled={busy}
                >
                  <Save size={14} aria-hidden="true" /> Save Changes
                </button>
              </div>
            </form>
          </section>

          <section className="player-detail-panel">
            <h2>Merge Duplicate Player</h2>
            <p className="global-players-muted-text">
              Combine this record into another player profile. Sessions,
              lifetime playtime, moderation events, groups, and past gamertags
              will be transferred to the selected target player.
            </p>
            <div className="player-fleet-mod-form-row">
              <select
                className="form-input"
                aria-label="Target player to merge into"
                value={mergeTargetId}
                onChange={(e) => setMergeTargetId(e.target.value)}
              >
                <option value="">Select target player…</option>
                {mergeCandidates.map((cand) => (
                  <option key={cand.id} value={String(cand.id)}>
                    {cand.name}
                    {cand.alias ? ` (${cand.alias})` : ""}
                    {cand.xuid ? ` · ${cand.xuid}` : " · Pending"}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="action-button danger-button compact"
                disabled={busy || !mergeTargetId}
                onClick={() => void handleMergePlayer()}
              >
                Merge into Target
              </button>
            </div>
          </section>
        </div>
      )}

      <Modal
        isOpen={Boolean(liveAction)}
        onClose={() => setLiveAction(null)}
        closeDisabled={busy}
        title={
          liveAction === "kick"
            ? `Kick ${player.name}`
            : liveAction === "message"
              ? `Message ${player.name}`
              : `Transfer ${player.name}`
        }
      >
        <div className="online-modal-body">
          {liveOnlineServers.length > 1 && (
            <div className="online-modal-field">
              <label className="form-label" htmlFor="pd-live-server">
                Server
              </label>
              <select
                id="pd-live-server"
                className="form-input"
                value={liveServer}
                onChange={(e) => setLiveServer(e.target.value)}
              >
                {liveOnlineServers.map((srv) => (
                  <option key={srv} value={srv}>
                    {srv}
                  </option>
                ))}
              </select>
            </div>
          )}

          {liveAction === "kick" && (
            <div className="online-modal-field">
              <label className="form-label" htmlFor="pd-kick-reason">
                Reason (Optional)
              </label>
              <input
                id="pd-kick-reason"
                type="text"
                className="form-input"
                value={kickReason}
                onChange={(e) => setKickReason(e.target.value)}
                placeholder="e.g. AFK"
                autoFocus
              />
            </div>
          )}

          {liveAction === "message" && (
            <>
              <div className="online-modal-field">
                <label className="form-label" htmlFor="pd-msg-mode">
                  Delivery Mode
                </label>
                <select
                  id="pd-msg-mode"
                  className="form-input"
                  value={messageMode}
                  onChange={(e) =>
                    setMessageMode(
                      /** @type {"tell" | "title" | "actionbar"} */ (
                        e.target.value
                      ),
                    )
                  }
                >
                  <option value="tell">Private Whisper (/tell)</option>
                  <option value="title">Screen Title (/title)</option>
                  <option value="actionbar">Action Bar</option>
                </select>
              </div>
              <div className="online-modal-field">
                <label className="form-label" htmlFor="pd-msg-text">
                  Message *
                </label>
                <input
                  id="pd-msg-text"
                  type="text"
                  className="form-input"
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder="Enter message..."
                  autoFocus
                />
              </div>
            </>
          )}

          {liveAction === "transfer" && (
            <>
              <div className="online-modal-field">
                <label className="form-label" htmlFor="pd-transfer-srv">
                  Target Fleet Server (Optional)
                </label>
                <select
                  id="pd-transfer-srv"
                  className="form-input"
                  value={transferTargetServer}
                  onChange={(e) => setTransferTargetServer(e.target.value)}
                >
                  <option value="">Custom host &amp; port</option>
                  {(servers ?? [])
                    .filter((s) => s.name !== liveServer)
                    .map((s) => (
                      <option key={s.name} value={s.name}>
                        {s.name} ({s.running ? "Running" : "Stopped"})
                      </option>
                    ))}
                </select>
              </div>
              <div className="online-modal-field">
                <label className="form-label" htmlFor="pd-transfer-host">
                  Hostname or IP
                </label>
                <input
                  id="pd-transfer-host"
                  type="text"
                  className="form-input"
                  value={transferHost}
                  onChange={(e) => setTransferHost(e.target.value)}
                  placeholder="play.example.com"
                />
              </div>
              <div className="online-modal-field">
                <label className="form-label" htmlFor="pd-transfer-port">
                  Port
                </label>
                <input
                  id="pd-transfer-port"
                  type="text"
                  className="form-input"
                  value={transferPort}
                  onChange={(e) => setTransferPort(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="action-button secondary"
              onClick={() => setLiveAction(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={`action-button ${liveAction === "kick" ? "danger-button" : "primary-button"}`}
              disabled={
                busy ||
                (liveAction === "message" && !messageText.trim()) ||
                (liveAction === "transfer" &&
                  !transferTargetServer &&
                  !transferHost.trim())
              }
              onClick={handleSubmitLiveAction}
            >
              Confirm
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default PlayerDetail;
