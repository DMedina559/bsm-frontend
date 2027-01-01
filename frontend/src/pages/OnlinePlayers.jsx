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
  buildKickCommand,
  buildTransferCommand,
  hasControlCharacters,
} from "../utils/consoleCommand";
import { Users, ArrowRightLeft, UserMinus, Ban, Link2 } from "lucide-react";
import "../styles/players.css";
const OnlinePlayersWorkspace = () => {
  const { selectedServer, servers } = useServer();
  const { addToast } = useToast();
  const { access } = useAccess();
  const canListPlayers = access("list_players").state !== "denied";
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
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [banModalOpen, setBanModalOpen] = useState(false);
  const [selectedPlayerXuid, setSelectedPlayerXuid] = useState(null);
  const [banReason, setBanReason] = useState("");

  // Form states
  const [kickReason, setKickReason] = useState("");
  const [transferHost, setTransferHost] = useState("");
  const [transferPort, setTransferPort] = useState("19132");
  const currentServerObj = servers.find((s) => s.name === selectedServer);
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
  const handleOpenTransferModal = (playerName) => {
    setSelectedPlayer(playerName);
    setTransferHost("");
    setTransferPort("19132");
    setTransferModalOpen(true);
  };
  const closeModals = () => {
    setKickModalOpen(false);
    setTransferModalOpen(false);
    setBanModalOpen(false);
    setSelectedPlayer(null);
    setSelectedPlayerXuid(null);
    setBanReason("");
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
    setBanModalOpen(true);
  };
  const handleBanPlayer = async () => {
    if (!selectedServer || !selectedPlayer || !selectedPlayerXuid) return;
    logger.info(`[OnlinePlayers] Banning player`, {
      player: selectedPlayer,
      xuid: selectedPlayerXuid,
      server: selectedServer,
      reason: banReason,
    });

    try {
      await writeOperation("add_server_ban", {
        path: { server_name: selectedServer },
        body: {
          players: [
            {
              name: selectedPlayer,
              xuid: selectedPlayerXuid,
              reason: banReason || null,
            },
          ],
        },
      });
      addToast(`${selectedPlayer} has been banned.`, "success");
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
    if (
      hasControlCharacters(selectedPlayer) ||
      hasControlCharacters(kickReason)
    ) {
      addToast(
        "Player name and kick reason cannot contain line breaks.",
        "error",
      );
      return;
    }
    const commandToExecute = buildKickCommand(selectedPlayer, kickReason);
    if (!commandToExecute) {
      addToast("Invalid player name.", "error");
      return;
    }
    logger.info(`[OnlinePlayers] Kicking player`, {
      player: selectedPlayer,
      server: selectedServer,
      reason: kickReason,
    });

    try {
      await writeOperation("send_command", {
        path: { server_name: selectedServer },
        body: {
          command: commandToExecute,
        },
      });
      addToast(`Kick command sent for ${selectedPlayer}.`, "success");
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
  const handleTransferPlayer = async () => {
    const trimmedHost = transferHost.trim();
    if (!selectedServer || !selectedPlayer || !trimmedHost) {
      addToast("Hostname/IP is required for transfer.", "error");
      return;
    }
    const port = Number(transferPort);
    const commandToExecute = hasControlCharacters(selectedPlayer)
      ? null
      : buildTransferCommand(selectedPlayer, trimmedHost, port);
    if (!commandToExecute) {
      addToast(
        "Enter a valid hostname or IP and a port from 1 to 65535.",
        "error",
      );
      return;
    }
    logger.info(`[OnlinePlayers] Transferring player`, {
      player: selectedPlayer,
      host: trimmedHost,
      port,
      server: selectedServer,
    });

    try {
      await writeOperation("send_command", {
        path: { server_name: selectedServer },
        body: {
          command: commandToExecute,
        },
      });
      addToast(`Transfer command sent for ${selectedPlayer}.`, "success");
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
                    <button
                      className="action-button secondary compact"
                      onClick={() => handleOpenTransferModal(player.name)}
                      disabled={loadingAction}
                      type="button"
                    >
                      <ArrowRightLeft size={14} aria-hidden="true" /> Transfer
                    </button>
                    <button
                      className="action-button danger-button compact"
                      onClick={() => handleOpenKickModal(player.name)}
                      disabled={loadingAction}
                      type="button"
                    >
                      <UserMinus size={14} aria-hidden="true" /> Kick
                    </button>
                    <button
                      className="action-button danger-button compact"
                      onClick={() => handleOpenBanModal(player.name, xuid)}
                      disabled={loadingAction || !xuid}
                      title={!xuid ? "XUID required to ban" : "Ban Player"}
                      type="button"
                    >
                      <Ban size={14} aria-hidden="true" /> Ban
                    </button>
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
              Warning: This will prevent the player from joining the server.
            </div>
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
            <div className="online-modal-field">
              <label className="form-label" htmlFor="onlineplayers-field-3">
                Hostname or IP *
              </label>
              <input
                type="text"
                value={transferHost}
                onChange={(e) => setTransferHost(e.target.value)}
                className="form-input"
                placeholder="play.example.com"
                autoFocus
                id="onlineplayers-field-3"
              />
            </div>
            <div className="online-modal-field">
              <label className="form-label" htmlFor="onlineplayers-field-4">
                Port *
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
                disabled={loadingAction || !transferHost}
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
