import { callOperation } from "../api/operations";
import { queryKeys } from "../app/queryKeys";
import { useAccess } from "../app/useAccess";
import { useResourceQuery, useResourceMutation } from "../app/resourceQueries";
import Modal from "../components/Modal";
import QueryStatus from "../components/QueryStatus";
import TaskOutcome from "../components/TaskOutcome";
import { useDialog } from "../contexts/DialogContext";
import { useServer } from "../contexts/ServerContext";
import { useToast } from "../contexts/ToastContext";
import { isValidXuid, XUID_ERROR_MESSAGE } from "../utils/xuid";
import {
  PLAYER_JSON_KINDS,
  exportPlayersJson,
  parsePlayersImportJson,
} from "../utils/playerJsonTransfer";
import React, { useMemo, useRef, useState } from "react";
import {
  Download,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Scan,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import "./GlobalPlayers.css";

const normalizeName = (value) => (value || "").trim().toLowerCase();

const GlobalPlayers = () => {
  const { confirmAction } = useDialog();
  const { access } = useAccess();
  const { servers } = useServer();
  const { addToast } = useToast();

  const canScanPlayers = access("scan_players").state !== "denied";
  const canAddPlayers = access("add_players").state !== "denied";
  const canEditPlayers = access("update_player").state !== "denied";
  const canRemovePlayers = access("remove_players").state !== "denied";
  const hasRowActions = canEditPlayers || canRemovePlayers;

  const resourceQuery = useResourceQuery("globalPlayers");
  const players = useMemo(() => resourceQuery.data ?? [], [resourceQuery.data]);
  const initialLoading = resourceQuery.isPending;
  const loading = resourceQuery.isFetching;

  // Single-entry add form state
  const [playerName, setPlayerName] = useState("");
  const [playerXuid, setPlayerXuid] = useState("");
  const nameInputRef = useRef(null);
  const importInputRef = useRef(null);

  // Edit player modal state
  const [editingPlayer, setEditingPlayer] = useState(
    /** @type {{name: string, xuid: string} | null} */ (null),
  );
  const [editName, setEditName] = useState("");
  const [editXuid, setEditXuid] = useState("");
  const [editError, setEditError] = useState("");

  // Staged batch additions state
  const [stagedEntries, setStagedEntries] = useState(
    /** @type {Array<{xuid: string, name: string}>} */ ([]),
  );

  // Multi-select bulk removal state
  const [selectedXuids, setSelectedXuids] = useState(
    /** @type {string[]} */ ([]),
  );

  // Search filter state
  const [searchQuery, setSearchQuery] = useState("");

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
    (variables) => variables?.id === "update_player",
  );
  const actionLoading = write.isPending;

  const existingByXuid = useMemo(() => {
    const map = new Map();
    for (const player of players) {
      if (player.xuid) {
        map.set(String(player.xuid).trim(), player);
      }
    }
    return map;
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
      const onlineServers =
        (xuid && onlineIndex.byXuid.get(xuid)) ||
        (name && onlineIndex.byName.get(normalizeName(name))) ||
        [];
      return {
        ...player,
        name,
        xuid,
        onlineServers,
        isOnline: onlineServers.length > 0,
      };
    });

    list.sort((a, b) => {
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      return (a.name || a.xuid).localeCompare(b.name || b.xuid);
    });

    return list;
  }, [players, onlineIndex]);

  const filteredPlayers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return enrichedPlayers;
    return enrichedPlayers.filter(
      (player) =>
        player.name.toLowerCase().includes(query) ||
        player.xuid.toLowerCase().includes(query),
    );
  }, [enrichedPlayers, searchQuery]);

  const visibleXuids = useMemo(
    () => filteredPlayers.map((player) => player.xuid).filter(Boolean),
    [filteredPlayers],
  );
  const selectedXuidSet = useMemo(
    () => new Set(selectedXuids),
    [selectedXuids],
  );
  const selectedPlayers = useMemo(
    () => enrichedPlayers.filter((player) => selectedXuidSet.has(player.xuid)),
    [enrichedPlayers, selectedXuidSet],
  );
  const allVisibleSelected =
    visibleXuids.length > 0 &&
    visibleXuids.every((xuid) => selectedXuidSet.has(xuid));

  const toggleSelectRow = (xuid) => {
    if (!xuid) return;
    setSelectedXuids((prev) =>
      prev.includes(xuid) ? prev.filter((id) => id !== xuid) : [...prev, xuid],
    );
  };

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleXuids);
      setSelectedXuids((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedXuids((prev) =>
        Array.from(new Set([...prev, ...visibleXuids])),
      );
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
        if (!name || !xuid) continue;
        const existingIndex = next.findIndex((item) => item.xuid === xuid);
        if (existingIndex >= 0) {
          next[existingIndex] = { name, xuid };
        } else {
          next.push({ name, xuid });
        }
      }
      return next;
    });
  };

  const handleStageSingle = (e) => {
    e.preventDefault();
    const trimmedName = playerName.trim();
    const trimmedXuid = playerXuid.trim();
    if (!trimmedName || !trimmedXuid) return;
    if (!isValidXuid(trimmedXuid)) {
      addToast(XUID_ERROR_MESSAGE, "error");
      return;
    }

    stagePlayers([{ name: trimmedName, xuid: trimmedXuid }]);
    setPlayerName("");
    setPlayerXuid("");
  };

  const handleRemoveStaged = (xuid) => {
    setStagedEntries((prev) => prev.filter((item) => item.xuid !== xuid));
  };

  const handleSaveStaged = async () => {
    if (stagedEntries.length === 0) return;

    try {
      const response = await writeOperation("add_players", {
        body: {
          players: stagedEntries.map((entry) => ({
            name: entry.name,
            xuid: entry.xuid,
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
    setEditingPlayer({ name: player.name || "", xuid: player.xuid || "" });
    setEditName(player.name || "");
    setEditXuid(player.xuid || "");
    setEditError("");
  };

  const handleCloseEditModal = () => {
    if (updateLoading) return;
    setEditingPlayer(null);
    setEditName("");
    setEditXuid("");
    setEditError("");
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingPlayer) return;
    const trimmedName = editName.trim();
    const trimmedXuid = editXuid.trim();
    if (!trimmedName) {
      setEditError("Gamertag is required.");
      return;
    }
    if (!isValidXuid(trimmedXuid)) {
      setEditError(XUID_ERROR_MESSAGE);
      return;
    }

    setEditError("");
    try {
      const response = await writeOperation("update_player", {
        path: { xuid: editingPlayer.xuid },
        body: {
          name: trimmedName,
          xuid: trimmedXuid,
        },
      });
      addToast(
        response?.message || `Updated player ${trimmedName}.`,
        "success",
      );
      setEditingPlayer(null);
      setEditName("");
      setEditXuid("");
    } catch (error) {
      const message = error.message || "Failed to update player.";
      setEditError(message);
      addToast(message, "error");
    }
  };

  const handleRemovePlayer = async (player) => {
    if (!player?.xuid) return;
    const label = player.name || player.xuid;
    if (
      !(await confirmAction({
        title: "Remove player",
        message: `Remove ${label} (${player.xuid}) from the global player database?`,
        confirmLabel: "Remove player",
        variant: "danger",
      }))
    ) {
      return;
    }

    try {
      const response = await writeOperation("remove_players", {
        body: { players: [player.xuid] },
      });
      reportBatchResult(response, `Removed ${label} from global database.`);
      setSelectedXuids((prev) => prev.filter((id) => id !== player.xuid));
    } catch (error) {
      addToast(error.message || "Failed to remove player.", "error");
    }
  };

  const handleBulkRemove = async () => {
    if (selectedPlayers.length === 0) return;
    const xuids = selectedPlayers.map((player) => player.xuid).filter(Boolean);
    if (xuids.length === 0) return;
    if (
      !(await confirmAction({
        title: "Remove selected players",
        message: `Remove ${xuids.length} selected player(s) from the global player database?`,
        confirmLabel: `Remove ${xuids.length}`,
        variant: "danger",
      }))
    ) {
      return;
    }

    try {
      const response = await writeOperation("remove_players", {
        body: { players: xuids },
      });
      reportBatchResult(
        response,
        `Removed ${xuids.length} player(s) from global database.`,
      );
      setSelectedXuids([]);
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

      const existingKeys = new Set(stagedEntries.map((item) => item.xuid));
      let addedCount = 0;
      let updatedCount = 0;
      for (const entry of valid) {
        if (existingKeys.has(entry.xuid)) {
          updatedCount += 1;
        } else {
          existingKeys.add(entry.xuid);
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

  return (
    <div className="container global-players-page">
      <QueryStatus query={resourceQuery} />
      <TaskOutcome result={write.data} error={write.error?.data?.error} />
      <div className="header">
        <h1>Global Player Database</h1>
        <div className="header-actions">
          {canAddPlayers && (
            <>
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

      <div className="global-players-panel">
        {canAddPlayers && (
          <>
            {/* Add Form matching Access Control */}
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
                  XUID
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={20}
                  className="form-input"
                  value={playerXuid}
                  onChange={(e) => setPlayerXuid(e.target.value)}
                  placeholder="Enter XUID..."
                  required
                  id="globalplayers-xuid"
                />
              </div>

              <button
                type="submit"
                className="action-button primary-button global-players-submit-btn"
                disabled={
                  loading ||
                  actionLoading ||
                  !playerName.trim() ||
                  !playerXuid.trim()
                }
              >
                <Plus size={16} aria-hidden="true" /> Add
              </button>
            </form>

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
                    const existing = existingByXuid.get(entry.xuid);
                    const isRename = existing && existing.name !== entry.name;
                    const isUnchanged =
                      existing && existing.name === entry.name;
                    return (
                      <li
                        key={entry.xuid}
                        className="global-players-staged-item"
                      >
                        <span>
                          <strong>{entry.name}</strong>
                          <span className="global-players-staged-item-meta">
                            {" "}
                            · {entry.xuid}
                          </span>
                        </span>
                        {isRename && (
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
                          onClick={() => handleRemoveStaged(entry.xuid)}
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

        {/* Search & Count Toolbar */}
        <div className="global-players-toolbar">
          <div className="global-players-search-box">
            <Search
              size={14}
              className="global-players-search-icon"
              aria-hidden="true"
            />
            <input
              type="text"
              className="form-input global-players-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search players by gamertag or XUID…"
              aria-label="Filter global players"
            />
            {searchQuery && (
              <button
                type="button"
                className="global-players-search-clear"
                onClick={() => setSearchQuery("")}
                aria-label="Clear player search"
                title="Clear search"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
          <span className="global-players-count-pill">
            Showing {filteredPlayers.length} of {players.length}
          </span>
        </div>

        {/* Bulk Actions Bar */}
        {canRemovePlayers && selectedPlayers.length > 0 && (
          <div
            className="global-players-bulk-bar"
            role="region"
            aria-label="Bulk actions"
          >
            <span className="global-players-bulk-count">
              {selectedPlayers.length} selected
            </span>
            <div className="global-players-bulk-actions">
              <button
                type="button"
                className="action-button danger-button compact"
                onClick={handleBulkRemove}
                disabled={actionLoading}
              >
                <Trash2 size={14} aria-hidden="true" /> Remove Selected (
                {selectedPlayers.length})
              </button>
              <button
                type="button"
                className="action-button secondary compact"
                onClick={() => setSelectedXuids([])}
                disabled={actionLoading}
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Player List */}
        {initialLoading ? (
          <div className="global-players-loading-state">
            <div className="spinner" aria-hidden="true" />
            <p role="status">Loading players…</p>
          </div>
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
                        disabled={visibleXuids.length === 0 || actionLoading}
                        aria-label="Select all players"
                      />
                    </th>
                  )}
                  <th>Name</th>
                  <th>XUID</th>
                  {hasRowActions && <th className="actions-column">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filteredPlayers.length > 0 ? (
                  filteredPlayers.map((player) => {
                    const isSelected = selectedXuidSet.has(player.xuid);
                    return (
                      <tr key={player.xuid || player.uuid || player.name}>
                        {canRemovePlayers && (
                          <td
                            className="global-players-select-col"
                            data-label="Select"
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectRow(player.xuid)}
                              disabled={!player.xuid || actionLoading}
                              aria-label={`Select ${player.name || player.xuid}`}
                            />
                          </td>
                        )}
                        <td data-label="Name">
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
                                  Online
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td data-label="XUID">
                          <span className="global-players-xuid-text">
                            {player.xuid || "N/A"}
                          </span>
                        </td>
                        {hasRowActions && (
                          <td className="actions-column" data-label="Actions">
                            <div className="table-actions table-actions-right">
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
                                  disabled={!player.xuid || actionLoading}
                                  title={`Remove ${player.name || player.xuid}`}
                                  aria-label={`Remove ${player.name || player.xuid}`}
                                >
                                  <Trash2 size={14} aria-hidden="true" /> Remove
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
                      colSpan={
                        2 + (canRemovePlayers ? 1 : 0) + (hasRowActions ? 1 : 0)
                      }
                      className="global-players-empty-cell"
                    >
                      {searchQuery.trim()
                        ? `No players match "${searchQuery.trim()}".`
                        : "No players found in database. Scan logs or add manually."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        isOpen={Boolean(editingPlayer)}
        onClose={handleCloseEditModal}
        title="Edit Player"
        closeDisabled={updateLoading}
      >
        <form onSubmit={handleSaveEdit} className="global-players-edit-form">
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
              XUID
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
              placeholder="Enter XUID..."
              required
              id="globalplayers-edit-xuid"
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
              disabled={updateLoading || !editName.trim() || !editXuid.trim()}
            >
              <Save size={14} aria-hidden="true" />{" "}
              {updateLoading ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default GlobalPlayers;
