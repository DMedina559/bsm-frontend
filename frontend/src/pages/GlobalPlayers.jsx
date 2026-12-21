import { callOperation } from "../api/operations";
import { queryKeys } from "../app/queryKeys";
import QueryStatus from "../components/QueryStatus";
import TaskOutcome from "../components/TaskOutcome";
import { useResourceQuery, useResourceMutation } from "../app/resourceQueries";
import React, { useState } from "react";

import { useToast } from "../contexts/ToastContext";
import { RefreshCw, Plus, Scan } from "lucide-react";
import "../styles/players.css";
const GlobalPlayers = () => {
  const resourceQuery = useResourceQuery("globalPlayers");
  const players = resourceQuery.data ?? [];
  const initialLoading = resourceQuery.isPending;
  const loading = resourceQuery.isFetching;

  // Add form state
  const [newPlayerString, setNewPlayerString] = useState(""); // Format: Name:XUID

  const { addToast } = useToast();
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
  const handleAdd = async (e) => {
    e.preventDefault();
    if (!newPlayerString) return;

    // Split by comma if multiple
    const inputs = newPlayerString
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s);
    if (inputs.length === 0) return;
    try {
      // payload expects { players: ["Name:XUID", ...] }
      const response = await writeOperation("add_players", {
        body: {
          players: inputs,
        },
      });
      if (response && response.status === "success") {
        addToast(response.message || "Players added/updated.", "success");
        setNewPlayerString("");
      } else if (["partial", "skipped"].includes(response?.status)) {
        addToast(response.message || "Adding players incomplete.", "warning");
      } else {
        addToast(response?.message || "Failed to add players.", "error");
      }
    } catch (error) {
      addToast(error.message || "Error adding players.", "error");
    }
  };
  return (
    <div className="container">
      <QueryStatus query={resourceQuery} />
      <TaskOutcome result={write.data} error={write.error?.data?.error} />
      <div className="header">
        <h1>Global Player Database</h1>
        <div className="header-actions">
          <button
            className="action-button secondary"
            onClick={handleScan}
            disabled={scanLoading}
            title="Scan server logs for players"
            type="button"
            aria-label="Scan server logs for players"
          >
            <Scan
              size={16}
              className={scanLoading ? "spin" : ""}
              aria-hidden="true"
            />
            {scanLoading ? "Scanning..." : "Scan Logs"}
          </button>
          <button
            className="action-button secondary"
            onClick={handleRefresh}
            disabled={loading}
            type="button"
          >
            <RefreshCw
              size={16}
              className={loading ? "spin" : ""}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>
      </div>

      <div className="players-panel">
        <p className="players-panel-intro">
          Player records shared across servers. Add players here for access
          management.
        </p>

        {/* Add Form */}
        <form onSubmit={handleAdd} className="players-add-form">
          <div className="players-add-field">
            <label className="form-label" htmlFor="globalplayers-field-1">
              Add Players (Format: <code>Gamertag:XUID</code>)
            </label>
            <input
              type="text"
              className="form-input"
              value={newPlayerString}
              onChange={(e) => setNewPlayerString(e.target.value)}
              placeholder="e.g. Steve:123456789, Alex:987654321"
              id="globalplayers-field-1"
            />
          </div>
          <button
            type="submit"
            className="action-button primary-button"
            disabled={addLoading || !newPlayerString}
          >
            <Plus size={16} aria-hidden="true" />
            Add / Update
          </button>
        </form>

        {/* List */}
        {initialLoading ? (
          <div className="players-loading-state">
            <div className="spinner" aria-hidden="true" />
            <p role="status">Loading players…</p>
          </div>
        ) : (
          <div className="table-responsive-wrapper">
            <table className="server-table responsive-card-table">
              <thead>
                <tr>
                  <th>Gamertag</th>
                  <th>XUID</th>
                </tr>
              </thead>
              <tbody>
                {players.length > 0 ? (
                  players.map((p) => (
                    <tr key={p.xuid ?? p.uuid ?? p.name}>
                      <td className="players-name-cell" data-label="Gamertag">
                        {p.name}
                      </td>
                      <td className="mono-text" data-label="XUID">
                        {p.xuid}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr className="no-servers-row">
                    <td colSpan={2} className="empty-state-box">
                      No players found in database. Scan logs or add manually.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
export default GlobalPlayers;
