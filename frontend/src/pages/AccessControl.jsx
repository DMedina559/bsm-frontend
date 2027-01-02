import { callOperation } from "../api/operations";
import { queryKeys } from "../app/queryKeys";
import QueryStatus from "../components/QueryStatus";
import { useAccess } from "../app/useAccess";
import { useResourceQuery, useResourceMutation } from "../app/resourceQueries";
import Modal from "../components/Modal";
import ActionMenu from "../components/ActionMenu";
import { LoadingState, SearchInput, ToggleSwitch } from "../components/ui";
import EmptyServerState from "../components/EmptyServerState";
import { useDialog } from "../contexts/DialogContext";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  FileText,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Scan,
  Search,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useServer } from "../contexts/ServerContext";
import { useToast } from "../contexts/ToastContext";
import { logger } from "../utils/logger";
import {
  buildKickCommand,
  hasControlCharacters,
} from "../utils/consoleCommand";
import { isValidXuid, XUID_ERROR_MESSAGE } from "../utils/xuid";
import {
  BAN_DURATION_PRESETS,
  defaultCustomBanDateTime,
  resolveBanExpiry,
} from "../utils/banDuration";
import { formatRelativeTime } from "../utils/time";
import {
  exportPlayersJson,
  parsePlayersImportJson,
} from "../utils/playerJsonTransfer";
import "./AccessControl.css";

const normalizeName = (value) => (value || "").trim().toLowerCase();

const AccessControl = () => {
  const { confirmAction } = useDialog();
  const { selectedServer, servers } = useServer();
  const { access } = useAccess();
  const [activeTab, setActiveTab] = useState("allowlist");

  const resourceQuery = useResourceQuery(
    "access",
    [selectedServer, activeTab],
    { enabled: Boolean(selectedServer) },
  );
  const items = useMemo(() => resourceQuery.data ?? [], [resourceQuery.data]);
  const loading = resourceQuery.isFetching;

  const canListPlayers = access("list_players").state !== "denied";
  const canManagePlayers = access("add_players").state !== "denied";
  const canEditPlayerNotes = access("update_player").state !== "denied";
  const canViewGroups = access("list_player_groups").state !== "denied";
  const canApplyGroups = access("apply_player_group").state !== "denied";
  const globalPlayersQuery = useResourceQuery("globalPlayers", undefined, {
    enabled: Boolean(selectedServer) && canListPlayers,
  });
  const globalPlayers = useMemo(
    () => globalPlayersQuery.data ?? [],
    [globalPlayersQuery.data],
  );

  // Add Form State
  const [playerName, setPlayerName] = useState("");
  const [playerXuid, setPlayerXuid] = useState("");
  const [playerAlias, setPlayerAlias] = useState("");
  const [permissionLevel, setPermissionLevel] = useState(
    /** @type {"visitor" | "member" | "operator"} */ ("member"),
  );
  const [ignoresPlayerLimit, setIgnoresPlayerLimit] = useState(false);
  const [banReason, setBanReason] = useState("");
  const [banDuration, setBanDuration] = useState("");
  const [banCustomExpiry, setBanCustomExpiry] = useState("");
  const banReasonInputRef = useRef(null);
  const permissionSelectRef = useRef(null);
  const importInputRef = useRef(null);

  // Player autocomplete & known players quick-add state
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [highlightedSuggestion, setHighlightedSuggestion] = useState(0);
  const [showKnownPlayers, setShowKnownPlayers] = useState(false);
  const [knownPlayersSearch, setKnownPlayersSearch] = useState("");
  const [tableSearch, setTableSearch] = useState("");
  const nameFieldRef = useRef(null);

  // Online Players Modal State
  const [showPlayersModal, setShowPlayersModal] = useState(false);
  const [kickReasons, setKickReasons] = useState({});

  // Player Note Modal State
  const [noteModalPlayer, setNoteModalPlayer] = useState(
    /** @type {{id: number | null, name: string, xuid: string, alias: string, notes: string, linkedUsername: string} | null} */ (
      null
    ),
  );
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");

  // Multi-select bulk actions state
  const [selectedKeys, setSelectedKeys] = useState(
    /** @type {string[]} */ ([]),
  );
  const [bulkPermissionLevel, setBulkPermissionLevel] = useState(
    /** @type {"visitor" | "member" | "operator"} */ ("member"),
  );

  // Staged batch additions state
  const [stagedEntries, setStagedEntries] = useState(
    /** @type {Array<{key: string, name: string, xuid: string, alias?: string, permission?: "visitor" | "member" | "operator", ignoresPlayerLimit?: boolean, reason?: string, expires_at?: string, duration_seconds?: number}>} */ ([]),
  );

  // Player Groups quick-apply state
  const [playerGroups, setPlayerGroups] = useState(/** @type {any[]} */ ([]));
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [groupPermissionLevel, setGroupPermissionLevel] = useState(
    /** @type {"visitor" | "member" | "operator"} */ ("member"),
  );
  const [groupIgnoresLimit, setGroupIgnoresLimit] = useState(false);
  const [groupBanReason, setGroupBanReason] = useState("");

  const { addToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const setupFlow = location.state?.setupFlow;

  useEffect(() => {
    if (location.state?.tab) {
      setActiveTab(location.state.tab);
    }
  }, [location.state]);

  useEffect(() => {
    if (!selectedServer || !canViewGroups) {
      setPlayerGroups([]);
      return;
    }
    let cancelled = false;
    callOperation("list_player_groups")
      .then((res) => {
        if (!cancelled) {
          setPlayerGroups(res?.groups ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) setPlayerGroups([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedServer, canViewGroups]);

  const handleApplyGroupToServer = async (action) => {
    if (!selectedServer || !selectedGroupId) return;
    const groupId = Number(selectedGroupId);
    const group = playerGroups.find((g) => g.id === groupId);
    try {
      const res = await writeOperation("apply_player_group", {
        path: { group_id: groupId },
        body: {
          servers: [selectedServer],
          action,
          ...(action === "allowlist_add"
            ? { ignores_player_limit: groupIgnoresLimit }
            : {}),
          ...(action === "permissions_set"
            ? { permission: groupPermissionLevel }
            : {}),
          ...((action === "ban_add" || action === "ban_remove") &&
          groupBanReason.trim()
            ? { reason: groupBanReason.trim() }
            : {}),
        },
      });
      addToast(
        res?.message ||
          `Applied group "${group?.name || groupId}" to ${selectedServer}.`,
        "success",
      );
      if (action === "ban_add" || action === "ban_remove") {
        setGroupBanReason("");
      }
    } catch (error) {
      addToast(error.message || "Failed to apply player group.", "error");
    }
  };

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (
        nameFieldRef.current &&
        !nameFieldRef.current.contains(event.target)
      ) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  const write = useResourceMutation(
    ({ id, options }, { session }) =>
      callOperation(id, { ...options, session }),
    [queryKeys.access([selectedServer, activeTab]), queryKeys.globalPlayers()],
  );
  /** @type {typeof callOperation} */
  const writeOperation = (id, ...args) =>
    write.mutateAsync({ id, options: args[0] });

  const actionLoading = write.isPending;

  const currentServerObj = useMemo(
    () => servers.find((s) => s.name === selectedServer),
    [servers, selectedServer],
  );
  const onlinePlayers = useMemo(
    () => currentServerObj?.players ?? [],
    [currentServerObj],
  );

  // Lookup indices for online and global players
  const onlineIndex = useMemo(() => {
    const byName = new Set();
    const byXuid = new Set();
    for (const player of onlinePlayers) {
      const key = normalizeName(player.name);
      if (key) byName.add(key);
      if (player.xuid) byXuid.add(String(player.xuid));
    }
    return { byName, byXuid };
  }, [onlinePlayers]);

  const knownPlayersDirectory = useMemo(() => {
    const byXuid = new Map();
    const byName = new Map();
    const list = [];

    const addOrMerge = (raw, sourceOnline = false) => {
      const id = typeof raw?.id === "number" ? raw.id : null;
      const name = (raw?.name || raw?.player_name || "").trim();
      const xuid = raw?.xuid ? String(raw.xuid).trim() : "";
      const alias = (raw?.alias || "").trim();
      const notes = (raw?.notes || "").trim();
      const linkedUsername = (raw?.linked_username || "").trim();
      if (!name && !xuid) return;
      const nameKey = normalizeName(name);
      const existing =
        (xuid && byXuid.get(xuid)) || (nameKey && byName.get(nameKey));
      if (existing) {
        if (existing.id == null && id != null) existing.id = id;
        if (!existing.name && name) existing.name = name;
        if (!existing.xuid && xuid) existing.xuid = xuid;
        if (!existing.alias && alias) existing.alias = alias;
        if (!existing.notes && notes) existing.notes = notes;
        if (!existing.linkedUsername && linkedUsername) {
          existing.linkedUsername = linkedUsername;
        }
        if (sourceOnline) existing.isOnline = true;
        if (existing.xuid) byXuid.set(existing.xuid, existing);
        if (existing.name) byName.set(normalizeName(existing.name), existing);
        return;
      }
      const entry = {
        id,
        name,
        xuid,
        alias,
        notes,
        linkedUsername,
        isOnline:
          sourceOnline ||
          (Boolean(xuid) && onlineIndex.byXuid.has(xuid)) ||
          (Boolean(nameKey) && onlineIndex.byName.has(nameKey)),
      };
      list.push(entry);
      if (xuid) byXuid.set(xuid, entry);
      if (nameKey) byName.set(nameKey, entry);
    };

    for (const player of globalPlayers) {
      addOrMerge(player, false);
    }
    for (const player of onlinePlayers) {
      addOrMerge(player, true);
    }

    list.sort((a, b) => {
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      return (a.name || a.xuid).localeCompare(b.name || b.xuid);
    });

    return { list, byXuid, byName };
  }, [globalPlayers, onlinePlayers, onlineIndex]);

  const currentTabMembership = useMemo(() => {
    const byName = new Map();
    const byXuid = new Map();
    for (const item of items) {
      const nameKey = normalizeName(item.name || item.player_name);
      const xuid = item.xuid || item.uuid ? String(item.xuid || item.uuid) : "";
      if (nameKey) byName.set(nameKey, item);
      if (xuid) byXuid.set(xuid, item);
    }
    return { byName, byXuid };
  }, [items]);

  const isInCurrentTab = (player) => {
    const nameKey = normalizeName(player.name);
    const xuid = player.xuid ? String(player.xuid) : "";
    return Boolean(
      (xuid && currentTabMembership.byXuid.has(xuid)) ||
      (nameKey && currentTabMembership.byName.has(nameKey)),
    );
  };

  const resolvePlayerInfo = (item) => {
    const rawName = (item.name || item.player_name || "").trim();
    const rawXuid =
      item.xuid || item.uuid ? String(item.xuid || item.uuid).trim() : "";
    const matchByXuid = rawXuid
      ? knownPlayersDirectory.byXuid.get(rawXuid)
      : undefined;
    const matchByName =
      rawName && rawName.toLowerCase() !== "unknown"
        ? knownPlayersDirectory.byName.get(normalizeName(rawName))
        : undefined;
    const matched = matchByXuid || matchByName;
    const id = typeof matched?.id === "number" ? matched.id : null;
    const name =
      rawName && rawName.toLowerCase() !== "unknown"
        ? rawName
        : matched?.name || rawName || "Unknown";
    const xuid = rawXuid || matched?.xuid || "";
    const alias = (item.alias || matched?.alias || "").trim();
    const notes = (matched?.notes || "").trim();
    const linkedUsername = (matched?.linkedUsername || "").trim();
    const isOnline =
      Boolean(matched?.isOnline) ||
      (Boolean(xuid) && onlineIndex.byXuid.has(xuid)) ||
      (Boolean(name) && onlineIndex.byName.has(normalizeName(name)));
    return { id, name, xuid, alias, notes, linkedUsername, isOnline };
  };

  const handleOpenNoteModal = (resolvedPlayer) => {
    setNoteModalPlayer(resolvedPlayer);
    setNoteDraft(resolvedPlayer.notes || "");
    setIsEditingNote(false);
  };

  const handleCloseNoteModal = () => {
    if (actionLoading) return;
    setNoteModalPlayer(null);
    setIsEditingNote(false);
    setNoteDraft("");
  };

  const handleSavePlayerNote = async (e) => {
    e.preventDefault();
    if (!noteModalPlayer || typeof noteModalPlayer.id !== "number") return;
    const trimmedNotes = noteDraft.trim();
    try {
      await writeOperation("update_player", {
        path: { player_id: noteModalPlayer.id },
        body: {
          name: noteModalPlayer.name,
          xuid: noteModalPlayer.xuid || null,
          alias: noteModalPlayer.alias || null,
          notes: trimmedNotes || null,
        },
      });
      addToast(`Updated note for ${noteModalPlayer.name}.`, "success");
      if (trimmedNotes) {
        setNoteModalPlayer((prev) =>
          prev ? { ...prev, notes: trimmedNotes } : null,
        );
        setIsEditingNote(false);
      } else {
        setNoteModalPlayer(null);
        setIsEditingNote(false);
        setNoteDraft("");
      }
    } catch (error) {
      addToast(error.message || "Failed to update player note.", "error");
    }
  };

  const nameSuggestions = useMemo(() => {
    const query = playerName.trim().toLowerCase();
    return knownPlayersDirectory.list
      .filter((player) => {
        if (!query) return true;
        return (
          player.name.toLowerCase().includes(query) ||
          player.xuid.toLowerCase().includes(query) ||
          (player.alias || "").toLowerCase().includes(query) ||
          (player.linkedUsername || "").toLowerCase().includes(query)
        );
      })
      .slice(0, 8);
  }, [knownPlayersDirectory.list, playerName]);

  const filteredKnownPlayers = useMemo(() => {
    const query = knownPlayersSearch.trim().toLowerCase();
    return knownPlayersDirectory.list.filter((player) => {
      if (!query) return true;
      return (
        player.name.toLowerCase().includes(query) ||
        player.xuid.toLowerCase().includes(query) ||
        (player.alias || "").toLowerCase().includes(query) ||
        (player.linkedUsername || "").toLowerCase().includes(query)
      );
    });
  }, [knownPlayersDirectory.list, knownPlayersSearch]);

  const availableKnownCount = useMemo(
    () =>
      knownPlayersDirectory.list.filter((player) => {
        const nameKey = normalizeName(player.name);
        const xuid = player.xuid ? String(player.xuid) : "";
        const inTab = Boolean(
          (xuid && currentTabMembership.byXuid.has(xuid)) ||
          (nameKey && currentTabMembership.byName.has(nameKey)),
        );
        if (inTab) return false;
        if (
          (activeTab === "permissions" || activeTab === "bans") &&
          !player.xuid
        ) {
          return false;
        }
        return true;
      }).length,
    [knownPlayersDirectory.list, currentTabMembership, activeTab],
  );

  const selectKnownPlayerForForm = (player, options = {}) => {
    setPlayerName(player.name || "");
    setPlayerXuid(player.xuid || "");
    setPlayerAlias(player.alias || "");
    setShowSuggestions(false);
    if (options.focusBanReason && banReasonInputRef.current) {
      banReasonInputRef.current.focus();
    }
    if (options.focusPermissionLevel && permissionSelectRef.current) {
      permissionSelectRef.current.focus();
    }
  };

  const handlePlayerNameChange = (value) => {
    setPlayerName(value);
    setHighlightedSuggestion(0);
    setShowSuggestions(true);
    const exactMatch = knownPlayersDirectory.byName.get(normalizeName(value));
    if (exactMatch?.xuid && !playerXuid.trim()) {
      setPlayerXuid(exactMatch.xuid);
    }
  };

  const handlePlayerXuidChange = (value) => {
    setPlayerXuid(value);
    const exactMatch = knownPlayersDirectory.byXuid.get(value.trim());
    if (exactMatch?.name && !playerName.trim()) {
      setPlayerName(exactMatch.name);
    }
  };

  const handleNameKeyDown = (e) => {
    if (!showSuggestions || nameSuggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedSuggestion((prev) => (prev + 1) % nameSuggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedSuggestion(
        (prev) => (prev - 1 + nameSuggestions.length) % nameSuggestions.length,
      );
    } else if (e.key === "Enter") {
      const selected = nameSuggestions[highlightedSuggestion];
      if (
        selected &&
        selected.name.toLowerCase() !== normalizeName(playerName)
      ) {
        e.preventDefault();
        selectKnownPlayerForForm(selected);
      }
    } else if (e.key === "Escape") {
      setShowSuggestions(false);
    }
  };

  const fetchItems = async () => {
    const [tabResult] = await Promise.all([
      resourceQuery.refetch(),
      canListPlayers ? globalPlayersQuery.refetch() : Promise.resolve(),
    ]);
    if (tabResult.error) addToast(tabResult.error.message, "error");
    return tabResult.isSuccess;
  };

  const handleNextStep = () => {
    if (activeTab === "allowlist") {
      setActiveTab("permissions");
    } else if (activeTab === "permissions") {
      setActiveTab("bans");
    } else {
      navigate("/server-config", {
        state: {
          setupFlow: true,
        },
      });
    }
  };

  useEffect(() => {
    setSelectedKeys([]);
    setStagedEntries([]);
  }, [activeTab, selectedServer]);

  const stagedKeySet = useMemo(
    () => new Set(stagedEntries.map((entry) => entry.key)),
    [stagedEntries],
  );

  const isStagedInCurrentTab = (player) => {
    const key =
      activeTab === "allowlist"
        ? normalizeName(player.name)
        : String(player.xuid || "").trim();
    return Boolean(key && stagedKeySet.has(key));
  };

  const getItemKey = (item) => {
    if (activeTab === "allowlist") {
      return item.name || item.player_name || item.xuid || item.uuid || "";
    }
    return String(
      item.xuid || item.uuid || item.name || item.player_name || "",
    );
  };

  const itemKeys = useMemo(
    () => items.map((item) => getItemKey(item)).filter(Boolean),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, activeTab],
  );

  const selectedKeySet = useMemo(() => new Set(selectedKeys), [selectedKeys]);
  const selectedItems = useMemo(
    () => items.filter((item) => selectedKeySet.has(getItemKey(item))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, selectedKeySet, activeTab],
  );
  const allSelected =
    itemKeys.length > 0 && itemKeys.every((key) => selectedKeySet.has(key));

  const toggleSelectRow = (key) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedKeys([]);
    } else {
      setSelectedKeys(itemKeys);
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
          `Applied to ${appliedCount} player(s) (${skippedCount} skipped).`,
        "success",
      );
      return;
    }
    addToast(fallbackSuccessMessage || response?.message || "Done.", "success");
  };

  const stageAccessEntry = ({
    name,
    xuid,
    alias = playerAlias,
    level = permissionLevel,
    bypassLimit = ignoresPlayerLimit,
    reason = banReason,
    resetForm = false,
  }) => {
    const trimmedName = (name || "").trim();
    const trimmedAlias = (alias || "").trim();
    const resolvedXuid =
      (xuid || "").trim() ||
      knownPlayersDirectory.byName.get(normalizeName(trimmedName))?.xuid ||
      "";
    if (!selectedServer || !trimmedName) return;
    if (
      (activeTab === "permissions" || activeTab === "bans") &&
      !resolvedXuid
    ) {
      addToast("XUID is required.", "error");
      return;
    }
    if (resolvedXuid && !isValidXuid(resolvedXuid)) {
      addToast(XUID_ERROR_MESSAGE, "error");
      return;
    }

    const entryKey =
      activeTab === "allowlist" ? normalizeName(trimmedName) : resolvedXuid;
    let banExpiryFields = {};
    if (activeTab === "bans") {
      const { fields, error } = resolveBanExpiry(banDuration, banCustomExpiry);
      if (error) {
        addToast(error, "error");
        return;
      }
      banExpiryFields = fields;
    }
    const nextEntry =
      activeTab === "allowlist"
        ? {
            key: entryKey,
            name: trimmedName,
            xuid: resolvedXuid,
            ...(canManagePlayers && trimmedAlias
              ? { alias: trimmedAlias }
              : {}),
            ignoresPlayerLimit: bypassLimit,
          }
        : activeTab === "bans"
          ? {
              key: entryKey,
              name: trimmedName,
              xuid: resolvedXuid,
              reason: (reason || "").trim(),
              ...banExpiryFields,
            }
          : {
              key: entryKey,
              name: trimmedName,
              xuid: resolvedXuid,
              permission: level,
            };

    setStagedEntries((prev) => {
      const existingIndex = prev.findIndex((item) => item.key === entryKey);
      if (existingIndex >= 0) {
        const updated = [...prev];
        updated[existingIndex] = nextEntry;
        return updated;
      }
      return [...prev, nextEntry];
    });

    if (resetForm) {
      setPlayerName("");
      setPlayerXuid("");
      setPlayerAlias("");
      setBanReason("");
      setBanDuration("");
      setBanCustomExpiry("");
      setIgnoresPlayerLimit(false);
      setShowSuggestions(false);
    }
  };

  const handleAdd = (e) => {
    e.preventDefault();
    stageAccessEntry({
      name: playerName,
      xuid: playerXuid,
      alias: playerAlias,
      resetForm: true,
    });
  };

  const handleRemoveStaged = (entryKey) => {
    setStagedEntries((prev) => prev.filter((item) => item.key !== entryKey));
  };

  const handleSaveStaged = async () => {
    if (!selectedServer || stagedEntries.length === 0) return;

    try {
      let response;
      if (activeTab === "allowlist") {
        response = await writeOperation("add_allowlist_players", {
          path: { server_name: selectedServer },
          body: {
            players: stagedEntries.map((entry) => ({
              name: entry.name,
              ignoresPlayerLimit: Boolean(entry.ignoresPlayerLimit),
              ...(entry.xuid ? { xuid: entry.xuid } : {}),
              ...(canManagePlayers && entry.alias
                ? { alias: entry.alias }
                : {}),
            })),
          },
        });
      } else if (activeTab === "bans") {
        response = await writeOperation("add_server_ban", {
          path: { server_name: selectedServer },
          body: {
            players: stagedEntries.map((entry) => ({
              xuid: entry.xuid,
              name: entry.name,
              reason: entry.reason || null,
              ...(entry.expires_at ? { expires_at: entry.expires_at } : {}),
              ...(entry.duration_seconds
                ? { duration_seconds: entry.duration_seconds }
                : {}),
            })),
          },
        });
      } else {
        response = await writeOperation("set_permissions", {
          path: { server_name: selectedServer },
          body: {
            players: stagedEntries.map((entry) => ({
              xuid: entry.xuid,
              name: entry.name,
              permission: entry.permission || "member",
            })),
          },
        });
      }
      reportBatchResult(
        response,
        `Saved ${stagedEntries.length} player(s) to ${activeTab}.`,
      );
      setStagedEntries([]);
    } catch (error) {
      addToast(error.message || "Failed to save staged players.", "error");
    }
  };

  const handleQuickAddKnownPlayer = (player) => {
    if (activeTab === "bans") {
      selectKnownPlayerForForm(player, { focusBanReason: true });
      addToast(
        `Filled ${player.name} into the ban form. Add an optional reason and click Add to stage.`,
        "info",
      );
      return;
    }
    if (activeTab === "permissions") {
      selectKnownPlayerForForm(player, { focusPermissionLevel: true });
      addToast(
        `Selected ${player.name}. Choose a permission level and click Add to stage.`,
        "info",
      );
      return;
    }
    stageAccessEntry({
      name: player.name,
      xuid: player.xuid,
      level: permissionLevel,
      bypassLimit: ignoresPlayerLimit,
      resetForm: false,
    });
  };

  const handleToggleIgnoreLimit = async (item, nextIgnoreLimit) => {
    if (!selectedServer) return;
    const resolved = resolvePlayerInfo(item);
    const targetName = item.name || resolved.name;
    if (!targetName) return;

    try {
      const playerEntry = {
        name: targetName,
        ignoresPlayerLimit: nextIgnoreLimit,
        ...(resolved.xuid ? { xuid: resolved.xuid } : {}),
      };
      const response = await writeOperation("add_allowlist_players", {
        path: { server_name: selectedServer },
        body: {
          players: [playerEntry],
        },
      });
      if (
        response &&
        Array.isArray(response.applied) &&
        response.applied.length === 0
      ) {
        await writeOperation("remove_allowlist_players", {
          path: { server_name: selectedServer },
          body: {
            players: [targetName],
          },
        });
        await writeOperation("add_allowlist_players", {
          path: { server_name: selectedServer },
          body: {
            players: [playerEntry],
          },
        });
      }
      addToast(
        nextIgnoreLimit
          ? `${targetName} now ignores the player limit.`
          : `${targetName} no longer ignores the player limit.`,
        "success",
      );
    } catch (error) {
      addToast(
        error.message || "Failed to update ignore player limit setting.",
        "error",
      );
      fetchItems();
    }
  };

  const handleKickPlayer = async (kickPlayerName) => {
    if (!selectedServer) return;
    const reason = kickReasons[kickPlayerName] || "";
    if (hasControlCharacters(kickPlayerName) || hasControlCharacters(reason)) {
      addToast(
        "Player name and kick reason cannot contain line breaks.",
        "error",
      );
      return;
    }
    const commandToExecute = buildKickCommand(kickPlayerName, reason);
    if (!commandToExecute) {
      addToast("Invalid player name.", "error");
      return;
    }
    logger.info(`[AccessControl] Kicking player`, {
      player: kickPlayerName,
      server: selectedServer,
      reason,
    });

    try {
      await writeOperation("send_command", {
        path: { server_name: selectedServer },
        body: {
          command: commandToExecute,
        },
      });
      addToast(`Kick command sent for ${kickPlayerName}.`, "success");
      setKickReasons((prev) => ({
        ...prev,
        [kickPlayerName]: "",
      }));
    } catch (error) {
      logger.error(`[AccessControl] Failed to kick player`, {
        error,
        player: kickPlayerName,
        server: selectedServer,
      });
      addToast(error.message || `Failed to kick ${kickPlayerName}.`, "error");
    }
  };

  const handleRemove = async (item) => {
    if (!selectedServer) return;
    const resolved = resolvePlayerInfo(item);
    const name = resolved.name || resolved.xuid || "Unknown";
    if (
      !(await confirmAction({
        title: `Remove from ${activeTab}`,
        message: `Remove ${name} from ${activeTab}?`,
        confirmLabel: "Remove",
        variant: "danger",
      }))
    )
      return;

    try {
      if (activeTab === "allowlist") {
        const response = await writeOperation("remove_allowlist_players", {
          path: { server_name: selectedServer },
          body: {
            players: [item.name || resolved.name || resolved.xuid],
          },
        });
        reportBatchResult(response, "Player removed from allowlist.");
      } else if (activeTab === "bans") {
        const response = await writeOperation("remove_server_ban", {
          path: { server_name: selectedServer },
          body: {
            players: [item.xuid || item.uuid || resolved.xuid],
          },
        });
        reportBatchResult(response, "Player removed from ban list.");
      } else {
        const targetXuid = item.xuid || item.uuid || resolved.xuid;
        if (!targetXuid) {
          addToast("Cannot remove permission: XUID is missing.", "error");
          return;
        }
        const response = await writeOperation("remove_permissions", {
          path: { server_name: selectedServer },
          body: {
            players: [targetXuid],
          },
        });
        reportBatchResult(response, "Player removed from permissions.");
      }
    } catch (error) {
      addToast(error.message || "Failed to remove item.", "error");
    }
  };

  const handleBulkRemove = async () => {
    if (!selectedServer || selectedItems.length === 0) return;
    const count = selectedItems.length;
    const label =
      activeTab === "bans"
        ? "ban list"
        : activeTab === "permissions"
          ? "permissions"
          : "allowlist";
    if (
      !(await confirmAction({
        title: `Remove selected from ${label}`,
        message: `Remove ${count} selected player(s) from ${label}?`,
        confirmLabel: `Remove ${count}`,
        variant: "danger",
      }))
    ) {
      return;
    }

    try {
      let response;
      if (activeTab === "allowlist") {
        const names = selectedItems
          .map((item) => item.name || resolvePlayerInfo(item).name)
          .filter(Boolean);
        if (names.length === 0) return;
        response = await writeOperation("remove_allowlist_players", {
          path: { server_name: selectedServer },
          body: { players: names },
        });
        reportBatchResult(
          response,
          `Removed ${names.length} player(s) from allowlist.`,
        );
      } else if (activeTab === "bans") {
        const xuids = selectedItems
          .map((item) => item.xuid || item.uuid || resolvePlayerInfo(item).xuid)
          .filter(Boolean);
        if (xuids.length === 0) return;
        response = await writeOperation("remove_server_ban", {
          path: { server_name: selectedServer },
          body: { players: xuids },
        });
        reportBatchResult(
          response,
          `Removed ${xuids.length} player(s) from ban list.`,
        );
      } else if (activeTab === "permissions") {
        const xuids = selectedItems
          .map((item) => item.xuid || item.uuid || resolvePlayerInfo(item).xuid)
          .filter(Boolean);
        if (xuids.length === 0) return;
        response = await writeOperation("remove_permissions", {
          path: { server_name: selectedServer },
          body: { players: xuids },
        });
        reportBatchResult(
          response,
          `Removed ${xuids.length} player(s) from permissions.`,
        );
      }
      setSelectedKeys([]);
    } catch (error) {
      addToast(error.message || "Bulk removal failed.", "error");
    }
  };

  const handleBulkPermissionApply = async () => {
    if (!selectedServer || selectedItems.length === 0) return;
    const playersPayload = selectedItems
      .map((item) => {
        const resolved = resolvePlayerInfo(item);
        const xuid = item.xuid || resolved.xuid;
        if (!xuid) return null;
        return {
          xuid,
          name: resolved.name || null,
          permission: bulkPermissionLevel,
        };
      })
      .filter(Boolean);
    if (playersPayload.length === 0) return;

    try {
      const response = await writeOperation("set_permissions", {
        path: { server_name: selectedServer },
        body: { players: playersPayload },
      });
      reportBatchResult(
        response,
        `Updated permissions for ${playersPayload.length} player(s) to ${bulkPermissionLevel}.`,
      );
      setSelectedKeys([]);
    } catch (error) {
      addToast(error.message || "Failed to update permissions.", "error");
      fetchItems();
    }
  };

  const handlePermissionChange = async (item, newLevel) => {
    if (!selectedServer) return;
    const resolved = resolvePlayerInfo(item);

    try {
      const response = await writeOperation("set_permissions", {
        path: { server_name: selectedServer },
        body: {
          players: [
            {
              xuid: item.xuid || resolved.xuid,
              name: resolved.name,
              permission: newLevel,
            },
          ],
        },
      });
      reportBatchResult(
        response,
        `Updated permission for ${resolved.name} to ${newLevel}`,
      );
    } catch (error) {
      addToast(error.message || "Failed to update permission.", "error");
      fetchItems();
    }
  };

  const handleScanPlayers = async () => {
    try {
      await writeOperation("scan_players");
      addToast("Player scan initiated. Logs are being processed.", "success");
    } catch (error) {
      addToast(error.message || "Failed to scan players.", "error");
    }
  };

  const handleRefresh = async () => {
    addToast(`Refreshing ${activeTab}...`, "info");
    const success = await fetchItems();
    if (success) {
      addToast(`${activeTab} refreshed.`, "success");
    }
  };

  const handleExportJson = () => {
    if (!selectedServer || items.length === 0) {
      addToast(`No ${activeTab} entries to export.`, "info");
      return;
    }
    const { count } = exportPlayersJson(
      /** @type {"allowlist" | "permissions" | "bans"} */ (activeTab),
      items,
      {
        server: selectedServer,
        resolvePlayer: resolvePlayerInfo,
      },
    );
    addToast(
      `Exported ${count} ${activeTab} entr${count === 1 ? "y" : "ies"} to JSON.`,
      "success",
    );
  };

  const handleImportJson = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !selectedServer) return;

    try {
      const text = await file.text();
      const { valid, errors } = parsePlayersImportJson(
        text,
        /** @type {"allowlist" | "permissions" | "bans"} */ (activeTab),
        {
          resolveNameByXuid: (xuid) =>
            knownPlayersDirectory.byXuid.get(xuid)?.name || "",
        },
      );
      if (valid.length === 0) {
        addToast(
          errors[0]?.message ||
            `No valid ${activeTab} entries found in JSON file.`,
          "error",
        );
        return;
      }

      const existingKeys = new Set(stagedEntries.map((item) => item.key));
      let addedCount = 0;
      let updatedCount = 0;
      for (const entry of valid) {
        if (existingKeys.has(entry.key)) {
          updatedCount += 1;
        } else {
          existingKeys.add(entry.key);
          addedCount += 1;
        }
      }

      setStagedEntries((prev) => {
        const next = [...prev];
        for (const entry of valid) {
          const idx = next.findIndex((item) => item.key === entry.key);
          if (idx >= 0) {
            next[idx] = entry;
          } else {
            next.push(entry);
          }
        }
        return next;
      });

      const parts = [];
      if (addedCount > 0) parts.push(`${addedCount} added`);
      if (updatedCount > 0) parts.push(`${updatedCount} updated`);
      if (errors.length > 0) parts.push(`${errors.length} invalid skipped`);
      addToast(
        `Merged ${valid.length} ${activeTab} entr${valid.length === 1 ? "y" : "ies"} into staging (${parts.join(", ")}).`,
        errors.length > 0 ? "warning" : "success",
      );
    } catch (error) {
      addToast(error.message || "Failed to import JSON file.", "error");
    }
  };

  if (!selectedServer) {
    return <EmptyServerState message="Please select a server." />;
  }

  return (
    <div className="container access-control-page">
      <QueryStatus query={resourceQuery} />
      <div className="header">
        <h1>Access Control: {selectedServer}</h1>
        <div className="header-actions">
          {!setupFlow && (
            <>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                hidden
                aria-label={`Import ${activeTab} JSON file`}
                onChange={handleImportJson}
              />
              <button
                className="action-button secondary compact"
                onClick={() => setShowPlayersModal(true)}
                disabled={actionLoading}
                title="View and kick online players"
                type="button"
              >
                <Users size={14} aria-hidden="true" /> Online
                {onlinePlayers.length > 0 && ` (${onlinePlayers.length})`}
              </button>
              <button
                className="action-button secondary compact"
                onClick={handleRefresh}
                disabled={loading || actionLoading}
                title="Reload current list and known players"
                type="button"
              >
                <RefreshCw
                  size={14}
                  className={loading ? "spin" : ""}
                  aria-hidden="true"
                />{" "}
                Refresh
              </button>
              <ActionMenu
                label="More access control actions"
                items={[
                  {
                    label: "Import JSON",
                    icon: Upload,
                    disabled: actionLoading,
                    onClick: () => importInputRef.current?.click(),
                  },
                  {
                    label: "Export JSON",
                    icon: Download,
                    disabled: loading || items.length === 0,
                    onClick: handleExportJson,
                  },
                  {
                    label: "Scan logs for players",
                    icon: Scan,
                    disabled: actionLoading,
                    onClick: handleScanPlayers,
                  },
                ]}
              />
            </>
          )}
          {setupFlow && (
            <button
              className="action-button"
              onClick={handleNextStep}
              type="button"
            >
              Next Step <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {setupFlow && (
        <div className="message-box message-info">
          <strong>
            Setup Wizard (Step{" "}
            {activeTab === "allowlist"
              ? "2"
              : activeTab === "permissions"
                ? "3"
                : "4"}
            /5):
          </strong>{" "}
          Configure {activeTab}.
        </div>
      )}

      <div className="tabs">
        <button
          className={`tab-button ${activeTab === "allowlist" ? "active" : ""}`}
          onClick={() => setActiveTab("allowlist")}
          type="button"
          aria-pressed={activeTab === "allowlist"}
        >
          Allowlist
        </button>
        <button
          className={`tab-button ${activeTab === "permissions" ? "active" : ""}`}
          onClick={() => setActiveTab("permissions")}
          type="button"
          aria-pressed={activeTab === "permissions"}
        >
          Permissions
        </button>
        <button
          className={`tab-button ${activeTab === "bans" ? "active" : ""}`}
          onClick={() => setActiveTab("bans")}
          type="button"
          aria-pressed={activeTab === "bans"}
        >
          Bans
        </button>
      </div>

      <div className="access-control-panel">
        {/* Add Form with Global Player Autocomplete */}
        <form onSubmit={handleAdd} className="access-add-form">
          <div
            className="access-form-field access-form-field-wide"
            ref={nameFieldRef}
          >
            <label className="form-label" htmlFor="accesscontrol-field-1">
              Player Name (Gamertag)
            </label>
            <input
              type="text"
              className="form-input"
              value={playerName}
              onChange={(e) => handlePlayerNameChange(e.target.value)}
              onFocus={() => {
                if (knownPlayersDirectory.list.length > 0) {
                  setShowSuggestions(true);
                }
              }}
              onKeyDown={handleNameKeyDown}
              autoComplete="off"
              role="combobox"
              aria-expanded={showSuggestions && nameSuggestions.length > 0}
              aria-controls="access-player-suggestions-list"
              aria-autocomplete="list"
              required
              placeholder={
                activeTab === "allowlist"
                  ? "Enter Gamertag to allow..."
                  : activeTab === "bans"
                    ? "Enter Gamertag to ban..."
                    : "Enter Gamertag..."
              }
              id="accesscontrol-field-1"
            />
            {showSuggestions && nameSuggestions.length > 0 && (
              <ul
                id="access-player-suggestions-list"
                role="listbox"
                aria-label="Known players"
                className="access-player-suggestions"
              >
                {nameSuggestions.map((player, index) => {
                  const alreadyAdded = isInCurrentTab(player);
                  return (
                    <li key={player.xuid || player.name} role="option">
                      <button
                        type="button"
                        className={`access-suggestion-item ${index === highlightedSuggestion ? "is-active" : ""}`.trim()}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          selectKnownPlayerForForm(player);
                        }}
                      >
                        <span className="access-suggestion-identity">
                          <span className="access-suggestion-name">
                            {player.name || "Unknown"}
                          </span>
                          {player.alias && (
                            <span className="access-suggestion-alias">
                              {player.alias}
                            </span>
                          )}
                          {player.xuid && (
                            <span className="access-suggestion-xuid">
                              {player.xuid}
                            </span>
                          )}
                        </span>
                        <span className="access-suggestion-badges">
                          {player.isOnline && (
                            <span className="access-badge access-badge-success">
                              <span
                                className="access-badge-online-dot"
                                aria-hidden="true"
                              />
                              Online
                            </span>
                          )}
                          {alreadyAdded && (
                            <span className="access-badge access-badge-muted">
                              In list
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {(activeTab === "permissions" || activeTab === "bans") && (
            <div className="access-form-field">
              <label className="form-label" htmlFor="accesscontrol-field-2">
                XUID
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={20}
                className="form-input"
                value={playerXuid}
                onChange={(e) => handlePlayerXuidChange(e.target.value)}
                required
                placeholder="Enter XUID..."
                id="accesscontrol-field-2"
              />
            </div>
          )}

          {activeTab === "bans" && (
            <>
              <div className="access-form-field">
                <label className="form-label" htmlFor="accesscontrol-field-3">
                  Reason (Optional)
                </label>
                <input
                  ref={banReasonInputRef}
                  type="text"
                  className="form-input"
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  placeholder="Enter ban reason..."
                  id="accesscontrol-field-3"
                />
              </div>
              <div className="access-form-field">
                <label
                  className="form-label"
                  htmlFor="accesscontrol-ban-duration"
                >
                  Duration / Unban
                </label>
                <select
                  id="accesscontrol-ban-duration"
                  className="form-input"
                  value={banDuration}
                  onChange={(e) => {
                    const next = e.target.value;
                    setBanDuration(next);
                    if (next === "custom" && !banCustomExpiry) {
                      setBanCustomExpiry(defaultCustomBanDateTime());
                    }
                  }}
                >
                  {BAN_DURATION_PRESETS.map((preset) => (
                    <option key={preset.label} value={preset.value}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>
              {banDuration === "custom" && (
                <div className="access-form-field">
                  <label
                    className="form-label"
                    htmlFor="accesscontrol-ban-custom-expiry"
                  >
                    Unban Date &amp; Time
                  </label>
                  <input
                    id="accesscontrol-ban-custom-expiry"
                    type="datetime-local"
                    className="form-input"
                    value={banCustomExpiry}
                    onChange={(e) => setBanCustomExpiry(e.target.value)}
                    required
                  />
                </div>
              )}
            </>
          )}

          {activeTab === "permissions" && (
            <div className="access-form-field">
              <label className="form-label" htmlFor="accesscontrol-field-4">
                Permission Level
              </label>
              <select
                ref={permissionSelectRef}
                className="form-input"
                value={permissionLevel}
                onChange={(e) =>
                  setPermissionLevel(
                    /** @type {"visitor" | "member" | "operator"} */ (
                      e.target.value
                    ),
                  )
                }
                id="accesscontrol-field-4"
              >
                <option value="visitor">Visitor</option>
                <option value="member">Member</option>
                <option value="operator">Operator</option>
              </select>
            </div>
          )}

          {activeTab === "allowlist" && canManagePlayers && (
            <div className="access-form-field">
              <label className="form-label" htmlFor="accesscontrol-field-alias">
                Alias (Optional)
              </label>
              <input
                type="text"
                maxLength={80}
                className="form-input"
                value={playerAlias}
                onChange={(e) => setPlayerAlias(e.target.value)}
                placeholder="Nickname or real name..."
                id="accesscontrol-field-alias"
              />
            </div>
          )}

          {activeTab === "allowlist" && (
            <div className="access-checkbox-field">
              <ToggleSwitch
                className="access-checkbox-label"
                checked={ignoresPlayerLimit}
                label="Ignore Player Limit"
                onChange={(checked) => setIgnoresPlayerLimit(checked)}
              />
            </div>
          )}

          <button
            type="submit"
            className="action-button primary-button access-submit-btn"
            disabled={loading || actionLoading || !playerName.trim()}
          >
            <Plus size={16} aria-hidden="true" /> Add
          </button>
        </form>

        {/* Apply Player Group Strip */}
        {canApplyGroups && playerGroups.length > 0 && (
          <div
            className="access-add-form"
            role="region"
            aria-label="Apply player group"
          >
            <div className="access-form-field">
              <label className="form-label" htmlFor="access-apply-group">
                Apply Player Group
              </label>
              <select
                id="access-apply-group"
                className="form-input"
                value={selectedGroupId}
                onChange={(e) => setSelectedGroupId(e.target.value)}
              >
                <option value="">Select a player group…</option>
                {playerGroups.map((grp) => (
                  <option key={grp.id} value={String(grp.id)}>
                    {grp.name} ({grp.member_count})
                  </option>
                ))}
              </select>
            </div>

            {activeTab === "allowlist" && (
              <>
                <div className="access-checkbox-field">
                  <label className="access-checkbox-label">
                    <input
                      type="checkbox"
                      checked={groupIgnoresLimit}
                      onChange={(e) => setGroupIgnoresLimit(e.target.checked)}
                    />
                    <span>Ignore Player Limit</span>
                  </label>
                </div>
                <button
                  type="button"
                  className="action-button primary-button access-submit-btn"
                  disabled={loading || actionLoading || !selectedGroupId}
                  onClick={() => void handleApplyGroupToServer("allowlist_add")}
                >
                  Add Group
                </button>
                <button
                  type="button"
                  className="action-button secondary access-submit-btn"
                  disabled={loading || actionLoading || !selectedGroupId}
                  onClick={() =>
                    void handleApplyGroupToServer("allowlist_remove")
                  }
                >
                  Remove Group
                </button>
              </>
            )}

            {activeTab === "permissions" && (
              <>
                <div className="access-form-field">
                  <label
                    className="form-label"
                    htmlFor="access-apply-group-perm"
                  >
                    Group Permission Level
                  </label>
                  <select
                    id="access-apply-group-perm"
                    className="form-input"
                    value={groupPermissionLevel}
                    onChange={(e) =>
                      setGroupPermissionLevel(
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
                <button
                  type="button"
                  className="action-button primary-button access-submit-btn"
                  disabled={loading || actionLoading || !selectedGroupId}
                  onClick={() =>
                    void handleApplyGroupToServer("permissions_set")
                  }
                >
                  Set Group Perms
                </button>
                <button
                  type="button"
                  className="action-button secondary access-submit-btn"
                  disabled={loading || actionLoading || !selectedGroupId}
                  onClick={() =>
                    void handleApplyGroupToServer("permissions_remove")
                  }
                >
                  Remove Group Perms
                </button>
              </>
            )}

            {activeTab === "bans" && (
              <>
                <div className="access-form-field">
                  <label
                    className="form-label"
                    htmlFor="access-apply-group-reason"
                  >
                    Ban / Unban Reason (Optional)
                  </label>
                  <input
                    id="access-apply-group-reason"
                    type="text"
                    className="form-input"
                    value={groupBanReason}
                    onChange={(e) => setGroupBanReason(e.target.value)}
                    placeholder="Optional reason for group ban or unban…"
                  />
                </div>
                <button
                  type="button"
                  className="action-button danger-button access-submit-btn"
                  disabled={loading || actionLoading || !selectedGroupId}
                  onClick={() => void handleApplyGroupToServer("ban_add")}
                >
                  Ban Group
                </button>
                <button
                  type="button"
                  className="action-button secondary access-submit-btn"
                  disabled={loading || actionLoading || !selectedGroupId}
                  onClick={() => void handleApplyGroupToServer("ban_remove")}
                >
                  Unban Group
                </button>
              </>
            )}
          </div>
        )}

        {/* Staged Batch Additions */}
        {stagedEntries.length > 0 && (
          <div
            className="access-staged-panel"
            role="region"
            aria-label="Staged players"
          >
            <div className="access-staged-header">
              <div className="access-staged-title">
                <span>Pending additions</span>
                <span className="access-count-pill">
                  {stagedEntries.length} staged
                </span>
              </div>
              <div className="access-staged-actions">
                <button
                  type="button"
                  className="action-button secondary compact"
                  onClick={() => setStagedEntries([])}
                  disabled={actionLoading}
                >
                  Clear
                </button>
                <button
                  type="button"
                  className="action-button primary-button compact"
                  onClick={handleSaveStaged}
                  disabled={actionLoading}
                >
                  <Save size={14} aria-hidden="true" /> Save (
                  {stagedEntries.length})
                </button>
              </div>
            </div>
            <ul className="access-staged-list">
              {stagedEntries.map((entry) => (
                <li key={entry.key} className="access-staged-item">
                  <span>
                    <strong>{entry.name}</strong>
                    {entry.alias ? (
                      <span className="access-staged-item-meta">
                        {" "}
                        ({entry.alias})
                      </span>
                    ) : null}
                    {entry.xuid ? (
                      <span className="access-staged-item-meta">
                        {" "}
                        · {entry.xuid}
                      </span>
                    ) : null}
                    {activeTab === "allowlist" && entry.ignoresPlayerLimit ? (
                      <span className="access-staged-item-meta">
                        {" "}
                        · Bypasses Limit
                      </span>
                    ) : null}
                    {activeTab === "permissions" && entry.permission ? (
                      <span className="access-staged-item-meta">
                        {" "}
                        · {entry.permission}
                      </span>
                    ) : null}
                    {activeTab === "bans" && entry.reason ? (
                      <span className="access-staged-item-meta">
                        {" "}
                        · {entry.reason}
                      </span>
                    ) : null}
                  </span>
                  <button
                    type="button"
                    className="access-staged-remove"
                    onClick={() => handleRemoveStaged(entry.key)}
                    disabled={actionLoading}
                    aria-label={`Remove ${entry.name} from staged`}
                    title={`Remove ${entry.name}`}
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Known Players Quick-Pick Browser */}
        {canListPlayers && (
          <div className="access-known-players">
            <div className="access-known-players-bar">
              <button
                type="button"
                className="access-known-players-toggle"
                onClick={() => setShowKnownPlayers((prev) => !prev)}
                aria-expanded={showKnownPlayers}
              >
                <Database size={15} aria-hidden="true" />
                <span>Known Players</span>
                <span className="access-count-pill">
                  {knownPlayersDirectory.list.length} total
                  {availableKnownCount > 0
                    ? ` · ${availableKnownCount} available`
                    : ""}
                </span>
                {showKnownPlayers ? (
                  <ChevronUp size={15} aria-hidden="true" />
                ) : (
                  <ChevronDown size={15} aria-hidden="true" />
                )}
              </button>
              <div className="access-known-players-meta">
                <Link to="/global-players" className="access-manage-link">
                  Manage Global Players
                </Link>
              </div>
            </div>

            {showKnownPlayers && (
              <div className="access-known-players-body">
                {knownPlayersDirectory.list.length === 0 ? (
                  <p className="access-known-empty">
                    No players recorded in the global database yet. Click{" "}
                    <strong>Scan</strong> to import players from server logs, or
                    add them on the Global Players page.
                  </p>
                ) : (
                  <>
                    <div className="access-known-search-row">
                      <div className="access-search-box">
                        <Search
                          size={14}
                          className="access-search-icon"
                          aria-hidden="true"
                        />
                        <input
                          type="text"
                          className="form-input access-search-input"
                          value={knownPlayersSearch}
                          onChange={(e) =>
                            setKnownPlayersSearch(e.target.value)
                          }
                          placeholder="Search known players by gamertag, alias, or XUID…"
                          aria-label="Filter known players"
                        />
                        {knownPlayersSearch && (
                          <button
                            type="button"
                            className="access-search-clear"
                            onClick={() => setKnownPlayersSearch("")}
                            aria-label="Clear known players search"
                            title="Clear search"
                          >
                            <X size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      <div className="access-known-controls-right">
                        {activeTab === "allowlist" && (
                          <label className="access-checkbox-label">
                            <input
                              type="checkbox"
                              checked={ignoresPlayerLimit}
                              onChange={(e) =>
                                setIgnoresPlayerLimit(e.target.checked)
                              }
                            />
                            <span>Ignore Player Limit</span>
                          </label>
                        )}
                        <span className="access-count-pill">
                          Showing {filteredKnownPlayers.length} of{" "}
                          {knownPlayersDirectory.list.length}
                        </span>
                      </div>
                    </div>

                    {activeTab === "permissions" && (
                      <p className="access-known-hint">
                        Select a player to fill the form above. Global players
                        are not written to permissions until you choose a level,
                        click Add to stage, and click Save.
                      </p>
                    )}

                    {filteredKnownPlayers.length === 0 ? (
                      <p className="access-known-empty">
                        No known players match &ldquo;
                        {knownPlayersSearch.trim()}&rdquo;.
                      </p>
                    ) : (
                      <div className="access-known-grid">
                        {filteredKnownPlayers.map((player) => {
                          const alreadyAdded = isInCurrentTab(player);
                          const alreadyStaged = isStagedInCurrentTab(player);
                          const missingXuid =
                            (activeTab === "permissions" ||
                              activeTab === "bans") &&
                            !player.xuid;
                          const actionLabel =
                            activeTab === "allowlist" ? "Allow" : "Select";
                          return (
                            <div
                              key={player.xuid || player.name}
                              className={`access-known-card ${alreadyAdded ? "is-member" : ""}`.trim()}
                            >
                              <div className="access-known-card-info">
                                <div className="access-known-card-name-row">
                                  <span className="access-known-card-name">
                                    {player.name || "Unknown"}
                                  </span>
                                  {player.isOnline && (
                                    <span className="access-badge access-badge-success">
                                      <span
                                        className="access-badge-online-dot"
                                        aria-hidden="true"
                                      />
                                      Online
                                    </span>
                                  )}
                                </div>
                                {player.alias && (
                                  <span className="access-player-alias">
                                    {player.alias}
                                  </span>
                                )}
                                <span className="access-known-card-xuid">
                                  {player.xuid || "No XUID"}
                                </span>
                              </div>
                              {alreadyAdded ? (
                                <span className="access-badge access-badge-muted">
                                  <UserCheck size={12} aria-hidden="true" />
                                  Added
                                </span>
                              ) : alreadyStaged ? (
                                <span className="access-badge access-badge-success">
                                  Staged
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  className="action-button secondary compact"
                                  disabled={actionLoading || missingXuid}
                                  title={
                                    missingXuid
                                      ? "XUID is required for this action"
                                      : `${actionLabel} ${player.name}`
                                  }
                                  aria-label={`${actionLabel} ${player.name}`}
                                  onClick={() =>
                                    handleQuickAddKnownPlayer(player)
                                  }
                                >
                                  {actionLabel}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* Active Tab List */}
        {selectedItems.length > 0 && (
          <div
            className="access-bulk-bar"
            role="region"
            aria-label="Bulk actions"
          >
            <span className="access-bulk-count">
              {selectedItems.length} selected
            </span>
            <div className="access-bulk-actions">
              {activeTab === "permissions" ? (
                <>
                  <select
                    className="form-input access-permission-select"
                    aria-label="Bulk permission level"
                    value={bulkPermissionLevel}
                    onChange={(e) =>
                      setBulkPermissionLevel(
                        /** @type {"visitor" | "member" | "operator"} */ (
                          e.target.value
                        ),
                      )
                    }
                    disabled={actionLoading}
                  >
                    <option value="visitor">Visitor</option>
                    <option value="member">Member</option>
                    <option value="operator">Operator</option>
                  </select>
                  <button
                    type="button"
                    className="action-button primary-button compact"
                    onClick={handleBulkPermissionApply}
                    disabled={actionLoading}
                  >
                    Apply to Selected ({selectedItems.length})
                  </button>
                  <button
                    type="button"
                    className="action-button danger-button compact"
                    onClick={handleBulkRemove}
                    disabled={actionLoading}
                  >
                    <Trash2 size={14} aria-hidden="true" /> Remove Selected (
                    {selectedItems.length})
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="action-button danger-button compact"
                  onClick={handleBulkRemove}
                  disabled={actionLoading}
                >
                  <Trash2 size={14} aria-hidden="true" />{" "}
                  {activeTab === "bans"
                    ? `Unban Selected (${selectedItems.length})`
                    : `Remove Selected (${selectedItems.length})`}
                </button>
              )}
              <button
                type="button"
                className="action-button secondary compact"
                onClick={() => setSelectedKeys([])}
                disabled={actionLoading}
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {!loading && items.length > 0 && (
          <div className="access-table-filter">
            <SearchInput
              value={tableSearch}
              onChange={setTableSearch}
              placeholder={`Filter ${activeTab} by name, alias, or XUID…`}
              ariaLabel={`Filter ${activeTab}`}
            />
          </div>
        )}

        {loading ? (
          <LoadingState label={`Loading ${activeTab}…`} />
        ) : (
          <div className="table-responsive-wrapper">
            <table className="server-table responsive-card-table">
              <thead>
                <tr>
                  <th className="access-select-col">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      disabled={items.length === 0 || actionLoading}
                      aria-label="Select all entries"
                    />
                  </th>
                  <th>Name</th>
                  <th>XUID</th>
                  {activeTab === "allowlist" && <th>Ignore Player Limit</th>}
                  {activeTab === "permissions" && <th>Permission Level</th>}
                  {activeTab === "bans" && <th>Reason</th>}
                  <th className="actions-column">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.length > 0 ? (
                  items
                    .filter((item) => {
                      const needle = tableSearch.trim().toLowerCase();
                      if (!needle) return true;
                      const resolved = resolvePlayerInfo(item);
                      return (
                        (resolved.name || "").toLowerCase().includes(needle) ||
                        (resolved.alias || "").toLowerCase().includes(needle) ||
                        (resolved.xuid || "").toLowerCase().includes(needle) ||
                        (resolved.linkedUsername || "")
                          .toLowerCase()
                          .includes(needle) ||
                        (item.reason || "").toLowerCase().includes(needle)
                      );
                    })
                    .map((item) => {
                      const resolved = resolvePlayerInfo(item);
                      const rowKey = getItemKey(item);
                      const isSelected = selectedKeySet.has(rowKey);
                      return (
                        <tr key={rowKey}>
                          <td className="access-select-col" data-label="Select">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectRow(rowKey)}
                              disabled={actionLoading}
                              aria-label={`Select ${resolved.name}`}
                            />
                          </td>
                          <td data-label="Name">
                            <div className="access-player-cell">
                              <div className="access-player-name-row">
                                <span className="access-player-name">
                                  {resolved.name}
                                </span>
                                {resolved.isOnline && (
                                  <span className="access-badge access-badge-success">
                                    <span
                                      className="access-badge-online-dot"
                                      aria-hidden="true"
                                    />
                                    Online
                                  </span>
                                )}
                                {resolved.linkedUsername && (
                                  <span
                                    className="access-badge access-badge-accent"
                                    title={`Linked BSM user: @${resolved.linkedUsername}`}
                                  >
                                    <Link2 size={11} aria-hidden="true" />@
                                    {resolved.linkedUsername}
                                  </span>
                                )}
                                {resolved.notes && (
                                  <button
                                    type="button"
                                    className="access-badge access-badge-muted access-note-btn"
                                    onClick={() =>
                                      handleOpenNoteModal(resolved)
                                    }
                                    title="View player note"
                                    aria-label={`View note for ${resolved.name}`}
                                  >
                                    <FileText size={11} aria-hidden="true" />
                                    Note
                                  </button>
                                )}
                              </div>
                              {resolved.alias && (
                                <span className="access-player-alias">
                                  {resolved.alias}
                                </span>
                              )}
                            </div>
                          </td>
                          <td data-label="XUID">
                            <span className="access-xuid-text">
                              {resolved.xuid || "N/A"}
                            </span>
                          </td>

                          {activeTab === "allowlist" && (
                            <td data-label="Ignore Player Limit">
                              <ToggleSwitch
                                className="access-table-checkbox-label"
                                checked={Boolean(item.ignoresPlayerLimit)}
                                disabled={actionLoading}
                                ariaLabel={`Ignore player limit for ${resolved.name}`}
                                stateLabel={
                                  <span
                                    className={
                                      item.ignoresPlayerLimit
                                        ? "access-badge access-badge-success"
                                        : "access-xuid-text"
                                    }
                                  >
                                    {item.ignoresPlayerLimit
                                      ? "Bypasses Limit"
                                      : "Standard"}
                                  </span>
                                }
                                onChange={(checked) =>
                                  handleToggleIgnoreLimit(item, checked)
                                }
                              />
                            </td>
                          )}

                          {activeTab === "permissions" && (
                            <td data-label="Permission Level">
                              <select
                                className="form-input access-permission-select"
                                aria-label={`Permission level for ${resolved.name}`}
                                value={
                                  item.permission ||
                                  item.permission_level ||
                                  "member"
                                }
                                onChange={(e) =>
                                  handlePermissionChange(item, e.target.value)
                                }
                                disabled={actionLoading}
                              >
                                <option value="visitor">Visitor</option>
                                <option value="member">Member</option>
                                <option value="operator">Operator</option>
                              </select>
                            </td>
                          )}

                          {activeTab === "bans" && (
                            <td data-label="Reason">
                              <div>{item.reason || "-"}</div>
                              <div className="access-xuid-text">
                                {item.expires_at
                                  ? `Expires ${formatRelativeTime(item.expires_at)}`
                                  : "Permanent"}
                                {item.banned_by
                                  ? ` · by ${item.banned_by}`
                                  : ""}
                                {item.unban_schedule_id
                                  ? " · auto-unban scheduled"
                                  : ""}
                              </div>
                            </td>
                          )}

                          <td className="actions-column" data-label="Actions">
                            <div className="table-actions table-actions-right">
                              <button
                                className="action-button danger-button compact"
                                onClick={() => handleRemove(item)}
                                title={`Remove from ${activeTab}`}
                                disabled={actionLoading}
                                type="button"
                                aria-label={`Remove from ${activeTab}`}
                              >
                                <Trash2 size={14} aria-hidden="true" /> Remove
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                ) : (
                  <tr className="no-servers-row">
                    <td
                      colSpan={activeTab === "permissions" ? 4 : 5}
                      className="access-empty-cell"
                    >
                      No entries found in {activeTab}. Use the form above or
                      pick from Known Players to add one.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Online Players Modal */}
      {showPlayersModal && (
        <Modal
          title={
            <>
              <Users size={20} aria-hidden="true" /> Online Players
            </>
          }
          onClose={() => setShowPlayersModal(false)}
          closeDisabled={actionLoading}
        >
          {onlinePlayers.length === 0 ? (
            <div className="access-empty-cell">No players online.</div>
          ) : (
            <div className="access-online-list">
              {onlinePlayers.map((player) => {
                const resolved = resolvePlayerInfo(player);
                return (
                  <div
                    key={resolved.xuid || resolved.name}
                    className="access-online-row"
                  >
                    <div className="access-online-identity">
                      <span className="access-player-name">
                        {resolved.name}
                      </span>
                      {resolved.alias && (
                        <span className="access-player-alias">
                          {resolved.alias}
                        </span>
                      )}
                      {resolved.xuid && (
                        <span className="access-xuid-text">
                          {resolved.xuid}
                        </span>
                      )}
                    </div>
                    <div className="access-online-actions">
                      <button
                        type="button"
                        className="action-button secondary compact"
                        onClick={() => {
                          selectKnownPlayerForForm(resolved);
                          setShowPlayersModal(false);
                        }}
                        title={`Fill ${resolved.name} into ${activeTab} form`}
                      >
                        Use in form
                      </button>
                      <input
                        type="text"
                        placeholder="Optional reason..."
                        aria-label={`Kick reason for ${player.name}`}
                        value={kickReasons[player.name] || ""}
                        onChange={(e) =>
                          setKickReasons((prev) => ({
                            ...prev,
                            [player.name]: e.target.value,
                          }))
                        }
                        className="form-input access-kick-input"
                      />
                      <button
                        className="action-button danger-button compact"
                        onClick={() => handleKickPlayer(player.name)}
                        disabled={actionLoading}
                        type="button"
                      >
                        Kick
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Modal>
      )}

      {/* Player Note Modal */}
      {noteModalPlayer && (
        <Modal
          title={
            <>
              <FileText size={18} aria-hidden="true" /> Player Note
            </>
          }
          onClose={handleCloseNoteModal}
          closeDisabled={actionLoading}
        >
          <div className="access-note-modal-body">
            <div className="access-note-modal-identity">
              <div className="access-player-name-row">
                <span className="access-player-name">
                  {noteModalPlayer.name}
                </span>
                {noteModalPlayer.alias && (
                  <span className="access-player-alias">
                    ({noteModalPlayer.alias})
                  </span>
                )}
                {noteModalPlayer.linkedUsername && (
                  <span className="access-badge access-badge-accent">
                    <Link2 size={11} aria-hidden="true" />@
                    {noteModalPlayer.linkedUsername}
                  </span>
                )}
              </div>
              {noteModalPlayer.xuid && (
                <span className="access-xuid-text">{noteModalPlayer.xuid}</span>
              )}
            </div>

            {isEditingNote ? (
              <form
                onSubmit={handleSavePlayerNote}
                className="access-note-edit-form"
              >
                <label className="form-label" htmlFor="access-player-note-edit">
                  Administrative Note
                </label>
                <textarea
                  id="access-player-note-edit"
                  rows={4}
                  maxLength={2000}
                  className="form-input access-note-textarea"
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Enter administrative notes (leave blank to clear)..."
                  disabled={actionLoading}
                />
                <div className="access-note-modal-footer">
                  <button
                    type="button"
                    className="action-button secondary compact"
                    onClick={() => {
                      setIsEditingNote(false);
                      setNoteDraft(noteModalPlayer.notes || "");
                    }}
                    disabled={actionLoading}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="action-button primary-button compact"
                    disabled={actionLoading}
                  >
                    <Save size={14} aria-hidden="true" />{" "}
                    {actionLoading ? "Saving..." : "Save Note"}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="access-note-content">
                  {noteModalPlayer.notes}
                </div>
                <div className="access-note-modal-footer">
                  <Link
                    to="/global-players"
                    className="access-manage-link"
                    onClick={handleCloseNoteModal}
                  >
                    Manage in Global Players
                  </Link>
                  <div className="access-note-modal-actions">
                    {canEditPlayerNotes &&
                      typeof noteModalPlayer.id === "number" && (
                        <button
                          type="button"
                          className="action-button secondary compact"
                          onClick={() => {
                            setNoteDraft(noteModalPlayer.notes || "");
                            setIsEditingNote(true);
                          }}
                        >
                          <Pencil size={14} aria-hidden="true" /> Edit Note
                        </button>
                      )}
                    <button
                      type="button"
                      className="action-button primary-button compact"
                      onClick={handleCloseNoteModal}
                    >
                      Close
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};
export default AccessControl;
