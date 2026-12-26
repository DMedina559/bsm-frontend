import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Download,
  GitBranch,
  Globe,
  KeyRound,
  Lock,
  Plug,
  RefreshCw,
  Shield,
  Store,
  Trash2,
} from "lucide-react";
import { callOperation } from "../api/operations";
import { sessionSettings } from "../app/browserStorage";
import { draftRegistry } from "../app/draftRegistry";
import { queryKeys } from "../app/queryKeys";
import { useResourceMutation, useResourceQuery } from "../app/resourceQueries";
import { useTimeFormat } from "../app/useTimeFormat";
import QueryStatus from "../components/QueryStatus";
import { useAuth } from "../contexts/AuthContext";
import { useDialog } from "../contexts/DialogContext";
import { useToast } from "../contexts/ToastContext";
import PluginCredentialsEditor from "../features/plugins/PluginCredentialsEditor";
import { triggerBlobDownload } from "../utils/download";

const READINESS_LABELS = {
  configured: "Configured",
  incomplete: "Incomplete",
  invalid: "Invalid",
  corrupt: "Corrupt",
  unconfigured: "Not configured",
};

export default function Credentials() {
  const [params, setParams] = useSearchParams();
  const tabParam = params.get("tab");
  const activeTab =
    tabParam === "plugins"
      ? "plugins"
      : tabParam === "sources"
        ? "sources"
        : "host";
  const selectedPluginParam = params.get("plugin") || "";
  const showHidden = sessionSettings.getItem("show_hidden_flag") === "true";

  const { access } = useAuth();
  const { addToast } = useToast();
  const { confirmAction } = useDialog();
  const time = useTimeFormat();

  const hostQuery = useResourceQuery("hostCredentials");
  const pluginsQuery = useResourceQuery("pluginCredentialsList");
  const listSourcesAccess = access?.("list_marketplace_sources")?.state;
  const manageSourcesAccess = access?.("update_marketplace_source")?.state;
  const canReadSources =
    listSourcesAccess !== "denied" && listSourcesAccess !== "unsupported";
  const canManageSources =
    manageSourcesAccess !== "denied" && manageSourcesAccess !== "unsupported";
  const sourcesQuery = useResourceQuery("marketplaceSources", undefined, {
    enabled: canReadSources && (showHidden || activeTab === "sources"),
  });
  const [downloadingKeyId, setDownloadingKeyId] = useState(null);
  const [sourceTokens, setSourceTokens] = useState({});
  const [savingSourceId, setSavingSourceId] = useState(null);

  const rotateAccess = access?.("rotate_host_credential")?.state;
  const kitAccess = access?.("download_credential_backup_emergency_kit")?.state;
  const canRotate = rotateAccess !== "denied" && rotateAccess !== "unsupported";
  const canDownloadKit = kitAccess !== "denied" && kitAccess !== "unsupported";

  const rotateMutation = useResourceMutation(
    (credentialKind, { session }) =>
      callOperation("rotate_host_credential", {
        path: { credential_kind: credentialKind },
        session,
      }),
    [queryKeys.hostCredentials()],
  );
  const updateSourceTokenMutation = useResourceMutation(
    ({ sourceId, body }, { session, signal }) =>
      callOperation("update_marketplace_source", {
        path: { source_id: sourceId },
        body,
        session,
        signal,
      }),
    [queryKeys.marketplaceSources()],
  );

  const remoteSources = (sourcesQuery.data ?? []).filter(
    (src) => src.source_type === "github" || src.source_type === "http_catalog",
  );
  const showSourcesTab =
    canReadSources &&
    (showHidden || activeTab === "sources" || remoteSources.length > 0);

  const pluginItems = pluginsQuery.data ?? [];
  const selectedPlugin =
    pluginItems.find((item) => item.plugin_id === selectedPluginParam)
      ?.plugin_id ??
    pluginItems[0]?.plugin_id ??
    "";

  async function selectTab(nextTab) {
    if (nextTab !== activeTab && draftRegistry.dirty()) {
      if (!(await confirmAction("Discard unsaved credential changes?"))) return;
    }
    if (nextTab === "plugins") {
      setParams(
        selectedPlugin
          ? { tab: "plugins", plugin: selectedPlugin }
          : { tab: "plugins" },
      );
    } else if (nextTab === "sources") {
      setParams({ tab: "sources" });
    } else {
      setParams({});
    }
  }

  async function handleSaveSourceToken(source) {
    const token = (sourceTokens[source.id] || "").trim();
    if (!token || !canManageSources) return;
    setSavingSourceId(source.id);
    try {
      await updateSourceTokenMutation.mutateAsync({
        sourceId: source.id,
        body: { token },
      });
      setSourceTokens((prev) => ({ ...prev, [source.id]: "" }));
      addToast(`Updated token for source "${source.name}".`, "success");
    } catch (error) {
      addToast(error.message || "Failed to update source token.", "error");
    } finally {
      setSavingSourceId(null);
    }
  }

  async function handleClearSourceToken(source) {
    if (!canManageSources) return;
    const confirmed = await confirmAction({
      title: `Remove Token for "${source.name}"`,
      message:
        "Remove the stored authentication token for this marketplace source? Private repositories or authenticated catalogs will fail to sync until a new token is saved.",
      confirmLabel: "Remove Token",
      variant: "danger",
    });
    if (!confirmed) return;
    setSavingSourceId(source.id);
    try {
      await updateSourceTokenMutation.mutateAsync({
        sourceId: source.id,
        body: { clear_token: true },
      });
      setSourceTokens((prev) => ({ ...prev, [source.id]: "" }));
      addToast(`Removed token for source "${source.name}".`, "success");
    } catch (error) {
      addToast(error.message || "Failed to remove source token.", "error");
    } finally {
      setSavingSourceId(null);
    }
  }

  async function selectPlugin(pluginId) {
    if (pluginId !== selectedPlugin && draftRegistry.dirty()) {
      if (!(await confirmAction("Discard unsaved credential changes?"))) return;
    }
    setParams({ tab: "plugins", plugin: pluginId });
  }

  async function handleRotate(kind) {
    if (!canRotate || rotateMutation.isPending) return;
    const prompts = {
      jwt: {
        title: "Rotate JWT Signing Key",
        message:
          "Rotating the JWT signing key immediately invalidates all active login sessions and disconnects browser sessions. You will need to sign in again. Integration tokens are unaffected.",
        confirmLabel: "Rotate JWT Key",
        variant: "danger",
      },
      mfa: {
        title: "Rotate MFA Encryption Key",
        message:
          "Generate a new MFA encryption key and atomically re-encrypt all stored authenticator secrets in the database. Existing authenticator apps will continue working.",
        confirmLabel: "Rotate MFA Key",
        variant: "danger",
      },
      backup: {
        title: "Rotate Backup Encryption Key",
        message:
          "Generate a new active backup encryption key? All previous keys will be retained in the keyring so older archives remain decryptable.",
        confirmLabel: "Generate New Key",
        variant: "primary",
      },
    };
    const confirmed = await confirmAction(prompts[kind]);
    if (!confirmed) return;
    try {
      const result = await rotateMutation.mutateAsync(kind);
      if (kind === "jwt") {
        addToast(
          `JWT signing key rotated (${result?.sessions_revoked ?? 0} session(s) revoked). Please sign in again.`,
          "success",
        );
      } else if (kind === "mfa") {
        addToast(
          `MFA key rotated (${result?.reencrypted_accounts ?? 0} account(s) re-encrypted).`,
          "success",
        );
      } else {
        addToast(
          `Backup key rotated (active key: ${result?.active_key_id ?? "updated"}).`,
          "success",
        );
      }
    } catch (error) {
      addToast(error.message || `Could not rotate ${kind} key.`, "error");
    }
  }

  async function handleDownloadEmergencyKit(keyId) {
    if (!canDownloadKit || downloadingKeyId) return;
    setDownloadingKeyId(keyId);
    try {
      const blob = await callOperation(
        "download_credential_backup_emergency_kit",
        {
          path: { key_id: keyId },
          responseType: "blob",
        },
      );
      triggerBlobDownload(blob, "bsm-backup-emergency-kit.txt");
      addToast("Backup emergency kit downloaded.", "success");
    } catch (error) {
      addToast(
        error.message || "Could not download backup emergency kit.",
        "error",
      );
    } finally {
      setDownloadingKeyId(null);
    }
  }

  const jwt = hostQuery.data?.jwt;
  const mfa = hostQuery.data?.mfa;
  const backup = hostQuery.data?.backup;

  return (
    <div className="container">
      <div className="header">
        <h1>Credentials</h1>
        <button
          type="button"
          className="action-button secondary"
          disabled={
            hostQuery.isFetching ||
            pluginsQuery.isFetching ||
            sourcesQuery.isFetching
          }
          onClick={() => {
            void hostQuery.refetch();
            void pluginsQuery.refetch();
            if (showSourcesTab) void sourcesQuery.refetch();
          }}
        >
          <RefreshCw size={16} aria-hidden="true" />
          Refresh
        </button>
      </div>

      <div className="tabs" role="tablist" aria-label="Credential categories">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "host"}
          className={`tab-button ${activeTab === "host" ? "active" : ""}`}
          onClick={() => void selectTab("host")}
        >
          <Shield size={16} aria-hidden="true" />
          Host Keys
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "plugins"}
          className={`tab-button ${activeTab === "plugins" ? "active" : ""}`}
          onClick={() => void selectTab("plugins")}
        >
          <Plug size={16} aria-hidden="true" />
          Plugin Credentials ({pluginItems.length})
        </button>
        {showSourcesTab && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "sources"}
            className={`tab-button ${activeTab === "sources" ? "active" : ""}`}
            onClick={() => void selectTab("sources")}
          >
            <Store size={16} aria-hidden="true" />
            BSM Marketplace Sources ({remoteSources.length})
          </button>
        )}
      </div>

      {activeTab === "host" && (
        <div role="tabpanel" aria-label="Host Keys">
          <QueryStatus query={hostQuery} />
          {hostQuery.data && (
            <>
              <section className="settings-group">
                <div className="plugin-editor-heading">
                  <div className="plugin-credentials-title">
                    <h3>
                      <KeyRound size={18} aria-hidden="true" />
                      JWT Signing Key
                    </h3>
                    <span
                      className={`plugin-credential-badge ${
                        jwt?.error
                          ? "plugin-credential-error"
                          : jwt?.configured
                            ? "plugin-credential-configured"
                            : "plugin-credential-unset"
                      }`}
                    >
                      {jwt?.error
                        ? "Corrupt"
                        : jwt?.configured
                          ? "Configured"
                          : "Not initialized"}
                    </span>
                  </div>
                  {canRotate && (
                    <button
                      type="button"
                      className="action-button secondary danger-button"
                      disabled={rotateMutation.isPending}
                      onClick={() => void handleRotate("jwt")}
                    >
                      <RefreshCw size={16} aria-hidden="true" />
                      Rotate JWT Key
                    </button>
                  )}
                </div>
                <p className="form-help-text">
                  Signs interactive login session tokens (
                  <code>credentials/jwt.key</code>). Rotating immediately signs
                  out all active login sessions.
                </p>
                {jwt?.error ? (
                  <p className="form-help-text" role="alert">
                    <AlertTriangle size={14} aria-hidden="true" /> {jwt.error}
                  </p>
                ) : (
                  <div className="credentials-meta-grid">
                    <div>
                      <span className="form-help-text">Fingerprint</span>
                      <div>
                        <code>{jwt?.fingerprint || "—"}</code>
                      </div>
                    </div>
                    <div>
                      <span className="form-help-text">Active sessions</span>
                      <div>{jwt?.active_sessions_count ?? 0}</div>
                    </div>
                    <div>
                      <span className="form-help-text">Last updated</span>
                      <div>
                        {jwt?.updated_at ? time.format(jwt.updated_at) : "—"}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              <section className="settings-group">
                <div className="plugin-editor-heading">
                  <div className="plugin-credentials-title">
                    <h3>
                      <Lock size={18} aria-hidden="true" />
                      MFA Encryption Key
                    </h3>
                    <span
                      className={`plugin-credential-badge ${
                        mfa?.error
                          ? "plugin-credential-error"
                          : mfa?.configured
                            ? "plugin-credential-configured"
                            : "plugin-credential-unset"
                      }`}
                    >
                      {mfa?.error
                        ? "Corrupt"
                        : mfa?.configured
                          ? "Configured"
                          : "Not initialized"}
                    </span>
                  </div>
                  {canRotate && (
                    <button
                      type="button"
                      className="action-button secondary"
                      disabled={rotateMutation.isPending}
                      onClick={() => void handleRotate("mfa")}
                    >
                      <RefreshCw size={16} aria-hidden="true" />
                      Rotate MFA Key
                    </button>
                  )}
                </div>
                <p className="form-help-text">
                  Encrypts stored TOTP authenticator secrets in the database (
                  <code>credentials/mfa.key</code>). Rotation re-encrypts all
                  enrolled accounts atomically.
                </p>
                {mfa?.error ? (
                  <p className="form-help-text" role="alert">
                    <AlertTriangle size={14} aria-hidden="true" /> {mfa.error}
                  </p>
                ) : (
                  <div className="credentials-meta-grid">
                    <div>
                      <span className="form-help-text">Fingerprint</span>
                      <div>
                        <code>{mfa?.fingerprint || "—"}</code>
                      </div>
                    </div>
                    <div>
                      <span className="form-help-text">Enrolled accounts</span>
                      <div>{mfa?.enrolled_accounts_count ?? 0}</div>
                    </div>
                    <div>
                      <span className="form-help-text">Last updated</span>
                      <div>
                        {mfa?.updated_at ? time.format(mfa.updated_at) : "—"}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              <section className="settings-group">
                <div className="plugin-editor-heading">
                  <div className="plugin-credentials-title">
                    <h3>
                      <Shield size={18} aria-hidden="true" />
                      Backup Encryption Keyring
                    </h3>
                    <span
                      className={`plugin-credential-badge ${
                        backup?.error
                          ? "plugin-credential-error"
                          : backup?.configured
                            ? "plugin-credential-configured"
                            : "plugin-credential-unset"
                      }`}
                    >
                      {backup?.error
                        ? "Corrupt"
                        : backup?.configured
                          ? `${backup?.key_count ?? 0} key(s)`
                          : "Not initialized"}
                    </span>
                  </div>
                  {canRotate && (
                    <button
                      type="button"
                      className="action-button secondary"
                      disabled={rotateMutation.isPending}
                      onClick={() => void handleRotate("backup")}
                    >
                      <RefreshCw size={16} aria-hidden="true" />
                      Generate / Rotate Key
                    </button>
                  )}
                </div>
                <p className="form-help-text">
                  Encrypts portable server and application backup archives (
                  <code>credentials/backup.key</code>). Previous keys are
                  retained so older backups remain decryptable.
                </p>
                {backup?.error ? (
                  <p className="form-help-text" role="alert">
                    <AlertTriangle size={14} aria-hidden="true" />{" "}
                    {backup.error}
                  </p>
                ) : (backup?.keys ?? []).length > 0 ? (
                  <div className="credentials-keyring-list">
                    {(backup?.keys ?? []).map((entry) => (
                      <div className="backup-destination" key={entry.key_id}>
                        <div>
                          <code>
                            {entry.key_id}
                            {backup.active_key_id === entry.key_id
                              ? " (active)"
                              : ""}
                          </code>
                          {entry.created_at && (
                            <div className="form-help-text">
                              Created {time.format(entry.created_at)}
                            </div>
                          )}
                        </div>
                        {canDownloadKit && (
                          <button
                            type="button"
                            className="action-button secondary"
                            disabled={downloadingKeyId === entry.key_id}
                            onClick={() =>
                              void handleDownloadEmergencyKit(entry.key_id)
                            }
                          >
                            <Download size={15} aria-hidden="true" />
                            {downloadingKeyId === entry.key_id
                              ? "Downloading…"
                              : "Download Emergency Kit"}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="form-help-text">
                    No backup encryption keys have been generated yet.
                  </p>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {activeTab === "plugins" && (
        <div role="tabpanel" aria-label="Plugin Credentials">
          <QueryStatus query={pluginsQuery} />
          {pluginItems.length > 0 ? (
            <>
              <div
                className="tabs"
                role="tablist"
                aria-label="Plugins with credentials"
              >
                {pluginItems.map((item) => (
                  <button
                    key={item.plugin_id}
                    type="button"
                    role="tab"
                    aria-selected={selectedPlugin === item.plugin_id}
                    className={`tab-button ${selectedPlugin === item.plugin_id ? "active" : ""}`}
                    onClick={() => void selectPlugin(item.plugin_id)}
                  >
                    {item.plugin_id}{" "}
                    <span className="form-help-text">
                      ({READINESS_LABELS[item.readiness] ?? item.readiness})
                    </span>
                  </button>
                ))}
              </div>
              {selectedPlugin && (
                <PluginCredentialsEditor
                  key={selectedPlugin}
                  name={selectedPlugin}
                />
              )}
            </>
          ) : (
            !pluginsQuery.isFetching && (
              <p className="form-help-text">
                No enabled plugins declare a credentials model.
              </p>
            )
          )}
        </div>
      )}

      {activeTab === "sources" && showSourcesTab && (
        <div role="tabpanel" aria-label="BSM Marketplace Sources">
          <QueryStatus query={sourcesQuery} />
          {remoteSources.length > 0
            ? remoteSources.map((src) => {
                const isSaving = savingSourceId === src.id;
                return (
                  <section className="settings-group" key={src.id}>
                    <div className="plugin-editor-heading">
                      <div className="plugin-credentials-title">
                        <h3>
                          {src.source_type === "github" ? (
                            <GitBranch size={18} aria-hidden="true" />
                          ) : (
                            <Globe size={18} aria-hidden="true" />
                          )}
                          {src.name}
                        </h3>
                        <span
                          className={`plugin-credential-badge ${
                            src.has_credentials
                              ? "plugin-credential-configured"
                              : "plugin-credential-unset"
                          }`}
                        >
                          {src.has_credentials
                            ? "Configured"
                            : "Not configured"}
                        </span>
                      </div>
                      {canManageSources && src.has_credentials && (
                        <button
                          type="button"
                          className="action-button secondary danger-button"
                          disabled={isSaving}
                          onClick={() => void handleClearSourceToken(src)}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                          Remove Token
                        </button>
                      )}
                    </div>
                    <p className="form-help-text">
                      <code>{src.location}</code> —{" "}
                      {src.source_type === "github"
                        ? "GitHub Personal Access Token for private repositories."
                        : "Bearer token for authenticated HTTP/HTTPS catalogs."}
                    </p>
                    {canManageSources && (
                      <div className="plugin-credential-input-row">
                        <input
                          className="form-input"
                          type="password"
                          autoComplete="new-password"
                          aria-label={`Token for ${src.name}`}
                          placeholder={
                            src.has_credentials
                              ? "Enter a new token to rotate…"
                              : src.source_type === "github"
                                ? "ghp_..."
                                : "Bearer token…"
                          }
                          value={sourceTokens[src.id] || ""}
                          disabled={isSaving}
                          onChange={(e) =>
                            setSourceTokens((prev) => ({
                              ...prev,
                              [src.id]: e.target.value,
                            }))
                          }
                        />
                        <button
                          type="button"
                          className="action-button"
                          disabled={
                            isSaving || !(sourceTokens[src.id] || "").trim()
                          }
                          onClick={() => void handleSaveSourceToken(src)}
                        >
                          {isSaving
                            ? "Saving…"
                            : src.has_credentials
                              ? "Rotate Token"
                              : "Save Token"}
                        </button>
                      </div>
                    )}
                  </section>
                );
              })
            : !sourcesQuery.isFetching && (
                <p className="form-help-text">
                  No remote GitHub or HTTP catalog BSM Marketplace sources are
                  configured.
                </p>
              )}
        </div>
      )}
    </div>
  );
}
