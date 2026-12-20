import ScopedPluginSettings from "../features/plugins/ScopedPluginSettings";
import DraftConflictNotice from "../components/DraftConflictNotice";
import { callOperation } from "../api/operations";
import { queryKeys } from "../app/queryKeys";
import { useEditableDraft } from "../app/useEditableDraft";
import QueryStatus from "../components/QueryStatus";
import EmptyServerState from "../components/EmptyServerState";
import { useResourceQuery, useResourceMutation } from "../app/resourceQueries";
import SettingsGroups from "../components/SettingsGroups";
import {
  changedSettings,
  updateSetting,
  isSafeSettingPath,
} from "../utils/settings";
import { useDialog } from "../contexts/DialogContext";
import React, { useEffect, useState } from "react";
import { CheckCircle, Download, RefreshCw, Save, Trash2 } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useServer } from "../contexts/ServerContext";
import { useToast } from "../contexts/ToastContext";

const EMPTY_SETTINGS = {};
const ServerConfig = () => {
  const { confirmAction } = useDialog();
  const { selectedServer } = useServer();
  const resourceQuery = useResourceQuery("serverSettings", selectedServer);
  const draft = useEditableDraft(
    `server-settings:${selectedServer ?? ""}`,
    resourceQuery.data,
    EMPTY_SETTINGS,
  );
  const {
    value: settings,
    setValue: setSettings,
    savedSnapshot,
    markSaved,
  } = draft;
  const initialLoading = resourceQuery.isPending;
  const loading = resourceQuery.isFetching;
  const [loadError, setLoadError] = useState(null);
  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");
  const { addToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const setupFlow = location.state?.setupFlow;
  const write = useResourceMutation(
    async ({ id, options, entries }, { session }) => {
      if (entries) {
        const committed = [];
        try {
          for (const [key, value] of entries) {
            await callOperation("set_server_setting", {
              path: { server_name: selectedServer },
              body: { key, value },
              session,
            });
            committed.push([key, value]);
          }
        } catch (error) {
          if (committed.length > 0 && error && typeof error === "object") {
            error.committedEntries = committed;
          }
          throw error;
        }
        return;
      }
      return callOperation(id, { ...options, session });
    },
    [queryKeys.serverSettings(selectedServer), queryKeys.servers()],
  );
  /** @type {typeof callOperation} */
  const writeOperation = (id, ...args) =>
    write.mutateAsync({ id, options: args[0] });

  const saving = write.isPending;

  useEffect(() => {
    setLoadError(resourceQuery.error?.message ?? null);
  }, [resourceQuery.error]);
  const handleRefresh = async () => {
    const success = await draft.refresh(async () => {
      const result = await resourceQuery.refetch();
      return { ...result, data: result.data };
    });
    if (success) {
      addToast("Settings refreshed", "success");
    }
  };
  const handleSave = async (e) => {
    e.preventDefault();
    if (!selectedServer) return;
    if (saving || draft.conflicted) return;

    try {
      await write.mutateAsync({
        entries: changedSettings(settings, savedSnapshot),
      });
      markSaved(settings);
      addToast("Server settings saved successfully.", "success");
    } catch (error) {
      if (error?.committedEntries?.length) {
        let partial = JSON.parse(savedSnapshot ?? "{}");
        for (const [key, value] of error.committedEntries) {
          partial = updateSetting(partial, key, value);
        }
        markSaved(partial);
      }
      addToast(error.message || "Failed to save settings.", "error");
    }
  };
  const handleFinishSetup = async () => {
    let startFailed = false;
    if (
      await confirmAction(
        "Setup complete! Would you like to start the server now?",
      )
    ) {
      addToast("Starting server...", "info");
      try {
        const response = await writeOperation("start_server", {
          path: { server_name: selectedServer },
        });
        addToast(response?.message || "Server started.", "success");
      } catch (error) {
        startFailed = true;
        addToast("Failed to start server: " + error.message, "error");
      }
    }
    navigate("/");
    if (!startFailed) {
      addToast("Server setup complete!", "success");
    }
  };
  const handleUpdateServer = async () => {
    if (!selectedServer) return;
    if (
      !(await confirmAction(
        "This will stop the server and update it to the latest version. Continue?",
      ))
    )
      return;
    addToast("Updating server...", "info");
    try {
      await writeOperation("update_server", {
        path: { server_name: selectedServer },
      });
      addToast("Update task started. Check logs.", "success");
    } catch (error) {
      addToast(error.message || "Failed to start update.", "error");
    }
  };
  const handleDeleteServer = async () => {
    if (!selectedServer) return;
    const confirmed = await confirmAction(
      `Are you sure you want to delete server "${selectedServer}"?\n\nThis action cannot be undone. All server data will be permanently lost.`,
    );
    if (!confirmed) return;

    addToast(`Deleting server "${selectedServer}"...`, "info");
    try {
      await writeOperation("delete_server", {
        path: { server_name: selectedServer },
      });
      addToast(`Server "${selectedServer}" deletion started.`, "success");
      navigate("/");
    } catch (error) {
      addToast(error.message || "Failed to delete server.", "error");
    }
  };
  const handleChange = (path, value) =>
    setSettings((previous) => updateSetting(previous, path, value));
  const handleAddCustom = (e) => {
    e.preventDefault();
    if (saving) return;
    if (!newKey.trim()) {
      addToast("Key cannot be empty", "error");
      return;
    }
    if (!isSafeSettingPath(newKey.trim())) {
      addToast(
        "Use a valid setting key without reserved path segments.",
        "error",
      );
      return;
    }
    const trimmedKey = newKey.trim();
    const fullKey = `custom.${trimmedKey}`;
    const segments = trimmedKey.split(".");
    let cursor = settings?.custom;
    let exists = Boolean(cursor && typeof cursor === "object");
    for (const segment of segments) {
      if (
        !exists ||
        !cursor ||
        typeof cursor !== "object" ||
        !Object.hasOwn(cursor, segment)
      ) {
        exists = false;
        break;
      }
      cursor = cursor[segment];
    }
    if (exists) {
      addToast(
        `${fullKey} already exists. Edit it in the Custom settings section above.`,
        "warning",
      );
      return;
    }
    handleChange(fullKey, newValue);
    setNewKey("");
    setNewValue("");
    addToast(`Added ${fullKey} to pending changes.`, "info");
  };
  if (!selectedServer) {
    return <EmptyServerState message="Please select a server to configure." />;
  }
  return (
    <div className="container">
      <QueryStatus query={resourceQuery} />
      <DraftConflictNotice draft={draft} />
      <div className="header">
        <h1>Server Settings: {selectedServer}</h1>
        <div
          style={{
            display: "flex",
            gap: "calc(10px * var(--bsm-spacing-scale))",
          }}
        >
          {!setupFlow && (
            <button
              className="action-button secondary"
              onClick={handleRefresh}
              disabled={loading || saving}
              type="button"
            >
              <RefreshCw
                size={16}
                style={{
                  marginRight: "calc(5px * var(--bsm-spacing-scale))",
                }}
              />{" "}
              Refresh
            </button>
          )}
          {setupFlow && (
            <button
              className="action-button success-button"
              onClick={handleFinishSetup}
              disabled={saving}
              type="button"
            >
              <CheckCircle
                size={16}
                style={{
                  marginRight: "calc(5px * var(--bsm-spacing-scale))",
                }}
              />{" "}
              Finish Setup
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
          <strong>Setup Wizard (Step 5/5):</strong> Configure settings for this
          server.
        </div>
      )}

      {loadError && (
        <div className="message message-error" role="alert">
          {loadError}. Refresh before editing these settings.
        </div>
      )}
      {savedSnapshot !== null && JSON.stringify(settings) !== savedSnapshot && (
        <p className="save-state" role="status">
          Unsaved changes
        </p>
      )}
      {loading && Object.keys(settings).length === 0 ? (
        <div
          role="status"
          style={{
            textAlign: "center",
            padding: "calc(20px * var(--bsm-spacing-scale))",
          }}
        >
          Loading settings…
        </div>
      ) : (
        <div
          className="grid"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "calc(20px * var(--bsm-spacing-scale))",
          }}
        >
          {!setupFlow && (
            <div
              style={{
                padding: "calc(15px * var(--bsm-spacing-scale))",
                background: "var(--border-color)",
                borderRadius: "5px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <div
                style={{
                  color: "var(--text-color)",
                }}
              >
                <strong>Quick Actions:</strong>
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "calc(10px * var(--bsm-spacing-scale))",
                }}
              >
                <button
                  className="action-button"
                  onClick={handleUpdateServer}
                  disabled={saving}
                  type="button"
                >
                  <Download
                    size={16}
                    aria-hidden="true"
                    style={{
                      marginRight: "calc(5px * var(--bsm-spacing-scale))",
                    }}
                  />{" "}
                  Update Server
                </button>
                <button
                  className="action-button danger-button"
                  onClick={handleDeleteServer}
                  disabled={saving}
                  type="button"
                >
                  <Trash2
                    size={16}
                    aria-hidden="true"
                    style={{
                      marginRight: "calc(5px * var(--bsm-spacing-scale))",
                    }}
                  />{" "}
                  Delete Server
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleSave} className="form-group" aria-busy={saving}>
            <fieldset
              disabled={initialLoading || saving || !!loadError}
              className="form-fields"
            >
              <SettingsGroups
                settings={settings}
                onChange={handleChange}
                identity={selectedServer}
              />

              {/* Custom Settings Entry */}
              <div
                style={{
                  background: "var(--container-background-color)",
                  padding: "calc(20px * var(--bsm-spacing-scale))",
                  border: "1px solid var(--border-color)",
                  marginTop: "calc(20px * var(--bsm-spacing-scale))",
                }}
              >
                <h3
                  style={{
                    marginTop: 0,
                  }}
                >
                  Add Custom Setting
                </h3>
                <div
                  style={{
                    display: "flex",
                    gap: "calc(10px * var(--bsm-spacing-scale))",
                    alignItems: "flex-end",
                    flexWrap: "wrap",
                  }}
                >
                  <div
                    style={{
                      flex: 1,
                      minWidth: "200px",
                    }}
                  >
                    <label
                      className="form-label"
                      htmlFor="serverconfig-field-1"
                    >
                      Key Name (custom. prefix added automatically)
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g., my_setting"
                      value={newKey}
                      onChange={(e) => setNewKey(e.target.value)}
                      id="serverconfig-field-1"
                    />
                  </div>
                  <div
                    style={{
                      flex: 1,
                      minWidth: "200px",
                    }}
                  >
                    <label
                      className="form-label"
                      htmlFor="serverconfig-field-2"
                    >
                      Value
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Value"
                      value={newValue}
                      onChange={(e) => setNewValue(e.target.value)}
                      id="serverconfig-field-2"
                    />
                  </div>
                  <button
                    className="action-button secondary"
                    onClick={handleAddCustom}
                    disabled={!newKey.trim()}
                    style={{
                      marginBottom: "calc(2px * var(--bsm-spacing-scale))",
                    }}
                    type="button"
                  >
                    Add
                  </button>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  marginTop: "calc(20px * var(--bsm-spacing-scale))",
                }}
              >
                <button
                  type="submit"
                  className="action-button"
                  disabled={
                    initialLoading || saving || !!loadError || draft.conflicted
                  }
                >
                  <Save
                    size={16}
                    style={{
                      marginRight: "calc(5px * var(--bsm-spacing-scale))",
                    }}
                  />{" "}
                  Save Settings
                </button>
              </div>
            </fieldset>
          </form>
          <ScopedPluginSettings scope="server" serverName={selectedServer} />
        </div>
      )}
    </div>
  );
};
export default ServerConfig;
