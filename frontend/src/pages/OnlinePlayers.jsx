import { callOperation } from "../api/operations";
import { useResourceMutation } from "../app/resourceQueries";
import { queryKeys } from "../app/queryKeys";
import Modal from "../components/Modal";
import EmptyServerState from "../components/EmptyServerState";
import React, { useState } from "react";
import { useServer } from "../contexts/ServerContext";
import { useToast } from "../contexts/ToastContext";

import { logger } from "../utils/logger";
import {
  buildKickCommand,
  buildTransferCommand,
  hasControlCharacters,
} from "../utils/consoleCommand";
import { Users, ArrowRightLeft, UserMinus, Ban } from "lucide-react";
const OnlinePlayersWorkspace = () => {
  const { selectedServer, servers } = useServer();
  const { addToast } = useToast();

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
          player_name: selectedPlayer,
          xuid: selectedPlayerXuid,
          reason: banReason || null,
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
        <div
          className="status-text"
          style={{
            color: "var(--text-color-secondary)",
          }}
        >
          <Users
            size={16}
            style={{
              marginRight: "calc(5px * var(--bsm-spacing-scale))",
              verticalAlign: "middle",
            }}
          />
          {players.length} Online
        </div>
      </div>

      <div
        style={{
          background: "var(--container-background-color, #333)",
          padding: "calc(20px * var(--bsm-spacing-scale))",
          borderRadius: "8px",
          border: "1px solid var(--border-color, #555)",
        }}
      >
        {players.length === 0 ? (
          <div
            style={{
              color: "var(--text-color-secondary)",
              fontStyle: "italic",
              textAlign: "center",
              padding: "calc(20px * var(--bsm-spacing-scale))",
            }}
          >
            {currentServerObj?.players_available === false
              ? "Player data is currently unavailable."
              : "No players currently online."}
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "calc(10px * var(--bsm-spacing-scale))",
            }}
          >
            {players.map((player) => (
              <div
                key={player.xuid || player.uuid || player.name}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  background: "var(--bsm-surface-raised)",
                  padding: "calc(15px * var(--bsm-spacing-scale))",
                  borderRadius: "4px",
                  border: "1px solid var(--border-color)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "calc(15px * var(--bsm-spacing-scale))",
                  }}
                >
                  <span
                    style={{
                      fontWeight: "bold",
                      fontSize: "var(--bsm-body-size)",
                    }}
                  >
                    {player.name}
                  </span>
                  {(player.xuid || player.uuid) && (
                    <span
                      style={{
                        fontSize: "var(--bsm-small-size)",
                        color: "var(--text-color-secondary)",
                        fontFamily: "var(--bsm-mono)",
                      }}
                    >
                      XUID: {player.xuid || player.uuid}
                    </span>
                  )}
                </div>

                <div className="table-actions table-actions-right">
                  <button
                    className="action-button secondary"
                    onClick={() => handleOpenTransferModal(player.name)}
                    disabled={loadingAction}
                    type="button"
                    style={{
                      padding:
                        "calc(5px * var(--bsm-spacing-scale)) calc(12px * var(--bsm-spacing-scale))",
                      fontSize: "var(--bsm-small-size)",
                    }}
                  >
                    <ArrowRightLeft size={14} /> Transfer
                  </button>
                  <button
                    className="action-button danger-button"
                    onClick={() => handleOpenKickModal(player.name)}
                    disabled={loadingAction}
                    type="button"
                    style={{
                      padding:
                        "calc(5px * var(--bsm-spacing-scale)) calc(12px * var(--bsm-spacing-scale))",
                      fontSize: "var(--bsm-small-size)",
                    }}
                  >
                    <UserMinus size={14} /> Kick
                  </button>
                  <button
                    className="action-button danger-button"
                    onClick={() =>
                      handleOpenBanModal(
                        player.name,
                        player.xuid || player.uuid,
                      )
                    }
                    disabled={loadingAction || !(player.xuid || player.uuid)}
                    title={
                      !(player.xuid || player.uuid)
                        ? "XUID required to ban"
                        : "Ban Player"
                    }
                    type="button"
                    style={{
                      padding:
                        "calc(5px * var(--bsm-spacing-scale)) calc(12px * var(--bsm-spacing-scale))",
                      fontSize: "var(--bsm-small-size)",
                    }}
                  >
                    <Ban size={14} /> Ban
                  </button>
                </div>
              </div>
            ))}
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
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "calc(15px * var(--bsm-spacing-scale))",
              borderBottom: "1px solid var(--border-color, #555)",
              paddingBottom: "calc(10px * var(--bsm-spacing-scale))",
            }}
          ></div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "calc(15px * var(--bsm-spacing-scale))",
            }}
          >
            <div
              style={{
                background:
                  "color-mix(in srgb, var(--bsm-danger) 10%, var(--bsm-surface))",
                border: "1px solid var(--bsm-danger)",
                padding: "calc(10px * var(--bsm-spacing-scale))",
                borderRadius: "4px",
                color: "var(--bsm-danger)",
                fontSize: "var(--bsm-small-size)",
              }}
            >
              Warning: This will prevent the player from joining the server.
            </div>
            <div>
              <label
                style={{
                  display: "block",
                  marginBottom: "calc(5px * var(--bsm-spacing-scale))",
                  color: "var(--text-color)",
                }}
                htmlFor="onlineplayers-field-1"
              >
                Reason (Optional)
              </label>
              <input
                type="text"
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                className="form-input"
                placeholder="e.g. Breaking rules"
                style={{
                  width: "100%",
                  padding: "calc(8px * var(--bsm-spacing-scale))",
                  boxSizing: "border-box",
                }}
                autoFocus
                id="onlineplayers-field-1"
              />
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "calc(10px * var(--bsm-spacing-scale))",
                marginTop: "calc(10px * var(--bsm-spacing-scale))",
              }}
            >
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
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "calc(15px * var(--bsm-spacing-scale))",
              borderBottom: "1px solid var(--border-color, #555)",
              paddingBottom: "calc(10px * var(--bsm-spacing-scale))",
            }}
          ></div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "calc(15px * var(--bsm-spacing-scale))",
            }}
          >
            <div>
              <label
                style={{
                  display: "block",
                  marginBottom: "calc(5px * var(--bsm-spacing-scale))",
                  color: "var(--text-color-secondary)",
                }}
                htmlFor="onlineplayers-field-2"
              >
                Reason (Optional)
              </label>
              <input
                type="text"
                value={kickReason}
                onChange={(e) => setKickReason(e.target.value)}
                className="form-input"
                placeholder="e.g. Breaking rules"
                style={{
                  width: "100%",
                  padding: "calc(8px * var(--bsm-spacing-scale))",
                  boxSizing: "border-box",
                }}
                autoFocus
                id="onlineplayers-field-2"
              />
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "calc(10px * var(--bsm-spacing-scale))",
                marginTop: "calc(10px * var(--bsm-spacing-scale))",
              }}
            >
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
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "calc(15px * var(--bsm-spacing-scale))",
              borderBottom: "1px solid var(--border-color, #555)",
              paddingBottom: "calc(10px * var(--bsm-spacing-scale))",
            }}
          ></div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "calc(15px * var(--bsm-spacing-scale))",
            }}
          >
            <div>
              <label
                style={{
                  display: "block",
                  marginBottom: "calc(5px * var(--bsm-spacing-scale))",
                  color: "var(--text-color-secondary)",
                }}
                htmlFor="onlineplayers-field-3"
              >
                Hostname or IP *
              </label>
              <input
                type="text"
                value={transferHost}
                onChange={(e) => setTransferHost(e.target.value)}
                className="form-input"
                placeholder="play.example.com"
                style={{
                  width: "100%",
                  padding: "calc(8px * var(--bsm-spacing-scale))",
                  boxSizing: "border-box",
                }}
                autoFocus
                id="onlineplayers-field-3"
              />
            </div>
            <div>
              <label
                style={{
                  display: "block",
                  marginBottom: "calc(5px * var(--bsm-spacing-scale))",
                  color: "var(--text-color-secondary)",
                }}
                htmlFor="onlineplayers-field-4"
              >
                Port *
              </label>
              <input
                type="text"
                value={transferPort}
                onChange={(e) => setTransferPort(e.target.value)}
                className="form-input"
                style={{
                  width: "100%",
                  padding: "calc(8px * var(--bsm-spacing-scale))",
                  boxSizing: "border-box",
                }}
                id="onlineplayers-field-4"
              />
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "calc(10px * var(--bsm-spacing-scale))",
                marginTop: "calc(10px * var(--bsm-spacing-scale))",
              }}
            >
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
