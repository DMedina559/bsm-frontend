import { callOperation } from "../api/operations";
import { getScopeCategory } from "../utils/scopeCategory";
import QueryStatus from "../components/QueryStatus";
import FileUploadDropzone from "../components/FileUploadDropzone";
import Modal from "../components/Modal";
import { EmptyState, LoadingState, ToggleSwitch } from "../components/ui";
import { queryKeys } from "../app/queryKeys";
import { useResourceQuery, useResourceMutation } from "../app/resourceQueries";
import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  KeyRound,
  Plug,
  Plus,
  RefreshCw,
  RotateCcw,
  Store,
  ToggleLeft,
  ToggleRight,
  Search,
  Settings,
  Trash2,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { useMetricFormat } from "../app/useMetricFormat";

const Plugins = () => {
  const { access } = useAuth();
  const { addToast } = useToast();
  const { bytes: formatBytes } = useMetricFormat();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [overwriteUpload, setOverwriteUpload] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [purgeCredentialsOnDelete, setPurgeCredentialsOnDelete] =
    useState(false);
  const write = useResourceMutation(
    ({ id, options }, { session }) =>
      callOperation(id, { ...options, session }),
    [queryKeys.plugins()],
  );
  /** @type {typeof callOperation} */
  const writeOperation = (id, ...args) =>
    write.mutateAsync({ id, options: args[0] });

  const uploadAccessState = access?.("upload_plugin")?.state;
  const deleteAccessState = access?.("delete_plugin")?.state;
  const deleteCredsAccessState = access?.("delete_plugin_credentials")?.state;
  const marketplaceAccessState = access?.("get_marketplace_catalog")?.state;
  const canUploadPlugin =
    uploadAccessState !== "denied" && uploadAccessState !== "unsupported";
  const canDeletePlugin =
    deleteAccessState !== "denied" && deleteAccessState !== "unsupported";
  const canPurgeCredentials =
    deleteCredsAccessState !== "denied" &&
    deleteCredsAccessState !== "unsupported";
  const canViewMarketplace =
    marketplaceAccessState !== "denied" &&
    marketplaceAccessState !== "unsupported";

  const uploadPlugin = useResourceMutation(
    ({ file, overwrite = false }, { session, signal }) => {
      const body = new FormData();
      body.append("file", file);
      return callOperation("upload_plugin", {
        body,
        ...(overwrite ? { query: { overwrite: true } } : {}),
        session,
        signal,
        timeout: 0,
      });
    },
    [queryKeys.plugins()],
  );

  const deletePlugin = useResourceMutation(
    ({ pluginName, purgeCredentials = false }, { session, signal }) =>
      callOperation("delete_plugin", {
        path: { plugin_name: pluginName },
        ...(purgeCredentials ? { query: { purge_credentials: true } } : {}),
        session,
        signal,
      }),
    [queryKeys.plugins(), queryKeys.pluginCredentials()],
  );

  const resourceQuery = useResourceQuery("plugins", undefined);
  const plugins = resourceQuery.data ?? [];
  const loading =
    resourceQuery.isFetching ||
    write.isPending ||
    uploadPlugin.isPending ||
    deletePlugin.isPending;
  const fetchPlugins = async () => {
    const result = await resourceQuery.refetch();
    if (result.error) addToast(result.error.message, "error");
    return result.isSuccess;
  };
  const handleReload = async () => {
    addToast("Reloading plugins...", "info");
    try {
      await writeOperation("reload_plugins");
      addToast("Plugins reloaded successfully", "success");
    } catch (error) {
      addToast(error.message || "Failed to reload plugins", "error");
    }
  };
  const handleToggle = async (pluginName, currentEnabled) => {
    const newEnabled = !currentEnabled;
    try {
      // API expects POST for setting status
      await writeOperation("set_plugin_status", {
        path: { plugin_name: pluginName },
        body: {
          enabled: newEnabled,
        },
      });
      addToast(
        `Plugin ${pluginName} ${newEnabled ? "enabled" : "disabled"}.`,
        "success",
      );
    } catch (error) {
      addToast(
        error.message || `Failed to toggle plugin ${pluginName}`,
        "error",
      );
      fetchPlugins(); // Fetch fresh state to be sure.
    }
  };
  const handleUpload = async (file) => {
    if (!file) return;
    setUploadError(null);
    try {
      const uploaded = await uploadPlugin.mutateAsync({
        file,
        overwrite: overwriteUpload,
      });
      const name = uploaded?.plugin_name || file.name;
      const version = uploaded?.version ? ` v${uploaded.version}` : "";
      const suffix = uploaded?.overrides_builtin
        ? " (overrides built-in plugin)"
        : !uploaded?.enabled
          ? " (disabled until enabled)"
          : "";
      addToast(`Uploaded plugin ${name}${version}${suffix}.`, "success");
    } catch (error) {
      const message = error.message || "Failed to upload plugin.";
      setUploadError(message);
      addToast(message, "error");
    }
  };
  const openDeleteDialog = (plugin) => {
    setPurgeCredentialsOnDelete(false);
    setDeleteTarget(plugin);
  };
  const closeDeleteDialog = () => {
    if (deletePlugin.isPending) return;
    setDeleteTarget(null);
    setPurgeCredentialsOnDelete(false);
  };
  const confirmDelete = async (event) => {
    event.preventDefault();
    if (!deleteTarget) return;
    const plugin = deleteTarget;
    const shouldPurge = !plugin.overrides_builtin && purgeCredentialsOnDelete;
    try {
      const result = await deletePlugin.mutateAsync({
        pluginName: plugin.name,
        purgeCredentials: shouldPurge,
      });
      addToast(result?.message || `Deleted plugin ${plugin.name}.`, "success");
      setDeleteTarget(null);
      setPurgeCredentialsOnDelete(false);
    } catch (error) {
      addToast(
        error.message || `Failed to delete plugin ${plugin.name}`,
        "error",
      );
    }
  };
  const filteredPlugins = plugins.filter(
    (plugin) =>
      `${plugin.name} ${plugin.description} ${plugin.author} ${(plugin.permissions ?? []).join(" ")}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (filter === "all" ||
        (filter === "enabled" && plugin.enabled) ||
        (filter === "disabled" && !plugin.enabled) ||
        (filter === "loaded" && plugin.status === "LOADED") ||
        (filter === "unloaded" && plugin.status === "UNLOADED") ||
        (filter === "incompatible" &&
          (plugin.status === "INCOMPATIBLE" ||
            plugin.api_compatibility === "incompatible")) ||
        (filter === "error" && plugin.status === "ERROR")),
  );
  return (
    <div className="container plugins-page">
      <QueryStatus query={resourceQuery} />
      <div className="header">
        <h1>Plugin Management</h1>
        <div className="header-actions">
          {canUploadPlugin && (
            <button
              className="action-button primary-button"
              onClick={() => {
                setUploadError(null);
                setUploadModalOpen(true);
              }}
              disabled={loading}
              type="button"
            >
              <Plus size={16} aria-hidden="true" />
              Upload Plugin
            </button>
          )}
          {canViewMarketplace && (
            <Link className="action-button secondary" to="/marketplace">
              <Store size={16} aria-hidden="true" /> BSM Marketplace
            </Link>
          )}
          <Link className="action-button secondary" to="/plugin-settings">
            <Settings size={16} aria-hidden="true" /> Plugin Settings
          </Link>
          <button
            className="action-button secondary"
            onClick={handleReload}
            disabled={loading}
            title="Reload all plugins"
            type="button"
          >
            <RefreshCw
              size={16}
              className={loading ? "spin" : ""}
              aria-hidden="true"
            />
            Reload Plugins
          </button>
        </div>
      </div>

      <div className="plugin-toolbar">
        <label className="plugin-search">
          <Search size={18} aria-hidden="true" />
          <input
            className="form-input"
            aria-label="Search plugins"
            type="search"
            placeholder="Search plugins…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <select
          className="form-input"
          aria-label="Plugin status"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        >
          <option value="all">All plugins ({plugins.length})</option>
          <option value="enabled">Enabled</option>
          <option value="disabled">Disabled</option>
          <option value="loaded">Loaded</option>
          <option value="unloaded">Unloaded</option>
          <option value="incompatible">Incompatible</option>
          <option value="error">Errors</option>
        </select>
      </div>
      {canUploadPlugin && uploadModalOpen && (
        <Modal
          title="Upload Plugin"
          onClose={() => setUploadModalOpen(false)}
          closeDisabled={uploadPlugin.isPending}
        >
          <section className="plugin-upload-panel">
            <FileUploadDropzone
              compact
              accept=".py,.zip"
              title="Upload Plugin"
              description="Drop a standalone .py plugin or a .zip plugin package to validate and install."
              buttonLabel="Choose Plugin File"
              uploadingButtonLabel="Validating & Uploading…"
              uploading={uploadPlugin.isPending}
              disabled={loading}
              onFileSelect={async (file) => {
                await handleUpload(file);
                setUploadModalOpen(false);
              }}
              onInvalidFile={(file) => {
                const msg = `Unsupported plugin file "${file.name}". Upload a .py or .zip file.`;
                setUploadError(msg);
                addToast(msg, "error");
              }}
            />
            <ToggleSwitch
              className="plugin-upload-overwrite"
              checked={overwriteUpload}
              disabled={uploadPlugin.isPending}
              label="Overwrite existing user plugin with the same name"
              onChange={(checked) => setOverwriteUpload(checked)}
            />
            {uploadError && (
              <div className="message message-error" role="alert">
                {uploadError}
              </div>
            )}
          </section>
        </Modal>
      )}
      {resourceQuery.isPending && <LoadingState label="Loading plugins…" />}
      <div className="plugin-grid">
        {filteredPlugins.map((plugin) => (
          <article className="plugin-card" key={plugin.name}>
            <div className="plugin-card-heading">
              <span className="plugin-card-icon">
                <Plug size={20} aria-hidden="true" />
              </span>
              <h3>{plugin.name}</h3>
            </div>
            <div className="plugin-card-statuses">
              <span className="plugin-state" title="Configured state">
                {plugin.enabled ? "Enabled" : "Disabled"}
              </span>
              <span
                className={`plugin-state plugin-runtime-${(plugin.status || "UNKNOWN").toLowerCase()}`}
                title="Runtime status"
              >
                {plugin.status || "UNKNOWN"}
              </span>
              <span
                className={`plugin-state ${
                  plugin.overrides_builtin
                    ? "plugin-origin-override"
                    : plugin.source === "builtin"
                      ? "plugin-origin-builtin"
                      : "plugin-origin-user"
                }`}
                title="Plugin origin"
              >
                {plugin.overrides_builtin
                  ? "Overrides built-in"
                  : plugin.source === "builtin"
                    ? "Built-in"
                    : "Custom"}
              </span>
              {plugin.installed_source_name && (
                <span
                  className="plugin-state"
                  title="Installed from plugin source"
                >
                  Source: {plugin.installed_source_name}
                </span>
              )}
              {plugin.api_compatibility === "legacy_deprecated" && (
                <span
                  className="plugin-state plugin-compat-legacy"
                  title={
                    plugin.api_compatibility_message ||
                    "Plugin omits plugin_api_version and is running in legacy 1.x compatibility mode."
                  }
                >
                  Legacy Plugin API
                </span>
              )}
              {plugin.api_compatibility === "unknown" &&
                plugin.status === "ERROR" && (
                  <span
                    className="plugin-state plugin-compat-legacy"
                    title="Plugin failed before its Plugin API compatibility could be inspected."
                  >
                    Compatibility Unknown
                  </span>
                )}
            </div>
            {(plugin.status === "INCOMPATIBLE" ||
              plugin.api_compatibility === "incompatible") && (
              <p
                className="plugin-compat-notice plugin-compat-notice-error"
                role="alert"
              >
                {plugin.api_compatibility_message ||
                  plugin.error_message ||
                  "This plugin is incompatible with the installed Plugin API version."}
              </p>
            )}
            {plugin.status === "ERROR" &&
              plugin.api_compatibility !== "incompatible" &&
              plugin.error_message && (
                <p
                  className="plugin-compat-notice plugin-compat-notice-error"
                  role="alert"
                >
                  {plugin.error_message}
                </p>
              )}
            <p className="plugin-card-description">
              {plugin.description || "No description provided."}
            </p>
            <div className="plugin-settings-scopes">
              <span className="plugin-meta-label">Settings scopes</span>
              <span className="plugin-scope-badges">
                {[
                  plugin.has_settings && "Plugin",
                  plugin.has_global_settings && "Global",
                  plugin.has_server_settings && "Server",
                  plugin.has_credentials && "Credentials",
                ]
                  .filter(Boolean)
                  .map((scope) => (
                    <span className="plugin-scope-badge" key={scope}>
                      {scope}
                    </span>
                  ))}
                {!plugin.has_settings &&
                  !plugin.has_global_settings &&
                  !plugin.has_server_settings &&
                  !plugin.has_credentials && (
                    <span className="plugin-scope-badge plugin-scope-none">
                      None
                    </span>
                  )}
              </span>
            </div>
            <details className="plugin-permissions">
              <summary>
                Declared permissions ({(plugin.permissions ?? []).length})
              </summary>
              <p className="form-help-text">
                Capabilities declared by this plugin for backend API and
                filesystem access.
              </p>
              {plugin.permissions?.length ? (
                <ul className="plugin-permission-list">
                  {plugin.permissions.map((permission) => (
                    <li
                      key={permission}
                      data-scope={permission}
                      data-category={getScopeCategory(permission)}
                    >
                      <code>{permission}</code>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No permissions declared.</p>
              )}
            </details>
            <div className="plugin-card-footer">
              <span>v{plugin.version || "N/A"}</span>
              {plugin.plugin_api_version && (
                <span title="Declared Plugin API compatibility">
                  API {plugin.plugin_api_version}
                </span>
              )}
              <span>{plugin.author || "Unknown Author"}</span>
              {(plugin.code_size_bytes > 0 || plugin.data_size_bytes > 0) && (
                <span
                  title={`Installed: ${formatBytes(plugin.code_size_bytes ?? 0)} · Data: ${formatBytes(plugin.data_size_bytes ?? 0)}`}
                >
                  {formatBytes(
                    (plugin.code_size_bytes ?? 0) +
                      (plugin.data_size_bytes ?? 0),
                  )}
                </span>
              )}
            </div>
            <div className="plugin-card-actions">
              <div className="plugin-card-actions-links">
                {plugin.has_settings && (
                  <Link
                    className="action-button secondary"
                    to={`/plugin-settings?plugin=${encodeURIComponent(plugin.name)}`}
                  >
                    <Settings size={16} aria-hidden="true" /> Settings
                  </Link>
                )}
                {plugin.has_credentials && (
                  <Link
                    className="action-button secondary"
                    to={`/credentials?tab=plugins&plugin=${encodeURIComponent(plugin.name)}`}
                  >
                    <KeyRound size={16} aria-hidden="true" /> Credentials
                  </Link>
                )}
              </div>
              <div className="plugin-card-actions-controls">
                {canDeletePlugin && plugin.source !== "builtin" && (
                  <button
                    className="action-button secondary danger-button"
                    disabled={loading}
                    onClick={() => openDeleteDialog(plugin)}
                    title={
                      plugin.overrides_builtin
                        ? "Remove override and revert to built-in plugin"
                        : "Delete custom plugin"
                    }
                    type="button"
                  >
                    {plugin.overrides_builtin ? (
                      <RotateCcw size={16} aria-hidden="true" />
                    ) : (
                      <Trash2 size={16} aria-hidden="true" />
                    )}{" "}
                    {plugin.overrides_builtin ? "Revert to Built-in" : "Delete"}
                  </button>
                )}
                <button
                  className="action-button secondary"
                  disabled={
                    loading ||
                    (!plugin.enabled &&
                      (plugin.status === "INCOMPATIBLE" ||
                        plugin.api_compatibility === "incompatible"))
                  }
                  onClick={() => handleToggle(plugin.name, plugin.enabled)}
                  title={
                    !plugin.enabled &&
                    (plugin.status === "INCOMPATIBLE" ||
                      plugin.api_compatibility === "incompatible")
                      ? plugin.api_compatibility_message ||
                        "Incompatible with this Plugin API version"
                      : plugin.enabled
                        ? "Disable"
                        : "Enable"
                  }
                  type="button"
                >
                  {plugin.enabled ? (
                    <ToggleRight size={18} />
                  ) : (
                    <ToggleLeft size={18} />
                  )}{" "}
                  {plugin.enabled ? "Disable" : "Enable"}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {!resourceQuery.isPending &&
        !resourceQuery.error &&
        filteredPlugins.length === 0 && (
          <EmptyState
            icon={<Plug size={22} />}
            title={
              plugins.length
                ? "No plugins match your search or filter."
                : "No plugins installed."
            }
            action={
              plugins.length > 0 ? (
                <button
                  type="button"
                  className="action-button secondary"
                  onClick={() => {
                    setSearch("");
                    setFilter("all");
                  }}
                >
                  Clear Filters
                </button>
              ) : null
            }
          />
        )}
      {deleteTarget && (
        <Modal
          title={
            deleteTarget.overrides_builtin
              ? `Revert "${deleteTarget.name}" to Built-in`
              : `Delete "${deleteTarget.name}"`
          }
          onClose={closeDeleteDialog}
          closeDisabled={deletePlugin.isPending}
        >
          <form onSubmit={confirmDelete}>
            <p className="dialog-message">
              {deleteTarget.overrides_builtin
                ? `Remove your custom override for "${deleteTarget.name}" and revert to the built-in plugin?`
                : `Delete custom plugin "${deleteTarget.name}"? This removes the plugin files from the server. Stored credentials are kept by default so reinstalling preserves them.`}
            </p>
            {!deleteTarget.overrides_builtin && canPurgeCredentials && (
              <ToggleSwitch
                className="plugin-delete-purge-option"
                checked={purgeCredentialsOnDelete}
                disabled={deletePlugin.isPending}
                label="Also permanently delete stored credentials for this plugin"
                onChange={(checked) => setPurgeCredentialsOnDelete(checked)}
              />
            )}
            <div className="form-actions">
              <button
                type="button"
                className="action-button secondary"
                disabled={deletePlugin.isPending}
                onClick={closeDeleteDialog}
                data-autofocus
              >
                Cancel
              </button>
              <button
                type="submit"
                className="action-button danger-button"
                disabled={deletePlugin.isPending}
              >
                {deletePlugin.isPending
                  ? "Deleting…"
                  : deleteTarget.overrides_builtin
                    ? "Revert to Built-in"
                    : "Delete Plugin"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
export default Plugins;
