import { callOperation } from "../api/operations";
import { useAccess } from "../app/useAccess";
import { useResourceMutation, useResourceQuery } from "../app/resourceQueries";
import { queryKeys } from "../app/queryKeys";
import Modal from "../components/Modal";
import EmptyServerState from "../components/EmptyServerState";
import { EmptyState } from "../components/ui";
import React, { useMemo, useState } from "react";
import { useServer } from "../contexts/ServerContext";
import { useToast } from "../contexts/ToastContext";

import { logger } from "../utils/logger";
import {
  BAN_DURATION_PRESETS,
  defaultCustomBanDateTime,
  resolveBanExpiry,
} from "../utils/banDuration";
import {
  Users,
  ArrowRightLeft,
  UserMinus,
  Ban,
  Link2,
  MessageSquare,
} from "lucide-react";
import "../styles/players.css";

const OnlinePlayersWorkspace = () => {
  const { selectedServer, servers } = useServer();
  const { addToast } = useToast();
  const { access } = useAccess();
  const canListPlayers = access("list_players").state !== "denied";
  const canKick =
    access("kick_server_players", selectedServer).state !== "denied";
  const canMessage =
    access("message_server_players", selectedServer).state !== "denied";
  const canTransfer =
    access("transfer_server_players", selectedServer).state !== "denied";
  const canBan = access("add_server_ban", selectedServer).state !== "denied";
  const canGlobalBan = access("add_global_ban").state !== "denied";

  const globalPlayersQuery = useResourceQuery("globalPlayers", undefined, {
    enabled: Boolean(selectedServer) && canListPlayers,
  });
  const directoryLookup = useMemo(() => {
    const byXuid = new Map();
    const byName = new Map();
    for (const entry of globalPlayersQuery.data ?? []) {
      if (entry.xuid) byXuid.set(String(entry.xuid).trim(), entry);
      if (entry.name) byName.set(entry.name.trim().toLowerCase(), entry);
    }
    return { byXuid, byName };
  }, [globalPlayersQuery.data]);

  // Modals state
  const [kickModalOpen, setKickModalOpen] = useState(false);
  const [messageModalOpen, setMessageModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [banModalOpen, setBanModalOpen] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [selectedPlayerXuid, setSelectedPlayerXuid] = useState(null);

  // Form states
  const [banReason, setBanReason] = useState("");
  const [banScope, setBanScope] = useState(
    /** @type {"server" | "global"} */ ("server"),
  );
  const [banDurationSeconds, setBanDurationSeconds] = useState("");
  const [banCustomExpiry, setBanCustomExpiry] = useState("");
  const [kickReason, setKickReason] = useState("");
  const [messageText, setMessageText] = useState("");
  const [messageMode, setMessageMode] = useState(
    /** @type {"tell" | "title" | "actionbar"} */ ("tell"),
  );
  const [transferTargetServer, setTransferTargetServer] = useState("");
  const [transferHost, setTransferHost] = useState("");
  const [transferPort, setTransferPort] = useState("19132");

  const currentServerObj = servers.find((s) => s.name === selectedServer);
  const otherServers = useMemo(
    () => (servers ?? []).filter((s) => s.name !== selectedServer),
    [servers, selectedServer],
  );
  const players = currentServerObj?.players || [];
  const write = useResourceMutation(
    ({ id, options }, { session }) =>
      callOperation(id, { ...options, session }),
    [queryKeys.servers(), queryKeys.access([selectedServer, "bans"])],
  );
  /** @type {typeof callOperation} */
  const writeOperation = (id, ...args) =>
    write.mutateAsync({ id, options: args[0] });

  const loadingAction = write.isPending;

  const handleOpenKickModal = (playerName) => {
    setSelectedPlayer(playerName);
    setKickReason("");
    setKickModalOpen(true);
  };
  const handleOpenMessageModal = (playerName) => {
    setSelectedPlayer(playerName);
    setMessageText("");
    setMessageMode("tell");
    setMessageModalOpen(true);
  };
  const handleOpenTransferModal = (playerName) => {
    setSelectedPlayer(playerName);
    setTransferTargetServer("");
    setTransferHost("");
    setTransferPort("19132");
    setTransferModalOpen(true);
  };
  const closeModals = () => {
    setKickModalOpen(false);
    setMessageModalOpen(false);
    setTransferModalOpen(false);
    setBanModalOpen(false);
    setSelectedPlayer(null);
    setSelectedPlayerXuid(null);
    setBanReason("");
    setBanScope("server");
    setBanDurationSeconds("");
    setBanCustomExpiry("");
    setMessageText("");
  };
  const handleOpenBanModal = (playerName, playerXuid) => {
    if (!playerXuid) {
      addToast(
        "Cannot ban player: XUID is missing. Try kicking instead.",
        "warning",
      );
      return;
    }
    setSelectedPlayer(playerName);
    setSelectedPlayerXuid(playerXuid);
    setBanReason("");
    setBanScope("server");
    setBanDurationSeconds("");
    setBanCustomExpiry("");
    setBanModalOpen(true);
  };
  const handleBanPlayer = async () => {
    if (!selectedServer || !selectedPlayer || !selectedPlayerXuid) return;
    const { fields: expiryFields, error: expiryError } = resolveBanExpiry(
      banDurationSeconds,
      banCustomExpiry,
    );
    if (expiryError) {
      addToast(expiryError, "error");
      return;
    }
    const isTemporary = Boolean(
      expiryFields.duration_seconds || expiryFields.expires_at,
    );
    const banEntry = {
      name: selectedPlayer,
      xuid: selectedPlayerXuid,
      reason: banReason.trim() || null,
      ...expiryFields,
    };
    logger.info(`[OnlinePlayers] Banning player`, {
      player: selectedPlayer,
      xuid: selectedPlayerXuid,
      server: banScope === "global" ? "GLOBAL" : selectedServer,
      reason: banReason,
      ...expiryFields,
    });

    try {
      if (banScope === "global") {
        await writeOperation("add_global_ban", {
          body: { players: [banEntry] },
        });
        addToast(
          `${selectedPlayer} has been globally banned${isTemporary ? " (auto-unban scheduled)" : ""}.`,
          "success",
        );
      } else {
        await writeOperation("add_server_ban", {
          path: { server_name: selectedServer },
          body: { players: [banEntry] },
        });
        addToast(
          `${selectedPlayer} has been banned${isTemporary ? " (auto-unban scheduled)" : ""}.`,
          "success",
        );
      }
      closeModals();
    } catch (error) {
      logger.error(`[OnlinePlayers] Failed to ban player`, {
        error,
        player: selectedPlayer,
        server: selectedServer,
      });
      addToast(error.message || `Failed to ban ${selectedPlayer}.`, "error");
    }
  };
  const handleKickPlayer = async () => {
    if (!selectedServer || !selectedPlayer) return;
    try {
      await writeOperation("kick_server_players", {
        path: { server_name: selectedServer },
        body: {
          players: [selectedPlayer],
          reason: kickReason.trim() || null,
        },
      });
      addToast(`${selectedPlayer} has been kicked.`, "success");
      closeModals();
    } catch (error) {
      logger.error(`[OnlinePlayers] Failed to kick player`, {
        error,
        player: selectedPlayer,
        server: selectedServer,
      });
      addToast(error.message || `Failed to kick ${selectedPlayer}.`, "error");
    }
  };
  const handleMessagePlayer = async () => {
    const text = messageText.trim();
    if (!selectedServer || !selectedPlayer || !text) {
      addToast("Message text is required.", "error");
      return;
    }
    try {
      await writeOperation("message_server_players", {
        path: { server_name: selectedServer },
        body: {
          players: [selectedPlayer],
          message: text,
          mode: messageMode,
        },
      });
      addToast(`Message sent to ${selectedPlayer}.`, "success");
      closeModals();
    } catch (error) {
      logger.error(`[OnlinePlayers] Failed to message player`, {
        error,
        player: selectedPlayer,
        server: selectedServer,
      });
      addToast(
        error.message || `Failed to message ${selectedPlayer}.`,
        "error",
      );
    }
  };
  const handleTransferPlayer = async () => {
    const trimmedHost = transferHost.trim();
    if (!selectedServer || !selectedPlayer) return;
    if (!transferTargetServer && !trimmedHost) {
      addToast("Select a target server or enter a hostname/IP.", "error");
      return;
    }
    const parsedPort = transferPort.trim() ? Number(transferPort) : null;
    if (
      parsedPort !== null &&
      (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535)
    ) {
      addToast("Port must be an integer from 1 to 65535.", "error");
      return;
    }

    try {
      await writeOperation("transfer_server_players", {
        path: { server_name: selectedServer },
        body: {
          players: [selectedPlayer],
          ...(transferTargetServer
            ? { target_server: transferTargetServer }
            : {}),
          ...(trimmedHost ? { host: trimmedHost } : {}),
          ...(parsedPort !== null ? { port: parsedPort } : {}),
        },
      });
      addToast(`Transfer initiated for ${selectedPlayer}.`, "success");
      closeModals();
    } catch (error) {
      logger.error(`[OnlinePlayers] Failed to transfer player`, {
        error,
        player: selectedPlayer,
        server: selectedServer,
      });
      addToast(
        error.message || `Failed to transfer ${selectedPlayer}.`,
        "error",
      );
    }
  };
  if (!selectedServer) {
    return (
      <EmptyServerState message="Please select a server from the sidebar." />
    );
  }
  return (
    <div className="container">
      <div className="header">
        <h1>Online Players: {selectedServer}</h1>
        <div className="status-badge status-badge-success">
          <Users size={14} aria-hidden="true" />
          {players.length} Online
        </div>
      </div>

      <div className="players-panel">
        {players.length === 0 ? (
          <EmptyState
            icon={<Users size={22} />}
            title={
              currentServerObj?.players_available === false
                ? "Player data is currently unavailable."
                : "No players currently online."
            }
          />
        ) : (
          <div className="online-players-list">
            {players.map((player) => {
              const xuid = player.xuid || player.uuid || "";
              const known =
                (xuid && directoryLookup.byXuid.get(String(xuid).trim())) ||
                (player.name &&
                  directoryLookup.byName.get(
                    player.name.trim().toLowerCase(),
                  )) ||
                null;
              return (
                <div key={xuid || player.name} className="online-player-row">
                  <div className="online-player-identity">
                    <div className="online-player-primary">
                      <span className="online-player-name">{player.name}</span>
                      {known?.alias && (
                        <span className="online-player-alias">
                          {known.alias}
                        </span>
                      )}
                      {known?.linked_username && (
                        <span className="online-player-linked">
                          <Link2 size={11} aria-hidden="true" />@
                          {known.linked_username}
                        </span>
                      )}
                    </div>
                    {xuid && <span className="mono-text">XUID: {xuid}</span>}
                  </div>

                  <div className="online-player-actions">
                    {canMessage && (
                      <button
                        className="action-button secondary compact"
                        onClick={() => handleOpenMessageModal(player.name)}
                        disabled={loadingAction}
                        type="button"
                      >
                        <MessageSquare size={14} aria-hidden="true" /> Message
                      </button>
                    )}
                    {canTransfer && (
                      <button
                        className="action-button secondary compact"
                        onClick={() => handleOpenTransferModal(player.name)}
                        disabled={loadingAction}
                        type="button"
                      >
                        <ArrowRightLeft size={14} aria-hidden="true" /> Transfer
                      </button>
                    )}
                    {canKick && (
                      <button
                        className="action-button danger-button compact"
                        onClick={() => handleOpenKickModal(player.name)}
                        disabled={loadingAction}
                        type="button"
                      >
                        <UserMinus size={14} aria-hidden="true" /> Kick
                      </button>
                    )}
                    {(canBan || canGlobalBan) && (
                      <button
                        className="action-button danger-button compact"
                        onClick={() => handleOpenBanModal(player.name, xuid)}
                        disabled={loadingAction || !xuid}
                        title={!xuid ? "XUID required to ban" : "Ban Player"}
                        type="button"
                      >
                        <Ban size={14} aria-hidden="true" /> Ban
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Ban Modal */}
      {banModalOpen && (
        <Modal
          title={<>Ban {selectedPlayer}</>}
          onClose={closeModals}
          closeDisabled={loadingAction}
        >
          <div className="online-modal-body">
            <div className="online-modal-warning">
              {banScope === "global"
                ? "Warning: A global ban prevents this player from joining every server in your fleet."
                : "Warning: This will prevent the player from joining this server."}
            </div>
            {canBan && canGlobalBan && (
              <div className="online-modal-field">
                <label className="form-label" htmlFor="onlineplayers-ban-scope">
                  Scope
                </label>
                <select
                  id="onlineplayers-ban-scope"
                  className="form-input"
                  value={banScope}
                  onChange={(e) =>
                    setBanScope(
                      /** @type {"server" | "global"} */ (e.target.value),
                    )
                  }
                >
                  <option value="server">This server ({selectedServer})</option>
                  <option value="global">Global (all servers)</option>
                </select>
              </div>
            )}
            <div className="online-modal-field">
              <label
                className="form-label"
                htmlFor="onlineplayers-ban-duration"
              >
                Duration (Temporary bans auto-schedule an unban)
              </label>
              <select
                id="onlineplayers-ban-duration"
                className="form-input"
                value={banDurationSeconds}
                onChange={(e) => {
                  const next = e.target.value;
                  setBanDurationSeconds(next);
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
            {banDurationSeconds === "custom" && (
              <div className="online-modal-field">
                <label
                  className="form-label"
                  htmlFor="onlineplayers-ban-custom-expiry"
                >
                  Unban Date &amp; Time *
                </label>
                <input
                  id="onlineplayers-ban-custom-expiry"
                  type="datetime-local"
                  className="form-input"
                  value={banCustomExpiry}
                  onChange={(e) => setBanCustomExpiry(e.target.value)}
                  required
                />
              </div>
            )}
            <div className="online-modal-field">
              <label className="form-label" htmlFor="onlineplayers-field-1">
                Reason (Optional)
              </label>
              <input
                type="text"
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                className="form-input"
                placeholder="e.g. Breaking rules"
                autoFocus
                id="onlineplayers-field-1"
              />
            </div>
            <div className="modal-actions">
              <button
                className="action-button secondary"
                onClick={closeModals}
                type="button"
              >
                Cancel
              </button>
              <button
                className="action-button danger-button"
                onClick={handleBanPlayer}
                disabled={loadingAction}
                type="button"
              >
                Confirm Ban
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Message Modal */}
      {messageModalOpen && (
        <Modal
          title={<>Message {selectedPlayer}</>}
          onClose={closeModals}
          closeDisabled={loadingAction}
        >
          <div className="online-modal-body">
            <div className="online-modal-field">
              <label className="form-label" htmlFor="onlineplayers-msg-mode">
                Delivery Mode
              </label>
              <select
                id="onlineplayers-msg-mode"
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
                <option value="actionbar">Action Bar (/title actionbar)</option>
              </select>
            </div>
            <div className="online-modal-field">
              <label className="form-label" htmlFor="onlineplayers-msg-text">
                Message *
              </label>
              <input
                id="onlineplayers-msg-text"
                type="text"
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                className="form-input"
                placeholder="e.g. Server restarting in 5 minutes"
                autoFocus
              />
            </div>
            <div className="modal-actions">
              <button
                className="action-button secondary"
                onClick={closeModals}
                type="button"
              >
                Cancel
              </button>
              <button
                className="action-button primary-button"
                onClick={handleMessagePlayer}
                disabled={loadingAction || !messageText.trim()}
                type="button"
              >
                Send Message
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Kick Modal */}
      {kickModalOpen && (
        <Modal
          title={<>Kick {selectedPlayer}</>}
          onClose={closeModals}
          closeDisabled={loadingAction}
        >
          <div className="online-modal-body">
            <div className="online-modal-field">
              <label className="form-label" htmlFor="onlineplayers-field-2">
                Reason (Optional)
              </label>
              <input
                type="text"
                value={kickReason}
                onChange={(e) => setKickReason(e.target.value)}
                className="form-input"
                placeholder="e.g. Breaking rules"
                autoFocus
                id="onlineplayers-field-2"
              />
            </div>
            <div className="modal-actions">
              <button
                className="action-button secondary"
                onClick={closeModals}
                type="button"
              >
                Cancel
              </button>
              <button
                className="action-button danger-button"
                onClick={handleKickPlayer}
                disabled={loadingAction}
                type="button"
              >
                Confirm Kick
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Transfer Modal */}
      {transferModalOpen && (
        <Modal
          title={<>Transfer {selectedPlayer}</>}
          onClose={closeModals}
          closeDisabled={loadingAction}
        >
          <div className="online-modal-body">
            {otherServers.length > 0 && (
              <div className="online-modal-field">
                <label
                  className="form-label"
                  htmlFor="onlineplayers-transfer-server"
                >
                  Target Fleet Server (Optional)
                </label>
                <select
                  id="onlineplayers-transfer-server"
                  className="form-input"
                  value={transferTargetServer}
                  onChange={(e) => setTransferTargetServer(e.target.value)}
                >
                  <option value="">Custom host &amp; port</option>
                  {otherServers.map((srv) => (
                    <option key={srv.name} value={srv.name}>
                      {srv.name} ({srv.running ? "Running" : "Stopped"})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="online-modal-field">
              <label className="form-label" htmlFor="onlineplayers-field-3">
                Hostname or IP{" "}
                {transferTargetServer ? "(Optional override)" : "*"}
              </label>
              <input
                type="text"
                value={transferHost}
                onChange={(e) => setTransferHost(e.target.value)}
                className="form-input"
                placeholder="play.example.com"
                autoFocus={!transferTargetServer}
                id="onlineplayers-field-3"
              />
            </div>
            <div className="online-modal-field">
              <label className="form-label" htmlFor="onlineplayers-field-4">
                Port{" "}
                {transferTargetServer ? "(Auto from server.properties)" : "*"}
              </label>
              <input
                type="text"
                value={transferPort}
                onChange={(e) => setTransferPort(e.target.value)}
                className="form-input"
                id="onlineplayers-field-4"
              />
            </div>
            <div className="modal-actions">
              <button
                className="action-button secondary"
                onClick={closeModals}
                type="button"
              >
                Cancel
              </button>
              <button
                className="action-button start-button"
                onClick={handleTransferPlayer}
                disabled={
                  loadingAction ||
                  (!transferHost.trim() && !transferTargetServer)
                }
                type="button"
              >
                Confirm Transfer
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
export default function OnlinePlayers() {
  const { selectedServer } = useServer();
  return <OnlinePlayersWorkspace key={selectedServer ?? ""} />;
}
