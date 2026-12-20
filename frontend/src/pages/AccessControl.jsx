import { callOperation } from "../api/operations";
import { queryKeys } from "../app/queryKeys";
import QueryStatus from "../components/QueryStatus";
import { useResourceQuery, useResourceMutation } from "../app/resourceQueries";
import Modal from "../components/Modal";
import EmptyServerState from "../components/EmptyServerState";
import { useDialog } from "../contexts/DialogContext";
import React, { useEffect, useState } from "react";
import { ArrowRight, Plus, RefreshCw, Scan, Trash2, Users } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useServer } from "../contexts/ServerContext";
import { useToast } from "../contexts/ToastContext";

import { logger } from "../utils/logger";
import {
  buildKickCommand,
  hasControlCharacters,
} from "../utils/consoleCommand";
const AccessControl = () => {
  const { confirmAction } = useDialog();
  const { selectedServer } = useServer();
  const [activeTab, setActiveTab] = useState("allowlist");
  const resourceQuery = useResourceQuery(
    "access",
    [selectedServer, activeTab],
    { enabled: Boolean(selectedServer) },
  );
  const items = resourceQuery.data ?? [];
  const loading = resourceQuery.isFetching;

  // Add Form State
  const [playerName, setPlayerName] = useState("");
  const [playerXuid, setPlayerXuid] = useState(""); // New state for XUID
  const [permissionLevel, setPermissionLevel] = useState(
    /** @type {"visitor" | "member" | "operator"} */ ("member"),
  );
  const [ignoresPlayerLimit, setIgnoresPlayerLimit] = useState(false);
  const [banReason, setBanReason] = useState("");

  // Online Players Modal State
  const [showPlayersModal, setShowPlayersModal] = useState(false);
  const [kickReasons, setKickReasons] = useState({});
  const { servers } = useServer();
  const { addToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const setupFlow = location.state?.setupFlow;
  useEffect(() => {
    if (location.state?.tab) {
      setActiveTab(location.state.tab);
    }
  }, [location.state]);
  const write = useResourceMutation(
    ({ id, options }, { session }) =>
      callOperation(id, { ...options, session }),
    [queryKeys.access([selectedServer, activeTab]), queryKeys.globalPlayers()],
  );
  /** @type {typeof callOperation} */
  const writeOperation = (id, ...args) =>
    write.mutateAsync({ id, options: args[0] });

  const actionLoading = write.isPending;

  const fetchItems = async () => {
    const result = await resourceQuery.refetch();
    if (result.error) addToast(result.error.message, "error");
    return result.isSuccess;
  };
  const handleNextStep = () => {
    // In setup flow, permissions usually follows allowlist, then bans, then config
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
  const handleAdd = async (e) => {
    e.preventDefault();
    if (!selectedServer || !playerName) return;
    if ((activeTab === "permissions" || activeTab === "bans") && !playerXuid) {
      addToast("XUID is required.", "error");
      return;
    }

    try {
      if (activeTab === "allowlist") {
        await writeOperation("add_allowlist_players", {
          path: { server_name: selectedServer },
          body: {
            players: [playerName],
            ignoresPlayerLimit: ignoresPlayerLimit,
          },
        });
      } else if (activeTab === "bans") {
        await writeOperation("add_server_ban", {
          path: { server_name: selectedServer },
          body: {
            player_name: playerName,
            xuid: playerXuid,
            reason: banReason || null,
          },
        });
      } else {
        await writeOperation("set_permissions", {
          path: { server_name: selectedServer },
          body: {
            // Permission endpoint expects a list of objects
            permissions: [
              {
                xuid: playerXuid,
                name: playerName,
                permission_level: permissionLevel,
              },
            ],
          },
        });
      }
      addToast(`${playerName} added/updated in ${activeTab}.`, "success");
      setPlayerName("");
      setPlayerXuid("");
      setBanReason("");
      setIgnoresPlayerLimit(false);
    } catch (error) {
      addToast(error.message || "Failed to add item.", "error");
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
    const name =
      item.name || item.player_name || item.xuid || item.uuid || "Unknown";
    if (!(await confirmAction(`Remove ${name} from ${activeTab}?`))) return;

    try {
      if (activeTab === "allowlist") {
        await writeOperation("remove_allowlist_players", {
          path: { server_name: selectedServer },
          body: {
            players: [item.name || item.xuid],
          },
        });
        addToast("Player removed from allowlist.", "success");
      } else if (activeTab === "bans") {
        await writeOperation("remove_server_ban", {
          path: { server_name: selectedServer },
          body: {
            xuid: item.xuid || item.uuid,
          },
        });
        addToast("Player removed from ban list.", "success");
      } else {
        addToast(
          "To remove permission, please set level to 'Member' (Default).",
          "info",
        );
      }
    } catch (error) {
      addToast(error.message || "Failed to remove item.", "error");
    }
  };
  const handlePermissionChange = async (item, newLevel) => {
    if (!selectedServer) return;

    try {
      await writeOperation("set_permissions", {
        path: { server_name: selectedServer },
        body: {
          permissions: [
            {
              xuid: item.xuid,
              name: item.name,
              permission_level: newLevel,
            },
          ],
        },
      });
      addToast(`Updated permission for ${item.name} to ${newLevel}`, "success");
    } catch (error) {
      addToast(error.message || "Failed to update permission.", "error");
      fetchItems(); // Revert on error
    }
  };
  const handleScanPlayers = async () => {
    try {
      await writeOperation("scan_players");
      addToast("Player scan initiated. Logs are being processed.", "success");
      // Optionally refresh, though scan is async and updates global DB, might not affect local list immediately
    } catch (error) {
      addToast(error.message || "Failed to scan players.", "error");
    }
  };

  // New helper to handle refresh with user feedback
  const handleRefresh = async () => {
    addToast(`Refreshing ${activeTab}...`, "info");
    const success = await fetchItems();
    if (success) {
      addToast(`${activeTab} refreshed.`, "success");
    }
  };
  if (!selectedServer) {
    return <EmptyServerState message="Please select a server." />;
  }
  return (
    <div className="container">
      <QueryStatus query={resourceQuery} />
      <div className="header">
        <h1>Access Control: {selectedServer}</h1>
        <div
          style={{
            display: "flex",
            gap: "calc(10px * var(--bsm-spacing-scale))",
          }}
        >
          {!setupFlow && (
            <>
              <button
                className="action-button secondary"
                onClick={() => setShowPlayersModal(true)}
                disabled={actionLoading}
                title="View and kick online players"
                style={{
                  padding:
                    "calc(4px * var(--bsm-spacing-scale)) calc(8px * var(--bsm-spacing-scale))",
                  fontSize: "var(--bsm-small-size)",
                  display: "flex",
                  alignItems: "center",
                  gap: "calc(5px * var(--bsm-spacing-scale))",
                }}
                type="button"
              >
                <Users size={14} /> Online
              </button>
              <button
                className="action-button secondary"
                onClick={handleScanPlayers}
                disabled={actionLoading}
                title="Scan server logs for player history"
                style={{
                  padding:
                    "calc(4px * var(--bsm-spacing-scale)) calc(8px * var(--bsm-spacing-scale))",
                  fontSize: "var(--bsm-small-size)",
                  display: "flex",
                  alignItems: "center",
                  gap: "calc(5px * var(--bsm-spacing-scale))",
                }}
                type="button"
              >
                <Scan size={14} /> Scan
              </button>
              <button
                className="action-button secondary"
                onClick={handleRefresh}
                disabled={loading || actionLoading}
                title="Reload current list"
                style={{
                  padding:
                    "calc(4px * var(--bsm-spacing-scale)) calc(8px * var(--bsm-spacing-scale))",
                  fontSize: "var(--bsm-small-size)",
                  display: "flex",
                  alignItems: "center",
                  gap: "calc(5px * var(--bsm-spacing-scale))",
                }}
                type="button"
              >
                <RefreshCw size={14} className={loading ? "spin" : ""} />{" "}
                Refresh
              </button>
            </>
          )}
          {setupFlow && (
            <button
              className="action-button"
              onClick={handleNextStep}
              type="button"
            >
              Next Step{" "}
              <ArrowRight
                size={16}
                style={{
                  marginLeft: "calc(5px * var(--bsm-spacing-scale))",
                }}
              />
            </button>
          )}
        </div>
      </div>

      {setupFlow && (
        <div
          className="message-box message-info"
          style={{
            marginBottom: "calc(20px * var(--bsm-spacing-scale))",
          }}
        >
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

      <div
        className="tab-content"
        style={{
          background: "var(--input-background-color)",
          padding: "calc(20px * var(--bsm-spacing-scale))",
          borderRadius: "0 0 5px 5px",
          border: "1px solid var(--border-color)",
          borderTop: "none",
        }}
      >
        {/* Add Form */}
        <form
          onSubmit={handleAdd}
          className="form-group"
          style={{
            display: "flex",
            gap: "calc(10px * var(--bsm-spacing-scale))",
            alignItems: "flex-end",
            marginBottom: "calc(20px * var(--bsm-spacing-scale))",
            flexWrap: "wrap",
            background: "var(--bsm-surface-raised)",
            padding: "calc(15px * var(--bsm-spacing-scale))",
            borderRadius: "5px",
          }}
        >
          <div
            style={{
              flexGrow: 1,
              minWidth: "200px",
            }}
          >
            <label
              className="form-label"
              style={{
                display: "block",
                marginBottom: "calc(5px * var(--bsm-spacing-scale))",
              }}
              htmlFor="accesscontrol-field-1"
            >
              Player Name (Gamertag)
            </label>
            <input
              type="text"
              className="form-input"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              required
              style={{
                width: "100%",
              }}
              placeholder={
                activeTab === "allowlist"
                  ? "Enter Gamertag to allow..."
                  : activeTab === "bans"
                    ? "Enter Gamertag to ban..."
                    : "Enter Gamertag..."
              }
              id="accesscontrol-field-1"
            />
          </div>

          {(activeTab === "permissions" || activeTab === "bans") && (
            <div
              style={{
                flexGrow: 1,
                minWidth: "150px",
              }}
            >
              <label
                className="form-label"
                style={{
                  display: "block",
                  marginBottom: "calc(5px * var(--bsm-spacing-scale))",
                }}
                htmlFor="accesscontrol-field-2"
              >
                XUID
              </label>
              <input
                type="text"
                className="form-input"
                value={playerXuid}
                onChange={(e) => setPlayerXuid(e.target.value)}
                required
                style={{
                  width: "100%",
                }}
                placeholder="Enter XUID..."
                id="accesscontrol-field-2"
              />
            </div>
          )}

          {activeTab === "bans" && (
            <div
              style={{
                flexGrow: 1,
                minWidth: "150px",
              }}
            >
              <label
                className="form-label"
                style={{
                  display: "block",
                  marginBottom: "calc(5px * var(--bsm-spacing-scale))",
                }}
                htmlFor="accesscontrol-field-3"
              >
                Reason (Optional)
              </label>
              <input
                type="text"
                className="form-input"
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                style={{
                  width: "100%",
                }}
                placeholder="Enter ban reason..."
                id="accesscontrol-field-3"
              />
            </div>
          )}
          {activeTab === "permissions" && (
            <div
              style={{
                minWidth: "150px",
              }}
            >
              <label
                className="form-label"
                style={{
                  display: "block",
                  marginBottom: "calc(5px * var(--bsm-spacing-scale))",
                }}
                htmlFor="accesscontrol-field-4"
              >
                Permission Level
              </label>
              <select
                className="form-input"
                value={permissionLevel}
                onChange={(e) => setPermissionLevel(e.target.value)}
                style={{
                  width: "100%",
                }}
                id="accesscontrol-field-4"
              >
                <option value="visitor">Visitor</option>
                <option value="member">Member</option>
                <option value="operator">Operator</option>
              </select>
            </div>
          )}

          {activeTab === "allowlist" && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                marginBottom: "calc(10px * var(--bsm-spacing-scale))",
                minWidth: "150px",
              }}
            >
              <label
                className="checkbox-container"
                style={{
                  display: "flex",
                  alignItems: "center",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={ignoresPlayerLimit}
                  onChange={(e) => setIgnoresPlayerLimit(e.target.checked)}
                  style={{
                    marginRight: "calc(10px * var(--bsm-spacing-scale))",
                  }}
                />
                <span
                  style={{
                    fontSize: "var(--bsm-small-size)",
                  }}
                >
                  Ignore Player Limit
                </span>
              </label>
            </div>
          )}

          <button
            type="submit"
            className="action-button"
            disabled={loading || actionLoading || !playerName}
            style={{
              height: "var(--bsm-control-height)",
            }}
          >
            <Plus
              size={16}
              style={{
                marginRight: "calc(5px * var(--bsm-spacing-scale))",
              }}
            />{" "}
            Add
          </button>
        </form>

        {/* List */}
        {loading ? (
          <div
            style={{
              padding: "calc(40px * var(--bsm-spacing-scale))",
              textAlign: "center",
              color: "var(--text-color-secondary)",
            }}
          >
            <div className="spinner"></div> Loading {activeTab}...
          </div>
        ) : (
          <div className="table-responsive-wrapper">
            <table
              className="server-table"
              style={{
                width: "100%",
              }}
            >
              <thead>
                <tr>
                  <th>Name</th>
                  {(activeTab === "permissions" || activeTab === "bans") && (
                    <th>XUID</th>
                  )}
                  {activeTab === "allowlist" && <th>Attributes</th>}
                  {activeTab === "permissions" && <th>Permission Level</th>}
                  {activeTab === "bans" && <th>Reason</th>}
                  {(activeTab === "allowlist" || activeTab === "bans") && (
                    <th className="actions-column">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {items && items.length > 0 ? (
                  items.map((item) => (
                    <tr
                      key={
                        item.xuid ?? item.uuid ?? item.name ?? item.player_name
                      }
                    >
                      <td>
                        <span
                          style={{
                            fontWeight: "bold",
                          }}
                        >
                          {item.name || item.player_name || "Unknown"}
                        </span>
                      </td>
                      {(activeTab === "permissions" ||
                        activeTab === "bans") && (
                        <td>
                          <span
                            className="mono-text"
                            style={{
                              fontSize: "var(--bsm-small-size)",
                              color: "var(--text-color-secondary)",
                            }}
                          >
                            {item.xuid || item.uuid || "N/A"}
                          </span>
                        </td>
                      )}

                      {activeTab === "allowlist" && (
                        <td>
                          {item.ignoresPlayerLimit ? (
                            <span
                              className="badge badge-success"
                              style={{
                                fontSize: "var(--bsm-small-size)",
                              }}
                            >
                              Bypasses Limit
                            </span>
                          ) : (
                            <span
                              style={{
                                color: "var(--text-color-secondary)",
                                fontSize: "var(--bsm-small-size)",
                              }}
                            >
                              -
                            </span>
                          )}
                        </td>
                      )}

                      {activeTab === "permissions" && (
                        <td>
                          <select
                            className="form-input"
                            value={
                              item.permission ||
                              item.permission_level ||
                              "member"
                            }
                            onChange={(e) =>
                              handlePermissionChange(item, e.target.value)
                            }
                            disabled={actionLoading}
                            style={{
                              padding:
                                "calc(4px * var(--bsm-spacing-scale)) calc(8px * var(--bsm-spacing-scale))",
                              fontSize: "var(--bsm-small-size)",
                            }}
                          >
                            <option value="visitor">Visitor</option>
                            <option value="member">Member</option>
                            <option value="operator">Operator</option>
                          </select>
                        </td>
                      )}

                      {activeTab === "bans" && <td>{item.reason || "-"}</td>}
                      {(activeTab === "allowlist" || activeTab === "bans") && (
                        <td className="actions-column">
                          <div className="table-actions table-actions-right">
                            <button
                              className="action-button danger-button"
                              onClick={() => handleRemove(item)}
                              title={`Remove from ${activeTab}`}
                              style={{
                                padding:
                                  "calc(5px * var(--bsm-spacing-scale)) calc(12px * var(--bsm-spacing-scale))",
                                fontSize: "var(--bsm-small-size)",
                              }}
                              disabled={actionLoading}
                              type="button"
                              aria-label={`Remove from ${activeTab}`}
                            >
                              <Trash2 size={14} /> Remove
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                ) : (
                  <tr className="no-servers-row">
                    <td
                      colSpan={activeTab === "bans" ? 4 : 3}
                      className="no-servers"
                      style={{
                        textAlign: "center",
                        color: "var(--text-color-secondary)",
                        fontStyle: "italic",
                        padding: "calc(30px * var(--bsm-spacing-scale))",
                      }}
                    >
                      No entries found in {activeTab}. Use the form above to add
                      one.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Players Modal */}
      {showPlayersModal && (
        <Modal
          title={
            <>
              <Users size={20} /> Online Players
            </>
          }
          onClose={() => setShowPlayersModal(false)}
          closeDisabled={actionLoading}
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
              overflowY: "auto",
              flexGrow: 1,
              paddingRight: "calc(5px * var(--bsm-spacing-scale))",
            }}
          >
            {(() => {
              const currentServerObj = servers.find(
                (s) => s.name === selectedServer,
              );
              const players = currentServerObj?.players || [];
              if (!players || players.length === 0) {
                return (
                  <div
                    style={{
                      color: "var(--text-color-secondary)",
                      fontStyle: "italic",
                      textAlign: "center",
                      padding: "calc(20px * var(--bsm-spacing-scale))",
                    }}
                  >
                    No players online.
                  </div>
                );
              }
              return (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "calc(10px * var(--bsm-spacing-scale))",
                  }}
                >
                  {players.map((player) => (
                    <div
                      key={player.xuid ?? player.uuid ?? player.name}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        background: "var(--bsm-surface-raised)",
                        padding: "calc(10px * var(--bsm-spacing-scale))",
                        borderRadius: "4px",
                        border: "1px solid var(--border-color)",
                      }}
                    >
                      <span
                        style={{
                          fontWeight: "bold",
                        }}
                      >
                        {player.name}
                      </span>
                      <div
                        style={{
                          display: "flex",
                          gap: "calc(10px * var(--bsm-spacing-scale))",
                          alignItems: "center",
                        }}
                      >
                        <input
                          type="text"
                          placeholder="Optional reason..."
                          value={kickReasons[player.name] || ""}
                          onChange={(e) =>
                            setKickReasons((prev) => ({
                              ...prev,
                              [player.name]: e.target.value,
                            }))
                          }
                          className="form-input"
                          style={{
                            padding:
                              "calc(4px * var(--bsm-spacing-scale)) calc(8px * var(--bsm-spacing-scale))",
                            fontSize: "var(--bsm-small-size)",
                            width: "150px",
                          }}
                        />
                        <button
                          className="action-button danger-button"
                          onClick={() => handleKickPlayer(player.name)}
                          disabled={actionLoading}
                          style={{
                            padding:
                              "calc(4px * var(--bsm-spacing-scale)) calc(10px * var(--bsm-spacing-scale))",
                            fontSize: "var(--bsm-small-size)",
                          }}
                          type="button"
                        >
                          Kick
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </Modal>
      )}

      <style>{`
        .badge-success { background-color: rgba(76, 175, 80, 0.2); color: #4caf50; border: 1px solid rgba(76, 175, 80, 0.4); padding: calc(2px * var(--bsm-spacing-scale)) calc(6px * var(--bsm-spacing-scale)); border-radius: 4px; }
      `}</style>
    </div>
  );
};
export default AccessControl;
