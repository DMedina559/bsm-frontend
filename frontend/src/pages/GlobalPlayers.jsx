import { callOperation } from "../api/operations";
import { queryKeys } from "../app/queryKeys";
import { useAccess } from "../app/useAccess";
import { usePreference } from "../app/usePreference";
import { useResourceQuery, useResourceMutation } from "../app/resourceQueries";
import Modal from "../components/Modal";
import PlayerCard from "../components/player/PlayerCard";
import { ModerationEventList } from "../components/player/ModerationEventList";
import { PlayerAnalyticsTab } from "../components/player/PlayerAnalyticsTab";
import QueryStatus from "../components/QueryStatus";
import TaskOutcome from "../components/TaskOutcome";
import Timestamp from "../components/Timestamp";
import { EmptyState, LoadingState, SearchInput } from "../components/ui";
import { useDialog } from "../contexts/DialogContext";
import { useServer } from "../contexts/ServerContext";
import { useToast } from "../contexts/ToastContext";
import { useNavigate } from "react-router-dom";
import { isValidXuid, XUID_ERROR_MESSAGE } from "../utils/xuid";
import {
  BAN_DURATION_PRESETS,
  defaultCustomBanDateTime,
  resolveBanExpiry,
} from "../utils/banDuration";
import {
  formatDuration,
  formatRelativeTime,
  timestampDetails,
} from "../utils/time";
import {
  PLAYER_JSON_KINDS,
  exportPlayersJson,
  parsePlayersImportJson,
} from "../utils/playerJsonTransfer";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertTriangle,
  Ban,
  Clock,
  Download,
  FileText,
  Grid2X2,
  History,
  LayoutGrid,
  Link2,
  List,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Scan,
  Server,
  ShieldAlert,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import "./GlobalPlayers.css";

const normalizeName = (value) => (value || "").trim().toLowerCase();

const getStagedKey = (entry) =>
  entry.xuid ? `xuid:${entry.xuid}` : `name:${normalizeName(entry.name)}`;

const formatDisconnectReason = (reason) => {
  if (reason === "server_exit") return "Server stopped";
  if (reason === "reconnected") return "Reconnected";
  return "";
};

const PLAYER_LAYOUTS = [
  { id: "grid", label: "Grid", Icon: LayoutGrid },
  { id: "compact", label: "Compact", Icon: Grid2X2 },
  { id: "list", label: "List", Icon: List },
];

const GlobalPlayers = () => {
  const { confirmAction } = useDialog();
  const { access } = useAccess();
  const { servers, setSelectedServer } = useServer();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [viewLayout, setViewLayout] = usePreference(
    "playerFleetLayout",
    "grid",
  );

  const canScanPlayers = access("scan_players").state !== "denied";
  const canAddPlayers = access("add_players").state !== "denied";
  const canEditPlayers = access("update_player").state !== "denied";
  const canRemovePlayers = access("remove_players").state !== "denied";
  const canViewHistory = access("get_player_history").state !== "denied";
  const canViewModeration = access("get_player_moderation").state !== "denied";
  const canWarnPlayers = access("add_player_warning").state !== "denied";
  const canViewGlobalBans = access("get_global_bans").state !== "denied";
  const canManageGlobalBans = access("add_global_ban").state !== "denied";
  const canPruneModeration =
    access("prune_player_moderation_events").state !== "denied";
  const canViewGroups = access("list_player_groups").state !== "denied";
  const canManageGroups = access("create_player_group").state !== "denied";
  const canLinkUsers = access("link_player_user").state !== "denied";
  const canListUsers = access("list_users").state !== "denied";
  const hasRowActions =
    canViewHistory ||
    canViewModeration ||
    canWarnPlayers ||
    canManageGlobalBans ||
    canEditPlayers ||
    canRemovePlayers;

  const resourceQuery = useResourceQuery("globalPlayers");
  const players = useMemo(() => resourceQuery.data ?? [], [resourceQuery.data]);
  const initialLoading = resourceQuery.isPending;
  const loading = resourceQuery.isFetching;

  const usersQuery = useResourceQuery("users", undefined, {
    enabled: canLinkUsers && canListUsers,
  });
  const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data]);

  // Single-entry add form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [playerName, setPlayerName] = useState("");
  const [playerXuid, setPlayerXuid] = useState("");
  const [playerAlias, setPlayerAlias] = useState("");
  const [playerNotes, setPlayerNotes] = useState("");
  const nameInputRef = useRef(null);
  const importInputRef = useRef(null);

  // Player session history modal state
  const [historyPlayer, setHistoryPlayer] = useState(/** @type {any} */ (null));
  const [historyData, setHistoryData] = useState(/** @type {any} */ (null));
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  // Top-level Player Fleet tab: players | groups | bans | analytics
  const [fleetTab, setFleetTab] = useState(
    /** @type {"players" | "groups" | "bans" | "analytics"} */ ("players"),
  );

  // Fleet global bans & per-player moderation modal state
  const [globalBans, setGlobalBans] = useState(/** @type {any[]} */ ([]));
  const [pruneDays, setPruneDays] = useState("90");
  const [pruneVoidedOnly, setPruneVoidedOnly] = useState(false);
  const [prunePreviewCount, setPrunePreviewCount] = useState(
    /** @type {number | null} */ (null),
  );

  // Managed player groups & bulk apply state
  const [playerGroups, setPlayerGroups] = useState(/** @type {any[]} */ ([]));
  const [groupFilterId, setGroupFilterId] = useState(
    /** @type {number | null} */ (null),
  );
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupColor, setNewGroupColor] = useState("#3b82f6");
  const [newGroupDesc, setNewGroupDesc] = useState("");
  const [applyGroup, setApplyGroup] = useState(/** @type {any} */ (null));
  const [applyAction, setApplyAction] = useState(
    /** @type {"allowlist_add" | "allowlist_remove" | "permissions_set" | "permissions_remove" | "ban_add" | "ban_remove"} */ (
      "allowlist_add"
    ),
  );
  const [applyServers, setApplyServers] = useState(
    /** @type {string[]} */ ([]),
  );
  const [applyPermission, setApplyPermission] = useState(
    /** @type {"visitor" | "member" | "operator"} */ ("member"),
  );
  const [applyIgnoresLimit, setApplyIgnoresLimit] = useState(false);
  const [applyReason, setApplyReason] = useState("");
  const [moderationPlayer, setModerationPlayer] = useState(
    /** @type {any} */ (null),
  );
  const [moderationEvents, setModerationEvents] = useState(
    /** @type {any[]} */ ([]),
  );
  const [moderationLoading, setModerationLoading] = useState(false);
  const [moderationError, setModerationError] = useState("");
  const [warnReason, setWarnReason] = useState("");
  const [globalBanReason, setGlobalBanReason] = useState("");
  const [globalBanDuration, setGlobalBanDuration] = useState("");
  const [globalBanCustomExpiry, setGlobalBanCustomExpiry] = useState("");

  // Quick live action modal state (Message / Kick / Transfer from PlayerCard)
  const [quickAction, setQuickAction] = useState(
    /** @type {{ type: "kick" | "message" | "transfer", player: any, serverName: string } | null} */ (
      null
    ),
  );
  const [quickKickReason, setQuickKickReason] = useState("");
  const [quickMessageText, setQuickMessageText] = useState("");
  const [quickMessageMode, setQuickMessageMode] = useState(
    /** @type {"tell" | "title" | "actionbar"} */ ("tell"),
  );
  const [quickTransferServer, setQuickTransferServer] = useState("");
  const [quickTransferHost, setQuickTransferHost] = useState("");
  const [quickTransferPort, setQuickTransferPort] = useState("19132");

  // Edit player modal state
  const [editingPlayer, setEditingPlayer] = useState(
    /** @type {{id: number, name: string, xuid: string, alias: string, notes: string, user_id: number | null} | null} */ (
      null
    ),
  );
  const [editName, setEditName] = useState("");
  const [editXuid, setEditXuid] = useState("");
  const [editAlias, setEditAlias] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editUserId, setEditUserId] = useState("");
  const [editError, setEditError] = useState("");

  // Staged batch additions state
  const [stagedEntries, setStagedEntries] = useState(
    /** @type {Array<{key: string, xuid: string, name: string, alias: string, notes: string}>} */ ([]),
  );

  // Multi-select bulk removal state (keyed by DB player ID)
  const [selectedIds, setSelectedIds] = useState(/** @type {number[]} */ ([]));

  // Search & quick filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState(
    /** @type {"all" | "online" | "pending" | "linked"} */ ("all"),
  );

  const write = useResourceMutation(
    ({ id, options }, { session }) =>
      callOperation(id, { ...options, session }),
    [queryKeys.globalPlayers()],
  );
  /** @type {typeof callOperation} */
  const writeOperation = (id, ...args) =>
    write.mutateAsync({ id, options: args[0] });

  const scanLoading = write.pendingVariables.some(
    (variables) => variables?.id === "scan_players",
  );
  const addLoading = write.pendingVariables.some(
    (variables) => variables?.id === "add_players",
  );
  const updateLoading = write.pendingVariables.some(
    (variables) =>
      variables?.id === "update_player" || variables?.id === "link_player_user",
  );
  const actionLoading = write.isPending;

  const existingIndex = useMemo(() => {
    const byXuid = new Map();
    const byName = new Map();
    for (const player of players) {
      if (player.xuid) {
        byXuid.set(String(player.xuid).trim(), player);
      }
      const nameKey = normalizeName(player.name);
      if (nameKey) {
        byName.set(nameKey, player);
      }
    }
    return { byXuid, byName };
  }, [players]);

  const onlineIndex = useMemo(() => {
    const byXuid = new Map();
    const byName = new Map();
    const recordServer = (map, key, serverName) => {
      if (!key) return;
      const list = map.get(key);
      if (list) {
        if (!list.includes(serverName)) list.push(serverName);
      } else {
        map.set(key, [serverName]);
      }
    };
    for (const server of servers ?? []) {
      const serverName = server?.name || "server";
      for (const player of server?.players ?? []) {
        if (player.xuid) {
          recordServer(byXuid, String(player.xuid).trim(), serverName);
        }
        const nameKey = normalizeName(player.name);
        if (nameKey) {
          recordServer(byName, nameKey, serverName);
        }
      }
    }
    return { byXuid, byName };
  }, [servers]);

  const enrichedPlayers = useMemo(() => {
    const list = players.map((player) => {
      const xuid = player.xuid ? String(player.xuid).trim() : "";
      const name = (player.name || "").trim();
      const alias = (player.alias || "").trim();
      const notes = (player.notes || "").trim();
      const linkedUsername = (player.linked_username || "").trim();
      const backendOnlineServers = Array.isArray(player.online_servers)
        ? player.online_servers
        : [];
      const liveOnlineServers =
        (xuid && onlineIndex.byXuid.get(xuid)) ||
        (name && onlineIndex.byName.get(normalizeName(name))) ||
        [];
      const onlineServers = Array.from(
        new Set([...backendOnlineServers, ...liveOnlineServers]),
      ).sort();
      return {
        ...player,
        name,
        xuid,
        alias,
        notes,
        linkedUsername,
        onlineServers,
        isOnline: Boolean(player.is_online) || onlineServers.length > 0,
      };
    });

    list.sort((a, b) => {
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      return (a.name || a.alias || a.xuid).localeCompare(
        b.name || b.alias || b.xuid,
      );
    });

    return list;
  }, [players, onlineIndex]);

  const playerStats = useMemo(() => {
    let online = 0;
    let pending = 0;
    let linked = 0;
    for (const player of enrichedPlayers) {
      if (player.isOnline) online += 1;
      if (!player.xuid) pending += 1;
      if (player.linkedUsername) linked += 1;
    }
    return {
      total: enrichedPlayers.length,
      online,
      pending,
      linked,
    };
  }, [enrichedPlayers]);

  const filteredPlayers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return enrichedPlayers.filter((player) => {
      if (statusFilter === "online" && !player.isOnline) return false;
      if (statusFilter === "pending" && player.xuid) return false;
      if (statusFilter === "linked" && !player.linkedUsername) return false;
      if (
        groupFilterId !== null &&
        !(player.groups || []).some((g) => g.id === groupFilterId)
      ) {
        return false;
      }
      if (!query) return true;
      return (
        player.name.toLowerCase().includes(query) ||
        player.xuid.toLowerCase().includes(query) ||
        player.alias.toLowerCase().includes(query) ||
        player.notes.toLowerCase().includes(query) ||
        player.linkedUsername.toLowerCase().includes(query) ||
        (player.last_server || "").toLowerCase().includes(query) ||
        player.onlineServers.some((srv) => srv.toLowerCase().includes(query)) ||
        (player.groups || []).some((g) =>
          (g.name || "").toLowerCase().includes(query),
        )
      );
    });
  }, [enrichedPlayers, searchQuery, statusFilter, groupFilterId]);

  const loadGlobalBans = useCallback(async () => {
    if (!canViewGlobalBans) return;
    try {
      const res = await callOperation("get_global_bans", {
        query: { include_expired: false },
      });
      setGlobalBans(Array.isArray(res?.bans) ? res.bans : []);
    } catch {
      // Ignore if endpoint is unavailable or unauthorized
    }
  }, [canViewGlobalBans]);

  const loadPlayerGroups = useCallback(async () => {
    if (!canViewGroups) return;
    try {
      const res = await callOperation("list_player_groups", {});
      setPlayerGroups(Array.isArray(res?.groups) ? res.groups : []);
    } catch {
      // Ignore if endpoint is unavailable or unauthorized
    }
  }, [canViewGroups]);

  useEffect(() => {
    void loadGlobalBans();
    void loadPlayerGroups();
  }, [loadGlobalBans, loadPlayerGroups]);

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    const cleanName = newGroupName.trim();
    if (!cleanName) return;
    try {
      await writeOperation("create_player_group", {
        body: {
          name: cleanName,
          color: newGroupColor || null,
          description: newGroupDesc.trim() || null,
          player_ids: selectedIds,
        },
      });
      addToast(`Created player group "${cleanName}".`, "success");
      setNewGroupName("");
      setNewGroupDesc("");
      await loadPlayerGroups();
    } catch (error) {
      addToast(error.message || "Failed to create player group.", "error");
    }
  };

  const handleDeleteGroup = async (group) => {
    const confirmed = await confirmAction({
      title: `Delete group "${group.name}"?`,
      message: "Players themselves will not be deleted.",
      confirmLabel: "Delete Group",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      await writeOperation("delete_player_group", {
        path: { group_id: group.id },
      });
      addToast(`Deleted group "${group.name}".`, "success");
      if (groupFilterId === group.id) setGroupFilterId(null);
      await loadPlayerGroups();
    } catch (error) {
      addToast(error.message || "Failed to delete group.", "error");
    }
  };

  const handleAddSelectedToGroup = async (groupId) => {
    if (!groupId || selectedIds.length === 0) return;
    try {
      await writeOperation("set_player_group_members", {
        path: { group_id: Number(groupId) },
        body: { add_player_ids: selectedIds },
      });
      addToast(`Added ${selectedIds.length} player(s) to group.`, "success");
      setSelectedIds([]);
      await loadPlayerGroups();
    } catch (error) {
      addToast(error.message || "Failed to update group members.", "error");
    }
  };

  const handleOpenApplyGroup = (group) => {
    setApplyGroup(group);
    setApplyAction("allowlist_add");
    setApplyServers((servers ?? []).map((s) => s.name));
    setApplyPermission("member");
    setApplyIgnoresLimit(false);
    setApplyReason("");
  };

  const handleSubmitApplyGroup = async () => {
    if (!applyGroup || applyServers.length === 0) return;
    try {
      const res = await writeOperation("apply_player_group", {
        path: { group_id: applyGroup.id },
        body: {
          servers: applyServers,
          action: applyAction,
          ...(applyAction === "allowlist_add"
            ? { ignores_player_limit: applyIgnoresLimit }
            : {}),
          ...(applyAction === "permissions_set"
            ? { permission: applyPermission }
            : {}),
          ...(applyReason.trim() ? { reason: applyReason.trim() } : {}),
        },
      });
      addToast(
        res?.message ||
          `Applied group "${applyGroup.name}" across ${applyServers.length} server(s).`,
        "success",
      );
      setApplyGroup(null);
    } catch (error) {
      addToast(error.message || "Failed to apply group.", "error");
    }
  };

  const globalBanByXuid = useMemo(() => {
    const map = new Map();
    for (const b of globalBans) {
      if (b?.xuid) map.set(String(b.xuid).trim(), b);
    }
    return map;
  }, [globalBans]);

  const activeFleetServers = useMemo(() => {
    return (servers ?? [])
      .filter((srv) => srv?.running && (srv.players?.length || 0) > 0)
      .map((srv) => ({
        name: srv.name,
        players: (srv.players ?? []).map((p) => {
          const xuid = p.xuid ? String(p.xuid).trim() : "";
          const known =
            (xuid && existingIndex.byXuid.get(xuid)) ||
            existingIndex.byName.get(normalizeName(p.name)) ||
            null;
          return {
            name: p.name,
            xuid,
            alias: known?.alias || "",
            last_seen_at: known?.last_seen_at || null,
            playerRecord: known,
          };
        }),
      }));
  }, [servers, existingIndex]);

  const loadPlayerModeration = useCallback(
    async (playerId) => {
      if (!canViewModeration || typeof playerId !== "number") return;
      setModerationLoading(true);
      setModerationError("");
      try {
        const res = await callOperation("get_player_moderation", {
          path: { player_id: playerId },
          query: { limit: 50, offset: 0 },
        });
        setModerationEvents(Array.isArray(res?.events) ? res.events : []);
      } catch (error) {
        setModerationError(
          error.message || "Failed to load moderation history.",
        );
        setModerationEvents([]);
      } finally {
        setModerationLoading(false);
      }
    },
    [canViewModeration],
  );

  const handleOpenModeration = (player) => {
    setModerationPlayer(player);
    setWarnReason("");
    setGlobalBanReason("");
    setGlobalBanDuration("");
    setGlobalBanCustomExpiry("");
    setModerationEvents([]);
    setModerationError("");
    if (typeof player?.id === "number") {
      void loadPlayerModeration(player.id);
    }
  };

  const handleCloseModeration = () => {
    setModerationPlayer(null);
    setModerationEvents([]);
    setModerationError("");
  };

  const handleIssueWarning = async (e) => {
    e.preventDefault();
    if (!moderationPlayer || typeof moderationPlayer.id !== "number") return;
    const reason = warnReason.trim();
    if (!reason) {
      addToast("Warning reason is required.", "error");
      return;
    }
    try {
      await writeOperation("add_player_warning", {
        path: { player_id: moderationPlayer.id },
        body: { reason },
      });
      addToast(`Warning recorded for ${moderationPlayer.name}.`, "success");
      setWarnReason("");
      await Promise.all([
        loadPlayerModeration(moderationPlayer.id),
        fetchPlayers(),
      ]);
    } catch (error) {
      addToast(error.message || "Failed to record warning.", "error");
    }
  };

  const handleUpdateModerationStatus = async (eventId, nextStatus) => {
    if (!moderationPlayer || typeof moderationPlayer.id !== "number") return;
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
        path: { player_id: moderationPlayer.id, event_id: eventId },
        body: {
          status: nextStatus,
          ...(resolutionNote ? { resolution_note: resolutionNote } : {}),
        },
      });
      addToast(`Moderation event marked as ${nextStatus}.`, "success");
      await Promise.all([
        loadPlayerModeration(moderationPlayer.id),
        loadGlobalBans(),
        fetchPlayers(),
      ]);
    } catch (error) {
      addToast(error.message || "Failed to update moderation status.", "error");
    }
  };

  const handleGlobalBanPlayer = async () => {
    if (!moderationPlayer?.xuid) {
      addToast("Verified XUID is required to globally ban a player.", "error");
      return;
    }
    const { fields: expiryFields, error: expiryError } = resolveBanExpiry(
      globalBanDuration,
      globalBanCustomExpiry,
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
              name: moderationPlayer.name,
              xuid: moderationPlayer.xuid,
              reason: globalBanReason.trim() || null,
              ...expiryFields,
            },
          ],
        },
      });
      addToast(
        `${moderationPlayer.name} globally banned${isTemporary ? " (auto-unban scheduled)" : ""}.`,
        "success",
      );
      setGlobalBanReason("");
      setGlobalBanDuration("");
      setGlobalBanCustomExpiry("");
      await loadGlobalBans();
      if (typeof moderationPlayer.id === "number") {
        await loadPlayerModeration(moderationPlayer.id);
      }
    } catch (error) {
      addToast(error.message || "Failed to apply global ban.", "error");
    }
  };

  const handleRemoveGlobalBan = async (xuid, name) => {
    const prompted = window.prompt(
      `Optional reason for removing global ban on ${name || xuid}:`,
      "",
    );
    if (prompted === null) return;
    const reason = prompted.trim() || "Unbanned from Player Fleet";
    try {
      await writeOperation("remove_global_ban", {
        body: { players: [xuid], reason },
      });
      addToast(`Removed global ban for ${name || xuid}.`, "success");
      await loadGlobalBans();
      if (moderationPlayer && typeof moderationPlayer.id === "number") {
        await loadPlayerModeration(moderationPlayer.id);
      }
    } catch (error) {
      addToast(error.message || "Failed to remove global ban.", "error");
    }
  };

  const handlePruneModeration = async (dryRun) => {
    const days = Math.max(0, Number.parseInt(pruneDays, 10) || 0);
    if (days <= 0 && !pruneVoidedOnly) {
      addToast(
        "Enter days > 0 or enable 'Voided events only' to prune.",
        "error",
      );
      return;
    }
    if (!dryRun) {
      const ok = await confirmAction({
        title: "Prune moderation log entries?",
        message: pruneVoidedOnly
          ? `Permanently delete voided moderation events${days > 0 ? ` older than ${days} days` : ""}?`
          : `Permanently delete all moderation events older than ${days} days?`,
        confirmLabel: "Prune Logs",
        variant: "danger",
      });
      if (!ok) return;
    }
    try {
      const res = await writeOperation("prune_player_moderation_events", {
        body: {
          older_than_days: days,
          voided_only: pruneVoidedOnly,
          dry_run: dryRun,
        },
      });
      const count = res?.pruned_count ?? 0;
      if (dryRun) {
        setPrunePreviewCount(count);
        addToast(`Preview: ${count} moderation event(s) match.`, "info");
      } else {
        setPrunePreviewCount(null);
        addToast(`Pruned ${count} moderation event(s).`, "success");
        await fetchPlayers();
      }
    } catch (error) {
      addToast(error.message || "Failed to prune moderation events.", "error");
    }
  };

  const handleOpenProfile = useCallback(
    (player) => {
      if (typeof player?.id === "number") {
        navigate(`/players/${player.id}`);
      }
    },
    [navigate],
  );

  const handleOpenServer = useCallback(
    async (serverName) => {
      if ((await setSelectedServer(serverName)) !== false) {
        navigate("/monitor");
      }
    },
    [setSelectedServer, navigate],
  );

  const handleOpenQuickAction = useCallback((type, player, serverName) => {
    setQuickAction({ type, player, serverName });
    setQuickKickReason("");
    setQuickMessageText("");
    setQuickMessageMode("tell");
    setQuickTransferServer("");
    setQuickTransferHost("");
    setQuickTransferPort("19132");
  }, []);

  const handleSubmitQuickAction = async () => {
    if (!quickAction) return;
    const { type, player, serverName } = quickAction;
    try {
      if (type === "kick") {
        await writeOperation("kick_server_players", {
          path: { server_name: serverName },
          body: {
            players: [player.name],
            reason: quickKickReason.trim() || null,
          },
        });
        addToast(`Kicked ${player.name} from ${serverName}.`, "success");
      } else if (type === "message") {
        await writeOperation("message_server_players", {
          path: { server_name: serverName },
          body: {
            players: [player.name],
            message: quickMessageText.trim(),
            mode: quickMessageMode,
          },
        });
        addToast(`Message sent to ${player.name}.`, "success");
      } else if (type === "transfer") {
        const parsedPort = quickTransferPort.trim()
          ? Number(quickTransferPort)
          : null;
        await writeOperation("transfer_server_players", {
          path: { server_name: serverName },
          body: {
            players: [player.name],
            ...(quickTransferServer
              ? { target_server: quickTransferServer }
              : {}),
            ...(quickTransferHost.trim()
              ? { host: quickTransferHost.trim() }
              : {}),
            ...(parsedPort !== null ? { port: parsedPort } : {}),
          },
        });
        addToast(`Transfer initiated for ${player.name}.`, "success");
      }
      setQuickAction(null);
    } catch (error) {
      addToast(error.message || `Failed to ${type} ${player.name}.`, "error");
    }
  };

  const loadPlayerHistory = useCallback(async (playerId) => {
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const result = await callOperation("get_player_history", {
        path: { player_id: playerId },
        query: { limit: 50 },
      });
      setHistoryData(result);
    } catch (error) {
      setHistoryError(error.message || "Failed to load player history.");
      setHistoryData(null);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!historyPlayer || typeof historyPlayer.id !== "number") return;
    let active = true;
    setHistoryLoading(true);
    setHistoryError("");
    callOperation("get_player_history", {
      path: { player_id: historyPlayer.id },
      query: { limit: 50 },
    })
      .then((result) => {
        if (!active) return;
        setHistoryData(result);
      })
      .catch((error) => {
        if (!active) return;
        setHistoryError(error.message || "Failed to load player history.");
        setHistoryData(null);
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [historyPlayer]);

  const handleOpenHistory = (player) => {
    if (typeof player?.id !== "number") return;
    setHistoryData(null);
    setHistoryError("");
    setHistoryPlayer(player);
  };

  const handleCloseHistory = () => {
    setHistoryPlayer(null);
    setHistoryData(null);
    setHistoryError("");
  };

  const visibleIds = useMemo(
    () =>
      filteredPlayers
        .map((player) => player.id)
        .filter((id) => typeof id === "number"),
    [filteredPlayers],
  );
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedPlayers = useMemo(
    () => enrichedPlayers.filter((player) => selectedIdSet.has(player.id)),
    [enrichedPlayers, selectedIdSet],
  );
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIdSet.has(id));

  const toggleSelectRow = (id) => {
    if (typeof id !== "number") return;
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const reportBatchResult = (response, fallbackSuccessMessage) => {
    const appliedCount = Array.isArray(response?.applied)
      ? response.applied.length
      : 0;
    const skippedCount = Array.isArray(response?.skipped)
      ? response.skipped.length
      : 0;
    const failedCount =
      response?.failed && typeof response.failed === "object"
        ? Object.keys(response.failed).length
        : 0;

    if (failedCount > 0) {
      addToast(
        response?.message ||
          `Completed with ${appliedCount} applied, ${skippedCount} skipped, ${failedCount} failed.`,
        "warning",
      );
      return;
    }
    if (appliedCount === 0 && skippedCount > 0) {
      addToast(
        response?.message || `No changes applied (${skippedCount} skipped).`,
        "info",
      );
      return;
    }
    if (appliedCount > 0 && skippedCount > 0) {
      addToast(
        response?.message ||
          `Saved ${appliedCount} player(s) (${skippedCount} unchanged).`,
        "success",
      );
      return;
    }
    addToast(fallbackSuccessMessage || response?.message || "Done.", "success");
  };

  const fetchPlayers = async () => {
    const result = await resourceQuery.refetch();
    if (result.error) addToast(result.error.message, "error");
    return result.isSuccess;
  };

  const handleRefresh = async () => {
    const success = await fetchPlayers();
    if (success) {
      addToast("Players list refreshed.", "success");
    }
  };

  const handleScan = async () => {
    try {
      const response = await writeOperation("scan_players");
      if (response && response.status === "success") {
        addToast(response.message || "Scan started.", "success");
      } else if (["partial", "skipped"].includes(response?.status)) {
        addToast(response.message || "Scan incomplete.", "warning");
      } else {
        addToast(response?.message || "Scan failed.", "error");
      }
    } catch (error) {
      addToast(error.message || "Error triggering scan.", "error");
    }
  };

  const stagePlayers = (entries) => {
    if (!entries.length) return;
    setStagedEntries((prev) => {
      const next = [...prev];
      for (const raw of entries) {
        const name = (raw.name || "").trim();
        const xuid = (raw.xuid || "").trim();
        const alias = (raw.alias || "").trim();
        const notes = (raw.notes || "").trim();
        if (!name) continue;
        const entry = {
          key: getStagedKey({ name, xuid }),
          name,
          xuid,
          alias,
          notes,
        };
        const existingIdx = next.findIndex(
          (item) =>
            item.key === entry.key ||
            (entry.xuid && item.xuid === entry.xuid) ||
            normalizeName(item.name) === normalizeName(entry.name),
        );
        if (existingIdx >= 0) {
          next[existingIdx] = entry;
        } else {
          next.push(entry);
        }
      }
      return next;
    });
  };

  const handleStageSingle = (e) => {
    e.preventDefault();
    const trimmedName = playerName.trim();
    const trimmedXuid = playerXuid.trim();
    const trimmedAlias = playerAlias.trim();
    const trimmedNotes = playerNotes.trim();
    if (!trimmedName) return;
    if (trimmedXuid && !isValidXuid(trimmedXuid)) {
      addToast(XUID_ERROR_MESSAGE, "error");
      return;
    }

    stagePlayers([
      {
        name: trimmedName,
        xuid: trimmedXuid,
        alias: trimmedAlias,
        notes: trimmedNotes,
      },
    ]);
    setPlayerName("");
    setPlayerXuid("");
    setPlayerAlias("");
    setPlayerNotes("");
  };

  const handleRemoveStaged = (key) => {
    setStagedEntries((prev) => prev.filter((item) => item.key !== key));
  };

  const handleSaveStaged = async () => {
    if (stagedEntries.length === 0) return;

    try {
      const response = await writeOperation("add_players", {
        body: {
          players: stagedEntries.map((entry) => ({
            name: entry.name,
            ...(entry.xuid ? { xuid: entry.xuid } : {}),
            ...(entry.alias ? { alias: entry.alias } : {}),
            ...(entry.notes ? { notes: entry.notes } : {}),
          })),
        },
      });
      reportBatchResult(
        response,
        `Saved ${stagedEntries.length} player(s) to global database.`,
      );
      setStagedEntries([]);
    } catch (error) {
      addToast(error.message || "Error saving players.", "error");
    }
  };

  const handleEditPlayer = (player) => {
    setEditingPlayer({
      id: player.id,
      name: player.name || "",
      xuid: player.xuid || "",
      alias: player.alias || "",
      notes: player.notes || "",
      user_id: player.user_id ?? null,
    });
    setEditName(player.name || "");
    setEditXuid(player.xuid || "");
    setEditAlias(player.alias || "");
    setEditNotes(player.notes || "");
    setEditUserId(player.user_id != null ? String(player.user_id) : "");
    setEditError("");
  };

  const handleCloseEditModal = () => {
    if (updateLoading) return;
    setEditingPlayer(null);
    setEditName("");
    setEditXuid("");
    setEditAlias("");
    setEditNotes("");
    setEditUserId("");
    setEditError("");
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingPlayer) return;
    const trimmedName = editName.trim();
    const trimmedXuid = editXuid.trim();
    const trimmedAlias = editAlias.trim();
    const trimmedNotes = editNotes.trim();
    if (!trimmedName) {
      setEditError("Gamertag is required.");
      return;
    }
    if (trimmedXuid && !isValidXuid(trimmedXuid)) {
      setEditError(XUID_ERROR_MESSAGE);
      return;
    }

    setEditError("");
    try {
      const response = await writeOperation("update_player", {
        path: { player_id: editingPlayer.id },
        body: {
          name: trimmedName,
          xuid: trimmedXuid || null,
          alias: trimmedAlias || null,
          notes: trimmedNotes || null,
        },
      });

      const nextUserId = editUserId ? Number(editUserId) : null;
      if (canLinkUsers && nextUserId !== editingPlayer.user_id) {
        await writeOperation("link_player_user", {
          path: { player_id: editingPlayer.id },
          body: { user_id: nextUserId },
        });
      }

      addToast(
        response?.message || `Updated player ${trimmedName}.`,
        "success",
      );
      setEditingPlayer(null);
      setEditName("");
      setEditXuid("");
      setEditAlias("");
      setEditNotes("");
      setEditUserId("");
    } catch (error) {
      const message = error.message || "Failed to update player.";
      setEditError(message);
      addToast(message, "error");
    }
  };

  const handleRemovePlayer = async (player) => {
    if (typeof player?.id !== "number") return;
    const label = player.alias
      ? `${player.name} (${player.alias})`
      : player.name || player.xuid;
    if (
      !(await confirmAction({
        title: "Remove player",
        message: `Remove ${label}${player.xuid ? ` (${player.xuid})` : ""} from the global player database?`,
        confirmLabel: "Remove player",
        variant: "danger",
      }))
    ) {
      return;
    }

    try {
      const response = await writeOperation("remove_players", {
        body: { player_ids: [player.id] },
      });
      reportBatchResult(response, `Removed ${label} from global database.`);
      setSelectedIds((prev) => prev.filter((id) => id !== player.id));
    } catch (error) {
      addToast(error.message || "Failed to remove player.", "error");
    }
  };

  const handleBulkRemove = async () => {
    if (selectedPlayers.length === 0) return;
    const ids = selectedPlayers
      .map((player) => player.id)
      .filter((id) => typeof id === "number");
    if (ids.length === 0) return;
    if (
      !(await confirmAction({
        title: "Remove selected players",
        message: `Remove ${ids.length} selected player(s) from the global player database?`,
        confirmLabel: `Remove ${ids.length}`,
        variant: "danger",
      }))
    ) {
      return;
    }

    try {
      const response = await writeOperation("remove_players", {
        body: { player_ids: ids },
      });
      reportBatchResult(
        response,
        `Removed ${ids.length} player(s) from global database.`,
      );
      setSelectedIds([]);
    } catch (error) {
      addToast(error.message || "Bulk removal failed.", "error");
    }
  };

  const handleExportJson = () => {
    if (players.length === 0) {
      addToast("No players to export.", "info");
      return;
    }
    const { count } = exportPlayersJson(
      PLAYER_JSON_KINDS.GLOBAL_PLAYERS,
      players,
    );
    addToast(`Exported ${count} player(s) to JSON.`, "success");
  };

  const handleImportJson = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      const text = await file.text();
      const { valid, errors } = parsePlayersImportJson(
        text,
        PLAYER_JSON_KINDS.GLOBAL_PLAYERS,
      );
      if (valid.length === 0) {
        addToast(
          errors[0]?.message || "No valid player entries found in JSON file.",
          "error",
        );
        return;
      }

      const existingKeys = new Set(stagedEntries.map((item) => item.key));
      let addedCount = 0;
      let updatedCount = 0;
      for (const entry of valid) {
        const key = getStagedKey(entry);
        if (existingKeys.has(key)) {
          updatedCount += 1;
        } else {
          existingKeys.add(key);
          addedCount += 1;
        }
      }
      stagePlayers(valid);

      const parts = [];
      if (addedCount > 0) parts.push(`${addedCount} added`);
      if (updatedCount > 0) parts.push(`${updatedCount} updated`);
      if (errors.length > 0) parts.push(`${errors.length} invalid skipped`);
      addToast(
        `Merged ${valid.length} player(s) into staging (${parts.join(", ")}).`,
        errors.length > 0 ? "warning" : "success",
      );
    } catch (error) {
      addToast(error.message || "Failed to import JSON file.", "error");
    }
  };

  const outcomeError = write.error?.data?.error;
  const outcomeResult =
    write.data &&
    (write.data.status === "partial" || write.data.status === "failed")
      ? write.data
      : null;

  const totalColumns = 4 + (canRemovePlayers ? 1 : 0) + (hasRowActions ? 1 : 0);

  return (
    <div className="container global-players-page">
      <QueryStatus query={resourceQuery} />
      {(outcomeResult || outcomeError) && (
        <TaskOutcome result={outcomeResult} error={outcomeError} />
      )}
      <div className="header">
        <h1>Player Fleet</h1>
        <div className="header-actions">
          {canAddPlayers && (
            <>
              <button
                className={`action-button ${showAddForm ? "secondary" : "primary-button"} compact`}
                onClick={() => {
                  setShowAddForm((prev) => {
                    const next = !prev;
                    if (next) {
                      setTimeout(() => nameInputRef.current?.focus(), 0);
                    }
                    return next;
                  });
                }}
                aria-expanded={showAddForm}
                type="button"
              >
                <UserPlus size={14} aria-hidden="true" />{" "}
                {showAddForm ? "Hide Add Form" : "Add Player"}
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                hidden
                aria-label="Import global players JSON file"
                onChange={handleImportJson}
              />
              <button
                className="action-button secondary compact"
                onClick={() => importInputRef.current?.click()}
                disabled={actionLoading}
                title="Import players from BSM JSON into staging"
                type="button"
              >
                <Upload size={14} aria-hidden="true" /> Import
              </button>
            </>
          )}
          <button
            className="action-button secondary compact"
            onClick={handleExportJson}
            disabled={loading || players.length === 0}
            title="Export global players as BSM JSON"
            type="button"
          >
            <Download size={14} aria-hidden="true" /> Export
          </button>
          {canScanPlayers && (
            <button
              className="action-button secondary compact"
              onClick={handleScan}
              disabled={scanLoading || actionLoading}
              title="Scan server logs for players"
              type="button"
              aria-label="Scan server logs for players"
            >
              <Scan
                size={14}
                className={scanLoading ? "spin" : ""}
                aria-hidden="true"
              />
              {scanLoading ? "Scanning..." : "Scan"}
            </button>
          )}
          <button
            className="action-button secondary compact"
            onClick={handleRefresh}
            disabled={loading || actionLoading}
            title="Reload global players"
            type="button"
          >
            <RefreshCw
              size={14}
              className={loading ? "spin" : ""}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>
      </div>

      <section
        className="player-fleet-overview"
        aria-label="Player fleet overview"
      >
        <div className="player-fleet-kpi-grid">
          <div className="player-fleet-kpi-card">
            <span className="player-fleet-kpi-label">
              <Users size={14} aria-hidden="true" /> Online Now
            </span>
            <strong className="player-fleet-kpi-value">
              {playerStats.online}
            </strong>
            <span className="player-fleet-kpi-sub">
              across {activeFleetServers.length} active server
              {activeFleetServers.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="player-fleet-kpi-card">
            <span className="player-fleet-kpi-label">
              <Server size={14} aria-hidden="true" /> Known Players
            </span>
            <strong className="player-fleet-kpi-value">
              {playerStats.total}
            </strong>
            <span className="player-fleet-kpi-sub">
              {playerStats.linked} linked · {playerStats.pending} pending
            </span>
          </div>
          {canViewGlobalBans && (
            <button
              type="button"
              className={`player-fleet-kpi-card player-fleet-kpi-interactive${fleetTab === "bans" ? " is-active" : ""}`}
              onClick={() =>
                setFleetTab((prev) => (prev === "bans" ? "players" : "bans"))
              }
            >
              <span className="player-fleet-kpi-label">
                <Ban size={14} aria-hidden="true" /> Global Bans
              </span>
              <strong className="player-fleet-kpi-value">
                {globalBans.length}
              </strong>
              <span className="player-fleet-kpi-sub">
                {fleetTab === "bans"
                  ? "Viewing global bans"
                  : "Inspect active global bans"}
              </span>
            </button>
          )}
          {canViewGroups && (
            <button
              type="button"
              className={`player-fleet-kpi-card player-fleet-kpi-interactive${fleetTab === "groups" ? " is-active" : ""}`}
              onClick={() =>
                setFleetTab((prev) =>
                  prev === "groups" ? "players" : "groups",
                )
              }
            >
              <span className="player-fleet-kpi-label">
                <Tag size={14} aria-hidden="true" /> Player Groups
              </span>
              <strong className="player-fleet-kpi-value">
                {playerGroups.length}
              </strong>
              <span className="player-fleet-kpi-sub">
                {fleetTab === "groups"
                  ? "Managing player groups"
                  : "Manage groups & bulk apply"}
              </span>
            </button>
          )}
        </div>

        {activeFleetServers.length > 0 && (
          <div className="player-fleet-live-strip">
            <div className="player-fleet-live-header">
              <span className="global-players-badge-online-dot" />
              <strong>Live Presence Across Fleet</strong>
            </div>
            <div className="player-fleet-live-grid">
              {activeFleetServers.map((srv) => (
                <div key={srv.name} className="player-fleet-server-card">
                  <div className="player-fleet-server-card-head">
                    <span className="player-fleet-server-name">
                      <Server size={13} aria-hidden="true" /> {srv.name}
                    </span>
                    <span className="global-players-count-pill">
                      {srv.players.length} online
                    </span>
                  </div>
                  <div className="player-fleet-server-players">
                    {srv.players.map((p) => (
                      <button
                        key={`${srv.name}-${p.xuid || p.name}`}
                        type="button"
                        className="player-fleet-live-chip"
                        onClick={() => {
                          if (p.playerRecord && canViewHistory) {
                            handleOpenHistory(p.playerRecord);
                          } else {
                            setSearchQuery(p.name);
                          }
                        }}
                        title={
                          p.last_seen_at
                            ? `Active since ${timestampDetails(p.last_seen_at)}`
                            : `Online on ${srv.name}`
                        }
                      >
                        <span className="player-fleet-live-chip-name">
                          {p.name}
                        </span>
                        {p.alias && (
                          <span className="player-fleet-live-chip-alias">
                            ({p.alias})
                          </span>
                        )}
                        {p.last_seen_at && (
                          <span className="player-fleet-live-chip-time">
                            {formatRelativeTime(p.last_seen_at)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <div className="tabs player-fleet-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={fleetTab === "players"}
          className={`tab-button${fleetTab === "players" ? " active" : ""}`}
          onClick={() => setFleetTab("players")}
        >
          Players ({players.length})
        </button>
        {canViewGroups && (
          <button
            type="button"
            role="tab"
            aria-selected={fleetTab === "groups"}
            className={`tab-button${fleetTab === "groups" ? " active" : ""}`}
            onClick={() => setFleetTab("groups")}
          >
            Groups ({playerGroups.length})
          </button>
        )}
        {canViewGlobalBans && (
          <button
            type="button"
            role="tab"
            aria-selected={fleetTab === "bans"}
            className={`tab-button${fleetTab === "bans" ? " active" : ""}`}
            onClick={() => setFleetTab("bans")}
          >
            Global Bans ({globalBans.length})
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={fleetTab === "analytics"}
          className={`tab-button${fleetTab === "analytics" ? " active" : ""}`}
          onClick={() => setFleetTab("analytics")}
        >
          Analytics
        </button>
      </div>

      {fleetTab === "analytics" && (
        <PlayerAnalyticsTab
          servers={servers ?? []}
          onOpenPlayer={(pid) => navigate(`/players/${pid}`)}
        />
      )}

      {fleetTab === "groups" && canViewGroups && (
        <div className="global-players-panel player-fleet-tab-panel">
          {canManageGroups && (
            <form
              onSubmit={handleCreateGroup}
              className="player-fleet-mod-form"
            >
              <label className="form-label" htmlFor="player-fleet-new-group">
                <Tag size={14} aria-hidden="true" /> Create Player Group
              </label>
              <div className="player-fleet-mod-form-row">
                <input
                  id="player-fleet-new-group"
                  type="text"
                  className="form-input"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="Group name (e.g. Staff, VIP)…"
                  required
                />
                <input
                  type="color"
                  className="player-group-color-input"
                  aria-label="Group color"
                  value={newGroupColor}
                  onChange={(e) => setNewGroupColor(e.target.value)}
                />
                <input
                  type="text"
                  className="form-input"
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  placeholder="Optional description…"
                />
                <button
                  type="submit"
                  className="action-button primary-button compact"
                  disabled={actionLoading || !newGroupName.trim()}
                >
                  <Plus size={14} aria-hidden="true" /> Create Group
                </button>
              </div>
            </form>
          )}

          {playerGroups.length === 0 ? (
            <p className="global-players-history-empty">
              No player groups yet. Create one above to organize players and
              bulk-apply allowlist, permissions, or bans across servers.
            </p>
          ) : (
            <div className="player-groups-grid">
              {playerGroups.map((grp) => (
                <article
                  key={grp.id}
                  className="player-group-card"
                  style={grp.color ? { borderLeftColor: grp.color } : undefined}
                >
                  <div className="player-group-card-head">
                    <span
                      className="player-card-group-chip"
                      style={
                        grp.color
                          ? { borderColor: grp.color, color: grp.color }
                          : undefined
                      }
                    >
                      {grp.name}
                    </span>
                    <span className="global-players-count-pill">
                      {grp.member_count} member
                      {grp.member_count === 1 ? "" : "s"}
                    </span>
                  </div>
                  {grp.description && (
                    <p className="player-group-card-desc">{grp.description}</p>
                  )}
                  <div className="player-group-card-actions">
                    <button
                      type="button"
                      className={`action-button secondary compact${groupFilterId === grp.id ? " is-active" : ""}`}
                      onClick={() => {
                        setGroupFilterId((prev) =>
                          prev === grp.id ? null : grp.id,
                        );
                        setFleetTab("players");
                      }}
                    >
                      {groupFilterId === grp.id
                        ? "Clear Filter"
                        : "View Members"}
                    </button>
                    {canManageGroups && (
                      <>
                        <button
                          type="button"
                          className="action-button primary-button compact"
                          disabled={actionLoading || grp.member_count === 0}
                          onClick={() => handleOpenApplyGroup(grp)}
                        >
                          Apply to Servers
                        </button>
                        <button
                          type="button"
                          className="action-button danger-button compact"
                          disabled={actionLoading}
                          onClick={() => void handleDeleteGroup(grp)}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {fleetTab === "bans" && canViewGlobalBans && (
        <div className="global-players-panel player-fleet-tab-panel">
          <div className="player-fleet-live-header">
            <Ban size={14} aria-hidden="true" />
            <strong>Active Global Bans ({globalBans.length})</strong>
          </div>
          {globalBans.length === 0 ? (
            <p className="global-players-history-empty">
              No active global bans across your fleet.
            </p>
          ) : (
            <div className="player-fleet-bans-list">
              {globalBans.map((ban) => (
                <div key={ban.xuid} className="player-fleet-ban-row">
                  <div className="player-fleet-ban-info">
                    <strong>{ban.player_name}</strong>
                    <span className="mono-text">{ban.xuid}</span>
                    {ban.reason && (
                      <span className="player-fleet-ban-reason">
                        {ban.reason}
                      </span>
                    )}
                    <span className="player-fleet-ban-meta">
                      {ban.expires_at
                        ? `Expires ${formatRelativeTime(ban.expires_at)}`
                        : "Permanent"}
                      {ban.banned_by ? ` · by ${ban.banned_by}` : ""}
                      {ban.unban_schedule_id ? " · auto-unban scheduled" : ""}
                    </span>
                  </div>
                  {canManageGlobalBans && (
                    <button
                      type="button"
                      className="action-button secondary compact"
                      disabled={actionLoading}
                      onClick={() =>
                        handleRemoveGlobalBan(ban.xuid, ban.player_name)
                      }
                    >
                      Unban
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {canPruneModeration && (
            <div className="player-fleet-mod-form">
              <div className="player-fleet-live-header">
                <Trash2 size={14} aria-hidden="true" />
                <strong>Moderation Log Pruning</strong>
              </div>
              <div className="player-fleet-mod-form-row">
                <input
                  type="number"
                  min={0}
                  max={3650}
                  className="form-input player-fleet-duration-select"
                  aria-label="Prune moderation events older than days"
                  value={pruneDays}
                  onChange={(e) => {
                    setPruneDays(e.target.value);
                    setPrunePreviewCount(null);
                  }}
                  placeholder="Days (e.g. 90)"
                />
                <label className="player-fleet-select-all">
                  <input
                    type="checkbox"
                    checked={pruneVoidedOnly}
                    onChange={(e) => {
                      setPruneVoidedOnly(e.target.checked);
                      setPrunePreviewCount(null);
                    }}
                  />
                  <span>Voided events only</span>
                </label>
                <button
                  type="button"
                  className="action-button secondary compact"
                  disabled={actionLoading}
                  onClick={() => void handlePruneModeration(true)}
                >
                  Preview
                </button>
                <button
                  type="button"
                  className="action-button danger-button compact"
                  disabled={actionLoading}
                  onClick={() => void handlePruneModeration(false)}
                >
                  Prune Logs
                </button>
              </div>
              {prunePreviewCount !== null && (
                <p className="global-players-muted-text">
                  Preview: {prunePreviewCount} moderation event
                  {prunePreviewCount === 1 ? "" : "s"} would be deleted.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {fleetTab === "players" && (
        <div className="global-players-panel">
          {canAddPlayers && (
            <>
              {/* Collapsible Add Form */}
              {showAddForm && (
                <form
                  onSubmit={handleStageSingle}
                  className="global-players-add-form"
                >
                  <div className="global-players-form-field global-players-form-field-wide">
                    <label className="form-label" htmlFor="globalplayers-name">
                      Player Name (Gamertag)
                    </label>
                    <input
                      ref={nameInputRef}
                      type="text"
                      className="form-input"
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      placeholder="Enter Gamertag..."
                      required
                      id="globalplayers-name"
                    />
                  </div>

                  <div className="global-players-form-field">
                    <label className="form-label" htmlFor="globalplayers-xuid">
                      XUID (Optional)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={20}
                      className="form-input"
                      value={playerXuid}
                      onChange={(e) => setPlayerXuid(e.target.value)}
                      placeholder="Pending until first join..."
                      id="globalplayers-xuid"
                    />
                  </div>

                  <div className="global-players-form-field">
                    <label className="form-label" htmlFor="globalplayers-alias">
                      Alias (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      className="form-input"
                      value={playerAlias}
                      onChange={(e) => setPlayerAlias(e.target.value)}
                      placeholder="Nickname or real name..."
                      id="globalplayers-alias"
                    />
                  </div>

                  <div className="global-players-form-field global-players-form-field-wide">
                    <label className="form-label" htmlFor="globalplayers-notes">
                      Admin Notes (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={2000}
                      className="form-input"
                      value={playerNotes}
                      onChange={(e) => setPlayerNotes(e.target.value)}
                      placeholder="Internal administrative notes..."
                      id="globalplayers-notes"
                    />
                  </div>

                  <button
                    type="submit"
                    className="action-button primary-button global-players-submit-btn"
                    disabled={loading || actionLoading || !playerName.trim()}
                  >
                    <Plus size={16} aria-hidden="true" /> Add
                  </button>
                </form>
              )}

              {/* Staged Batch Additions */}
              {stagedEntries.length > 0 && (
                <div
                  className="global-players-staged-panel"
                  role="region"
                  aria-label="Staged players"
                >
                  <div className="global-players-staged-header">
                    <div className="global-players-staged-title">
                      <span>Pending additions</span>
                      <span className="global-players-count-pill">
                        {stagedEntries.length} staged
                      </span>
                    </div>
                    <div className="global-players-staged-actions">
                      <button
                        type="button"
                        className="action-button secondary compact"
                        onClick={() => setStagedEntries([])}
                        disabled={addLoading}
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        className="action-button primary-button compact"
                        onClick={handleSaveStaged}
                        disabled={addLoading}
                      >
                        <Save size={14} aria-hidden="true" /> Save (
                        {stagedEntries.length})
                      </button>
                    </div>
                  </div>
                  <ul className="global-players-staged-list">
                    {stagedEntries.map((entry) => {
                      const existing =
                        (entry.xuid && existingIndex.byXuid.get(entry.xuid)) ||
                        existingIndex.byName.get(normalizeName(entry.name));
                      const isUnchanged =
                        existing &&
                        existing.name === entry.name &&
                        (!entry.alias || existing.alias === entry.alias) &&
                        (!entry.notes || existing.notes === entry.notes);
                      const isUpdate = existing && !isUnchanged;
                      return (
                        <li
                          key={entry.key}
                          className="global-players-staged-item"
                        >
                          <span>
                            <strong>{entry.name}</strong>
                            {entry.alias ? (
                              <span className="global-players-staged-alias">
                                {" "}
                                ({entry.alias})
                              </span>
                            ) : null}
                            <span className="global-players-staged-item-meta">
                              {" "}
                              · {entry.xuid || "Pending XUID"}
                            </span>
                          </span>
                          {isUpdate && (
                            <span className="global-players-badge global-players-badge-success">
                              Update
                            </span>
                          )}
                          {isUnchanged && (
                            <span className="global-players-badge global-players-badge-muted">
                              Unchanged
                            </span>
                          )}
                          <button
                            type="button"
                            className="global-players-staged-remove"
                            onClick={() => handleRemoveStaged(entry.key)}
                            disabled={addLoading}
                            aria-label={`Remove ${entry.name} from staged`}
                            title={`Remove ${entry.name}`}
                          >
                            <X size={13} aria-hidden="true" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </>
          )}

          {/* Search, Quick Filters & Count Toolbar */}
          <div className="global-players-toolbar">
            <div className="global-players-toolbar-left">
              <SearchInput
                className="global-players-search"
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search by gamertag, alias, XUID, user, or notes…"
                ariaLabel="Filter global players"
                clearLabel="Clear player search"
              />
              <div
                className="global-players-filter-pills"
                role="group"
                aria-label="Filter players by status"
              >
                {[
                  { key: "all", label: "All", count: playerStats.total },
                  {
                    key: "online",
                    label: "Online",
                    count: playerStats.online,
                    dot: playerStats.online > 0,
                  },
                  {
                    key: "pending",
                    label: "Pending",
                    count: playerStats.pending,
                  },
                  { key: "linked", label: "Linked", count: playerStats.linked },
                ].map((pill) => (
                  <button
                    key={pill.key}
                    type="button"
                    className={`global-players-filter-pill${statusFilter === pill.key ? " is-active" : ""}`}
                    aria-pressed={statusFilter === pill.key}
                    onClick={() =>
                      setStatusFilter(
                        /** @type {"all" | "online" | "pending" | "linked"} */ (
                          pill.key
                        ),
                      )
                    }
                  >
                    {pill.dot && (
                      <span
                        className="global-players-filter-dot"
                        aria-hidden="true"
                      />
                    )}
                    <span>{pill.label}</span>
                    <span className="global-players-filter-count">
                      {pill.count}
                    </span>
                  </button>
                ))}
                {groupFilterId !== null && (
                  <button
                    type="button"
                    className="global-players-filter-pill is-active"
                    onClick={() => setGroupFilterId(null)}
                    title="Clear group filter"
                  >
                    <Tag size={12} aria-hidden="true" />
                    <span>
                      Group:{" "}
                      {playerGroups.find((g) => g.id === groupFilterId)?.name ||
                        `#${groupFilterId}`}
                    </span>
                    <X size={12} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
            <div className="player-fleet-toolbar-right">
              {viewLayout !== "list" &&
                canRemovePlayers &&
                visibleIds.length > 0 && (
                  <label className="player-fleet-select-all">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      disabled={actionLoading}
                      aria-label="Select all players"
                    />
                    <span>Select all</span>
                  </label>
                )}
              <div
                className="layout-toggle"
                role="group"
                aria-label="Player fleet layout"
              >
                {PLAYER_LAYOUTS.map((item) => {
                  const LayoutIcon = item.Icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`action-button secondary compact${viewLayout === item.id ? " is-active" : ""}`}
                      aria-pressed={viewLayout === item.id}
                      onClick={() => setViewLayout(item.id)}
                      title={`${item.label} view`}
                    >
                      <LayoutIcon size={14} aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
              <span className="global-players-count-pill">
                Showing {filteredPlayers.length} of {players.length}
              </span>
            </div>
          </div>

          {/* Bulk Actions Bar */}
          {(canRemovePlayers || canManageGroups) &&
            selectedPlayers.length > 0 && (
              <div
                className="global-players-bulk-bar"
                role="region"
                aria-label="Bulk actions"
              >
                <span className="global-players-bulk-count">
                  {selectedPlayers.length} selected
                </span>
                <div className="global-players-bulk-actions">
                  {canManageGroups &&
                    (playerGroups.length > 0 ? (
                      <select
                        className="form-input player-fleet-duration-select"
                        aria-label="Add selected players to group"
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) {
                            void handleAddSelectedToGroup(e.target.value);
                            e.target.value = "";
                          }
                        }}
                      >
                        <option value="">Add to group…</option>
                        {playerGroups.map((g) => (
                          <option key={g.id} value={String(g.id)}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <button
                        type="button"
                        className="action-button secondary-button compact"
                        onClick={() => setFleetTab("groups")}
                        disabled={actionLoading}
                      >
                        <Tag size={14} aria-hidden="true" /> Create Group…
                      </button>
                    ))}
                  {canRemovePlayers && (
                    <button
                      type="button"
                      className="action-button danger-button compact"
                      onClick={handleBulkRemove}
                      disabled={actionLoading}
                    >
                      <Trash2 size={14} aria-hidden="true" /> Remove Selected (
                      {selectedPlayers.length})
                    </button>
                  )}
                  <button
                    type="button"
                    className="action-button secondary compact"
                    onClick={() => setSelectedIds([])}
                    disabled={actionLoading}
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

          {/* Player Fleet Cards or List Table */}
          {initialLoading ? (
            <LoadingState label="Loading players…" />
          ) : viewLayout !== "list" ? (
            filteredPlayers.length > 0 ? (
              <div
                className={`server-grid overview-server-grid player-fleet-card-grid overview-layout-${viewLayout}`}
              >
                {filteredPlayers.map((player) => {
                  const rowKey =
                    player.id != null
                      ? `id:${player.id}`
                      : player.xuid
                        ? `xuid:${player.xuid}`
                        : `name:${normalizeName(player.name)}`;
                  const primaryServer = player.onlineServers?.[0] || null;
                  return (
                    <PlayerCard
                      key={rowKey}
                      player={player}
                      globalBan={
                        player.xuid
                          ? (globalBanByXuid.get(player.xuid) ?? null)
                          : null
                      }
                      compact={viewLayout === "compact"}
                      selected={
                        typeof player.id === "number" &&
                        selectedIdSet.has(player.id)
                      }
                      canSelect={canRemovePlayers}
                      canViewHistory={canViewHistory}
                      canViewModeration={
                        canViewModeration ||
                        canWarnPlayers ||
                        canManageGlobalBans
                      }
                      canEdit={canEditPlayers}
                      canRemove={canRemovePlayers}
                      canMessage={
                        Boolean(primaryServer) &&
                        access("message_server_players", primaryServer)
                          .state !== "denied"
                      }
                      canKick={
                        Boolean(primaryServer) &&
                        access("kick_server_players", primaryServer).state !==
                          "denied"
                      }
                      canTransfer={
                        Boolean(primaryServer) &&
                        access("transfer_server_players", primaryServer)
                          .state !== "denied"
                      }
                      busy={actionLoading}
                      onToggleSelect={toggleSelectRow}
                      onOpenProfile={handleOpenProfile}
                      onOpenServer={handleOpenServer}
                      onOpenHistory={handleOpenHistory}
                      onOpenModeration={handleOpenModeration}
                      onEdit={handleEditPlayer}
                      onRemove={handleRemovePlayer}
                      onMessage={(p, srv) =>
                        handleOpenQuickAction("message", p, srv)
                      }
                      onKick={(p, srv) => handleOpenQuickAction("kick", p, srv)}
                      onTransfer={(p, srv) =>
                        handleOpenQuickAction("transfer", p, srv)
                      }
                    />
                  );
                })}
              </div>
            ) : (
              <EmptyState
                icon={<Users size={22} />}
                title={
                  searchQuery.trim()
                    ? `No players match "${searchQuery.trim()}".`
                    : statusFilter !== "all"
                      ? `No ${statusFilter} players found.`
                      : "No players found in database. Scan logs or add manually."
                }
              />
            )
          ) : (
            <div className="table-responsive-wrapper">
              <table className="server-table responsive-card-table">
                <thead>
                  <tr>
                    {canRemovePlayers && (
                      <th className="global-players-select-col">
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={toggleSelectAll}
                          disabled={visibleIds.length === 0 || actionLoading}
                          aria-label="Select all players"
                        />
                      </th>
                    )}
                    <th>Player</th>
                    <th>XUID</th>
                    <th>Linked User</th>
                    <th>Activity</th>
                    {hasRowActions && (
                      <th className="actions-column">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {filteredPlayers.length > 0 ? (
                    filteredPlayers.map((player) => {
                      const isSelected = selectedIdSet.has(player.id);
                      return (
                        <tr key={player.id ?? player.xuid ?? player.name}>
                          {canRemovePlayers && (
                            <td
                              className="global-players-select-col"
                              data-label="Select"
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectRow(player.id)}
                                disabled={
                                  typeof player.id !== "number" || actionLoading
                                }
                                aria-label={`Select ${player.name || player.xuid}`}
                              />
                            </td>
                          )}
                          <td data-label="Player">
                            <div className="global-players-player-cell">
                              <div className="global-players-name-row">
                                <span className="global-players-name">
                                  {player.name || "Unknown"}
                                </span>
                                {player.isOnline && (
                                  <span
                                    className="global-players-badge global-players-badge-success"
                                    title={`Online on ${player.onlineServers.join(", ")}`}
                                  >
                                    <span
                                      className="global-players-badge-online-dot"
                                      aria-hidden="true"
                                    />
                                    {player.onlineServers.length > 0
                                      ? `Online · ${player.onlineServers.join(", ")}`
                                      : "Online"}
                                  </span>
                                )}
                                {!player.xuid && (
                                  <span
                                    className="global-players-badge global-players-badge-muted"
                                    title="XUID will be populated automatically when this player joins a server"
                                  >
                                    Pending
                                  </span>
                                )}
                              </div>
                              {player.alias && (
                                <span className="global-players-alias-sublabel">
                                  {player.alias}
                                </span>
                              )}
                              {player.notes && (
                                <span
                                  className="global-players-notes-preview"
                                  title={player.notes}
                                >
                                  <FileText size={12} aria-hidden="true" />
                                  <span>{player.notes}</span>
                                </span>
                              )}
                            </div>
                          </td>
                          <td data-label="XUID">
                            <span className="global-players-xuid-text">
                              {player.xuid || "Pending"}
                            </span>
                          </td>
                          <td data-label="Linked User">
                            {player.linkedUsername ? (
                              <span className="global-players-badge global-players-badge-accent">
                                <Link2 size={11} aria-hidden="true" />@
                                {player.linkedUsername}
                              </span>
                            ) : (
                              <span className="global-players-muted-text">
                                —
                              </span>
                            )}
                          </td>
                          <td data-label="Activity">
                            {canViewHistory && typeof player.id === "number" ? (
                              <button
                                type="button"
                                className="global-players-activity-cell global-players-activity-trigger"
                                onClick={() => handleOpenHistory(player)}
                                title={`View session history for ${player.name || player.xuid}`}
                              >
                                {player.isOnline ? (
                                  <span className="global-players-activity-primary">
                                    Active on{" "}
                                    {player.onlineServers.join(", ") ||
                                      "server"}
                                  </span>
                                ) : player.last_seen_at ? (
                                  <>
                                    <span
                                      className="global-players-activity-primary"
                                      title={timestampDetails(
                                        player.last_seen_at,
                                      )}
                                    >
                                      {formatRelativeTime(player.last_seen_at)}
                                    </span>
                                    {player.last_server && (
                                      <span className="global-players-activity-secondary">
                                        on {player.last_server}
                                      </span>
                                    )}
                                  </>
                                ) : player.last_server ? (
                                  <span className="global-players-activity-secondary">
                                    Seen on {player.last_server}
                                  </span>
                                ) : (
                                  <span className="global-players-muted-text">
                                    Never seen
                                  </span>
                                )}
                              </button>
                            ) : (
                              <div className="global-players-activity-cell">
                                {player.isOnline ? (
                                  <span className="global-players-activity-primary">
                                    Active on{" "}
                                    {player.onlineServers.join(", ") ||
                                      "server"}
                                  </span>
                                ) : player.last_seen_at ? (
                                  <>
                                    <span
                                      className="global-players-activity-primary"
                                      title={timestampDetails(
                                        player.last_seen_at,
                                      )}
                                    >
                                      {formatRelativeTime(player.last_seen_at)}
                                    </span>
                                    {player.last_server && (
                                      <span className="global-players-activity-secondary">
                                        on {player.last_server}
                                      </span>
                                    )}
                                  </>
                                ) : player.last_server ? (
                                  <span className="global-players-activity-secondary">
                                    Seen on {player.last_server}
                                  </span>
                                ) : (
                                  <span className="global-players-muted-text">
                                    Never seen
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          {hasRowActions && (
                            <td className="actions-column" data-label="Actions">
                              <div className="table-actions table-actions-right">
                                {canViewHistory &&
                                  typeof player.id === "number" && (
                                    <button
                                      type="button"
                                      className="action-button secondary compact"
                                      onClick={() => handleOpenHistory(player)}
                                      disabled={actionLoading}
                                      title={`View history for ${player.name || player.xuid}`}
                                      aria-label={`History for ${player.name || player.xuid}`}
                                    >
                                      <History size={14} aria-hidden="true" />{" "}
                                      History
                                    </button>
                                  )}
                                {(canViewModeration ||
                                  canWarnPlayers ||
                                  canManageGlobalBans) &&
                                  typeof player.id === "number" && (
                                    <button
                                      type="button"
                                      className="action-button secondary compact"
                                      onClick={() =>
                                        handleOpenModeration(player)
                                      }
                                      disabled={actionLoading}
                                      title={`Moderation & warnings for ${player.name || player.xuid}`}
                                      aria-label={`Moderation for ${player.name || player.xuid}`}
                                    >
                                      <ShieldAlert
                                        size={14}
                                        aria-hidden="true"
                                      />{" "}
                                      Moderation
                                    </button>
                                  )}
                                {canEditPlayers && (
                                  <button
                                    type="button"
                                    className="action-button secondary compact"
                                    onClick={() => handleEditPlayer(player)}
                                    disabled={actionLoading}
                                    title={`Edit ${player.name || player.xuid}`}
                                    aria-label={`Edit ${player.name || player.xuid}`}
                                  >
                                    <Pencil size={14} aria-hidden="true" /> Edit
                                  </button>
                                )}
                                {canRemovePlayers && (
                                  <button
                                    type="button"
                                    className="action-button danger-button compact"
                                    onClick={() => handleRemovePlayer(player)}
                                    disabled={
                                      typeof player.id !== "number" ||
                                      actionLoading
                                    }
                                    title={`Remove ${player.name || player.xuid}`}
                                    aria-label={`Remove ${player.name || player.xuid}`}
                                  >
                                    <Trash2 size={14} aria-hidden="true" />{" "}
                                    Remove
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  ) : (
                    <tr className="no-servers-row">
                      <td
                        colSpan={totalColumns}
                        className="global-players-empty-cell"
                      >
                        {searchQuery.trim()
                          ? `No players match "${searchQuery.trim()}".`
                          : statusFilter !== "all"
                            ? `No ${statusFilter} players found.`
                            : "No players found in database. Scan logs or add manually."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal
        isOpen={Boolean(editingPlayer)}
        onClose={handleCloseEditModal}
        title="Edit Player"
        closeDisabled={updateLoading}
      >
        <form onSubmit={handleSaveEdit} className="global-players-edit-form">
          <div className="global-players-edit-grid">
            <div className="global-players-form-field">
              <label className="form-label" htmlFor="globalplayers-edit-name">
                Player Name (Gamertag)
              </label>
              <input
                type="text"
                className="form-input"
                value={editName}
                onChange={(e) => {
                  setEditName(e.target.value);
                  if (editError) setEditError("");
                }}
                placeholder="Enter Gamertag..."
                required
                id="globalplayers-edit-name"
              />
            </div>

            <div className="global-players-form-field">
              <label className="form-label" htmlFor="globalplayers-edit-xuid">
                XUID (Optional)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={20}
                className="form-input"
                value={editXuid}
                onChange={(e) => {
                  setEditXuid(e.target.value);
                  if (editError) setEditError("");
                }}
                placeholder="Leave blank if pending..."
                id="globalplayers-edit-xuid"
              />
            </div>

            <div className="global-players-form-field">
              <label className="form-label" htmlFor="globalplayers-edit-alias">
                Alias (Optional)
              </label>
              <input
                type="text"
                maxLength={80}
                className="form-input"
                value={editAlias}
                onChange={(e) => {
                  setEditAlias(e.target.value);
                  if (editError) setEditError("");
                }}
                placeholder="Preferred name or nickname..."
                id="globalplayers-edit-alias"
              />
            </div>

            {canLinkUsers && (
              <div className="global-players-form-field">
                <label className="form-label" htmlFor="globalplayers-edit-user">
                  Linked BSM User Account
                </label>
                <select
                  className="form-input"
                  id="globalplayers-edit-user"
                  value={editUserId}
                  onChange={(e) => setEditUserId(e.target.value)}
                  disabled={updateLoading}
                >
                  <option value="">Not linked</option>
                  {users.map((user) => (
                    <option key={user.id} value={String(user.id)}>
                      {user.username} ({user.role})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="global-players-form-field">
            <label className="form-label" htmlFor="globalplayers-edit-notes">
              Administrative Notes (Optional)
            </label>
            <textarea
              rows={3}
              maxLength={2000}
              className="form-input global-players-notes-input"
              value={editNotes}
              onChange={(e) => {
                setEditNotes(e.target.value);
                if (editError) setEditError("");
              }}
              placeholder="Private administrative notes (not visible in-game)..."
              id="globalplayers-edit-notes"
            />
          </div>

          {editError && (
            <p className="global-players-form-error" role="alert">
              {editError}
            </p>
          )}

          <div className="global-players-edit-actions">
            <button
              type="button"
              className="action-button secondary"
              onClick={handleCloseEditModal}
              disabled={updateLoading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="action-button primary-button"
              disabled={updateLoading || !editName.trim()}
            >
              <Save size={14} aria-hidden="true" />{" "}
              {updateLoading ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(historyPlayer)}
        onClose={handleCloseHistory}
        title={
          historyPlayer
            ? `Session History · ${historyPlayer.name || historyPlayer.xuid}`
            : "Session History"
        }
        className="global-players-history-modal"
      >
        {historyPlayer && (
          <div className="global-players-history-body">
            <div className="global-players-history-identity">
              <div className="global-players-history-identity-main">
                <span className="global-players-name">
                  {historyPlayer.name || "Unknown"}
                </span>
                {historyPlayer.alias && (
                  <span className="global-players-alias-sublabel">
                    ({historyPlayer.alias})
                  </span>
                )}
                {historyPlayer.isOnline && (
                  <span className="global-players-badge global-players-badge-success">
                    <span
                      className="global-players-badge-online-dot"
                      aria-hidden="true"
                    />
                    {historyPlayer.onlineServers?.length > 0
                      ? `Online · ${historyPlayer.onlineServers.join(", ")}`
                      : "Online"}
                  </span>
                )}
                {historyPlayer.linkedUsername && (
                  <span className="global-players-badge global-players-badge-accent">
                    <Link2 size={11} aria-hidden="true" />@
                    {historyPlayer.linkedUsername}
                  </span>
                )}
              </div>
              <div className="global-players-history-identity-actions">
                {historyPlayer.xuid && (
                  <span className="global-players-xuid-text">
                    {historyPlayer.xuid}
                  </span>
                )}
                <button
                  type="button"
                  className="action-button secondary compact"
                  onClick={() => loadPlayerHistory(historyPlayer.id)}
                  disabled={historyLoading}
                  title="Refresh session history"
                >
                  <RefreshCw
                    size={13}
                    className={historyLoading ? "spin" : ""}
                    aria-hidden="true"
                  />{" "}
                  Refresh
                </button>
              </div>
            </div>

            {historyLoading && !historyData ? (
              <LoadingState label="Loading session history…" />
            ) : historyError ? (
              <p className="global-players-form-error" role="alert">
                {historyError}
              </p>
            ) : (
              <>
                <div className="global-players-history-stats">
                  <div className="global-players-history-stat">
                    <span className="global-players-history-stat-label">
                      Total Playtime
                    </span>
                    <strong className="global-players-history-stat-value">
                      {formatDuration(
                        historyData?.total_playtime_seconds ?? 0,
                        { fallback: "0s" },
                      )}
                    </strong>
                  </div>
                  <div className="global-players-history-stat">
                    <span className="global-players-history-stat-label">
                      Sessions
                    </span>
                    <strong className="global-players-history-stat-value">
                      {historyData?.total_sessions ?? 0}
                    </strong>
                  </div>
                  <div className="global-players-history-stat">
                    <span className="global-players-history-stat-label">
                      First Seen
                    </span>
                    <strong className="global-players-history-stat-value">
                      <Timestamp
                        value={historyPlayer.first_seen_at}
                        kind="date"
                        fallback="Never"
                      />
                    </strong>
                  </div>
                  <div className="global-players-history-stat">
                    <span className="global-players-history-stat-label">
                      Last Seen
                    </span>
                    <strong className="global-players-history-stat-value">
                      {historyPlayer.isOnline ? (
                        "Online now"
                      ) : (
                        <Timestamp
                          value={historyPlayer.last_seen_at}
                          kind="date"
                          fallback="Never"
                        />
                      )}
                    </strong>
                  </div>
                </div>

                {Array.isArray(historyData?.name_history) &&
                  historyData.name_history.length > 0 && (
                    <div className="global-players-history-section">
                      <h3 className="global-players-history-section-title">
                        <Tag size={14} aria-hidden="true" /> Previous Gamertags
                      </h3>
                      <div className="global-players-history-server-grid">
                        {historyData.name_history.map((entry) => (
                          <div
                            key={`${entry.name}:${entry.replaced_by}:${entry.changed_at}`}
                            className="global-players-history-server-chip"
                          >
                            <span className="global-players-history-server-name">
                              {entry.name}
                            </span>
                            <span className="global-players-history-server-meta">
                              Changed{" "}
                              <Timestamp value={entry.changed_at} kind="date" />
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {Array.isArray(historyData?.per_server) &&
                  historyData.per_server.length > 0 && (
                    <div className="global-players-history-section">
                      <h3 className="global-players-history-section-title">
                        <Server size={14} aria-hidden="true" /> Playtime by
                        Server
                      </h3>
                      <div className="global-players-history-server-grid">
                        {historyData.per_server.map((entry) => (
                          <div
                            key={entry.server_name}
                            className="global-players-history-server-chip"
                          >
                            <span className="global-players-history-server-name">
                              {entry.server_name}
                            </span>
                            <span className="global-players-history-server-meta">
                              {formatDuration(entry.total_playtime_seconds)} ·{" "}
                              {entry.session_count}{" "}
                              {entry.session_count === 1
                                ? "session"
                                : "sessions"}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                <div className="global-players-history-section">
                  <h3 className="global-players-history-section-title">
                    <Clock size={14} aria-hidden="true" /> Recent Sessions
                  </h3>
                  {Array.isArray(historyData?.sessions) &&
                  historyData.sessions.length > 0 ? (
                    <div className="table-responsive-wrapper global-players-history-table-wrap">
                      <table className="server-table global-players-history-table">
                        <thead>
                          <tr>
                            <th>Server</th>
                            <th>Joined</th>
                            <th>Left</th>
                            <th>Duration</th>
                          </tr>
                        </thead>
                        <tbody>
                          {historyData.sessions.map((sessionItem) => {
                            const reasonLabel = formatDisconnectReason(
                              sessionItem.disconnect_reason,
                            );
                            return (
                              <tr key={sessionItem.id}>
                                <td className="global-players-history-server-col">
                                  {sessionItem.server_name}
                                </td>
                                <td>
                                  <Timestamp value={sessionItem.connected_at} />
                                </td>
                                <td>
                                  {sessionItem.is_active ? (
                                    <span className="global-players-badge global-players-badge-success">
                                      <span
                                        className="global-players-badge-online-dot"
                                        aria-hidden="true"
                                      />
                                      Active now
                                    </span>
                                  ) : (
                                    <div className="global-players-history-left-cell">
                                      <Timestamp
                                        value={sessionItem.disconnected_at}
                                      />
                                      {reasonLabel && (
                                        <span className="global-players-history-reason">
                                          {reasonLabel}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </td>
                                <td className="global-players-history-duration">
                                  {formatDuration(sessionItem.duration_seconds)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="global-players-history-empty">
                      No sessions recorded for this player yet. Sessions are
                      tracked automatically when the player joins and leaves a
                      running server.
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(moderationPlayer)}
        onClose={handleCloseModeration}
        title={
          moderationPlayer
            ? `Moderation — ${moderationPlayer.name || moderationPlayer.xuid}`
            : "Moderation"
        }
        size="large"
      >
        {moderationPlayer && (
          <div className="global-players-history-modal">
            {moderationPlayer.xuid &&
              globalBanByXuid.has(moderationPlayer.xuid) && (
                <div className="player-fleet-mod-banner">
                  <div>
                    <strong>Globally Banned</strong>
                    <span>
                      {" "}
                      —{" "}
                      {globalBanByXuid.get(moderationPlayer.xuid)?.reason ||
                        "No reason recorded"}
                    </span>
                  </div>
                  {canManageGlobalBans && (
                    <button
                      type="button"
                      className="action-button secondary compact"
                      disabled={actionLoading}
                      onClick={() =>
                        handleRemoveGlobalBan(
                          moderationPlayer.xuid,
                          moderationPlayer.name,
                        )
                      }
                    >
                      Remove Global Ban
                    </button>
                  )}
                </div>
              )}

            {canWarnPlayers && (
              <form
                onSubmit={handleIssueWarning}
                className="player-fleet-mod-form"
              >
                <label
                  className="form-label"
                  htmlFor="player-fleet-warn-reason"
                >
                  <AlertTriangle size={13} aria-hidden="true" /> Issue Warning /
                  Strike
                </label>
                <div className="player-fleet-mod-form-row">
                  <input
                    id="player-fleet-warn-reason"
                    type="text"
                    className="form-input"
                    value={warnReason}
                    onChange={(e) => setWarnReason(e.target.value)}
                    placeholder="Reason for administrative warning..."
                  />
                  <button
                    type="submit"
                    className="action-button primary-button compact"
                    disabled={actionLoading || !warnReason.trim()}
                  >
                    Record Warning
                  </button>
                </div>
              </form>
            )}

            {canManageGlobalBans &&
              moderationPlayer.xuid &&
              !globalBanByXuid.has(moderationPlayer.xuid) && (
                <div className="player-fleet-mod-form">
                  <label
                    className="form-label"
                    htmlFor="player-fleet-gban-reason"
                  >
                    <Ban size={13} aria-hidden="true" /> Apply Global Ban (All
                    Servers)
                  </label>
                  <div className="player-fleet-mod-form-row">
                    <select
                      className="form-input player-fleet-duration-select"
                      aria-label="Global ban duration"
                      value={globalBanDuration}
                      onChange={(e) => {
                        const next = e.target.value;
                        setGlobalBanDuration(next);
                        if (next === "custom" && !globalBanCustomExpiry) {
                          setGlobalBanCustomExpiry(defaultCustomBanDateTime());
                        }
                      }}
                    >
                      {BAN_DURATION_PRESETS.map((preset) => (
                        <option key={preset.label} value={preset.value}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                    {globalBanDuration === "custom" && (
                      <input
                        type="datetime-local"
                        className="form-input"
                        aria-label="Global ban unban date and time"
                        value={globalBanCustomExpiry}
                        onChange={(e) =>
                          setGlobalBanCustomExpiry(e.target.value)
                        }
                        required
                      />
                    )}
                    <input
                      id="player-fleet-gban-reason"
                      type="text"
                      className="form-input"
                      value={globalBanReason}
                      onChange={(e) => setGlobalBanReason(e.target.value)}
                      placeholder="Optional ban reason..."
                    />
                    <button
                      type="button"
                      className="action-button danger-button compact"
                      disabled={actionLoading}
                      onClick={handleGlobalBanPlayer}
                    >
                      Global Ban
                    </button>
                  </div>
                </div>
              )}

            {canViewModeration && (
              <div className="global-players-history-section">
                <h3 className="global-players-history-section-title">
                  Moderation History ({moderationEvents.length})
                </h3>
                {moderationLoading ? (
                  <LoadingState message="Loading moderation history..." />
                ) : moderationError ? (
                  <p className="global-players-history-empty">
                    {moderationError}
                  </p>
                ) : (
                  <ModerationEventList
                    events={moderationEvents}
                    canManage={canWarnPlayers}
                    disabled={actionLoading}
                    onUpdateStatus={handleUpdateModerationStatus}
                  />
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(quickAction)}
        onClose={() => setQuickAction(null)}
        closeDisabled={actionLoading}
        title={
          quickAction
            ? quickAction.type === "kick"
              ? `Kick ${quickAction.player.name}`
              : quickAction.type === "message"
                ? `Message ${quickAction.player.name}`
                : `Transfer ${quickAction.player.name}`
            : ""
        }
      >
        {quickAction && (
          <div className="online-modal-body">
            {quickAction.type === "kick" && (
              <div className="online-modal-field">
                <label className="form-label" htmlFor="pf-quick-kick-reason">
                  Reason (Optional)
                </label>
                <input
                  id="pf-quick-kick-reason"
                  type="text"
                  className="form-input"
                  value={quickKickReason}
                  onChange={(e) => setQuickKickReason(e.target.value)}
                  placeholder="e.g. AFK"
                  autoFocus
                />
              </div>
            )}

            {quickAction.type === "message" && (
              <>
                <div className="online-modal-field">
                  <label className="form-label" htmlFor="pf-quick-msg-mode">
                    Delivery Mode
                  </label>
                  <select
                    id="pf-quick-msg-mode"
                    className="form-input"
                    value={quickMessageMode}
                    onChange={(e) =>
                      setQuickMessageMode(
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
                  <label className="form-label" htmlFor="pf-quick-msg-text">
                    Message *
                  </label>
                  <input
                    id="pf-quick-msg-text"
                    type="text"
                    className="form-input"
                    value={quickMessageText}
                    onChange={(e) => setQuickMessageText(e.target.value)}
                    placeholder="Enter message..."
                    autoFocus
                  />
                </div>
              </>
            )}

            {quickAction.type === "transfer" && (
              <>
                <div className="online-modal-field">
                  <label className="form-label" htmlFor="pf-quick-transfer-srv">
                    Target Fleet Server (Optional)
                  </label>
                  <select
                    id="pf-quick-transfer-srv"
                    className="form-input"
                    value={quickTransferServer}
                    onChange={(e) => setQuickTransferServer(e.target.value)}
                  >
                    <option value="">Custom host &amp; port</option>
                    {(servers ?? [])
                      .filter((s) => s.name !== quickAction.serverName)
                      .map((s) => (
                        <option key={s.name} value={s.name}>
                          {s.name} ({s.running ? "Running" : "Stopped"})
                        </option>
                      ))}
                  </select>
                </div>
                <div className="online-modal-field">
                  <label
                    className="form-label"
                    htmlFor="pf-quick-transfer-host"
                  >
                    Hostname or IP
                  </label>
                  <input
                    id="pf-quick-transfer-host"
                    type="text"
                    className="form-input"
                    value={quickTransferHost}
                    onChange={(e) => setQuickTransferHost(e.target.value)}
                    placeholder="play.example.com"
                  />
                </div>
                <div className="online-modal-field">
                  <label
                    className="form-label"
                    htmlFor="pf-quick-transfer-port"
                  >
                    Port
                  </label>
                  <input
                    id="pf-quick-transfer-port"
                    type="text"
                    className="form-input"
                    value={quickTransferPort}
                    onChange={(e) => setQuickTransferPort(e.target.value)}
                  />
                </div>
              </>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="action-button secondary"
                onClick={() => setQuickAction(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`action-button ${quickAction.type === "kick" ? "danger-button" : "primary-button"}`}
                disabled={
                  actionLoading ||
                  (quickAction.type === "message" &&
                    !quickMessageText.trim()) ||
                  (quickAction.type === "transfer" &&
                    !quickTransferServer &&
                    !quickTransferHost.trim())
                }
                onClick={handleSubmitQuickAction}
              >
                Confirm
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(applyGroup)}
        onClose={() => setApplyGroup(null)}
        closeDisabled={actionLoading}
        title={
          applyGroup
            ? `Apply Group "${applyGroup.name}" to Servers`
            : "Apply Group"
        }
      >
        {applyGroup && (
          <div className="online-modal-body">
            <div className="online-modal-field">
              <label className="form-label" htmlFor="pf-apply-action">
                Action
              </label>
              <select
                id="pf-apply-action"
                className="form-input"
                value={applyAction}
                onChange={(e) =>
                  setApplyAction(
                    /** @type {"allowlist_add" | "allowlist_remove" | "permissions_set" | "permissions_remove" | "ban_add" | "ban_remove"} */ (
                      e.target.value
                    ),
                  )
                }
              >
                <option value="allowlist_add">Add to Allowlist</option>
                <option value="allowlist_remove">Remove from Allowlist</option>
                <option value="permissions_set">Set Permission Level</option>
                <option value="permissions_remove">Remove Permissions</option>
                <option value="ban_add">Ban on Selected Servers</option>
                <option value="ban_remove">Unban on Selected Servers</option>
              </select>
            </div>
            {applyAction === "allowlist_add" && (
              <div className="online-modal-field">
                <label className="player-fleet-select-all">
                  <input
                    type="checkbox"
                    checked={applyIgnoresLimit}
                    onChange={(e) => setApplyIgnoresLimit(e.target.checked)}
                  />
                  <span>Ignore player limit on target servers</span>
                </label>
              </div>
            )}
            {applyAction === "permissions_set" && (
              <div className="online-modal-field">
                <label className="form-label" htmlFor="pf-apply-perm">
                  Permission Level
                </label>
                <select
                  id="pf-apply-perm"
                  className="form-input"
                  value={applyPermission}
                  onChange={(e) =>
                    setApplyPermission(
                      /** @type {"visitor" | "member" | "operator"} */ (
                        e.target.value
                      ),
                    )
                  }
                >
                  <option value="visitor">Visitor</option>
                  <option value="member">Member</option>
                  <option value="operator">Operator</option>
                </select>
              </div>
            )}
            {(applyAction === "ban_add" || applyAction === "ban_remove") && (
              <div className="online-modal-field">
                <label className="form-label" htmlFor="pf-apply-reason">
                  Reason (Optional)
                </label>
                <input
                  id="pf-apply-reason"
                  type="text"
                  className="form-input"
                  value={applyReason}
                  onChange={(e) => setApplyReason(e.target.value)}
                  placeholder="Optional reason…"
                />
              </div>
            )}
            <div className="online-modal-field">
              <span className="form-label">Target Servers</span>
              <div className="player-fleet-server-players">
                {(servers ?? []).map((srv) => {
                  const checked = applyServers.includes(srv.name);
                  return (
                    <label key={srv.name} className="player-fleet-live-chip">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setApplyServers((prev) =>
                            checked
                              ? prev.filter((s) => s !== srv.name)
                              : [...prev, srv.name],
                          )
                        }
                      />
                      <span>{srv.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="action-button secondary"
                onClick={() => setApplyGroup(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="action-button primary-button"
                disabled={actionLoading || applyServers.length === 0}
                onClick={() => void handleSubmitApplyGroup()}
              >
                Apply ({applyGroup.member_count} member
                {applyGroup.member_count === 1 ? "" : "s"})
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default GlobalPlayers;
