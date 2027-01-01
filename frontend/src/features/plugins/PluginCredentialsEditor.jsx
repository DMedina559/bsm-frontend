import { useEffect, useId, useState } from "react";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { callOperation } from "../../api/operations";
import { draftRegistry } from "../../app/draftRegistry";
import { queryKeys } from "../../app/queryKeys";
import {
  useResourceMutation,
  useResourceQuery,
} from "../../app/resourceQueries";
import { useTimeFormat } from "../../app/useTimeFormat";
import Modal from "../../components/Modal";
import QueryStatus from "../../components/QueryStatus";
import { useAuth } from "../../contexts/AuthContext";
import { useDialog } from "../../contexts/DialogContext";
import { useToast } from "../../contexts/ToastContext";

function resolveFieldSchema(schema, original) {
  let field = original ?? {};
  if (field?.$ref?.startsWith("#/$defs/")) {
    field = schema?.$defs?.[field.$ref.slice(8)] ?? field;
  }
  if (Array.isArray(field.anyOf)) {
    const nonNull = field.anyOf.find((item) => item?.type !== "null");
    if (nonNull) {
      const resolvedBranch = nonNull.$ref?.startsWith("#/$defs/")
        ? (schema?.$defs?.[nonNull.$ref.slice(8)] ?? nonNull)
        : nonNull;
      field = { ...field, ...resolvedBranch };
    }
  }
  return field;
}

const READINESS_META = {
  configured: {
    label: "Configured",
    className: "plugin-credential-configured",
  },
  incomplete: { label: "Incomplete", className: "plugin-credential-warning" },
  invalid: { label: "Invalid", className: "plugin-credential-error" },
  corrupt: { label: "Corrupt", className: "plugin-credential-error" },
  unconfigured: {
    label: "Not configured",
    className: "plugin-credential-unset",
  },
};

/** @param {{ name: string }} props */
export default function PluginCredentialsEditor({ name }) {
  const fieldId = useId();
  const { access } = useAuth();
  const { addToast } = useToast();
  const { confirmAction } = useDialog();
  const time = useTimeFormat();

  const query = useResourceQuery("pluginCredentials", name);
  const [draftValues, setDraftValues] = useState({});
  const [visibleFields, setVisibleFields] = useState({});
  const [revealedSecrets, setRevealedSecrets] = useState(null);
  const [copiedField, setCopiedField] = useState(null);

  const updateAccess = access?.("update_plugin_credentials")?.state;
  const deleteAccess = access?.("delete_plugin_credentials")?.state;
  const generateAccess = access?.("generate_plugin_credentials")?.state;
  const canUpdate = updateAccess !== "denied" && updateAccess !== "unsupported";
  const canDelete = deleteAccess !== "denied" && deleteAccess !== "unsupported";
  const canGenerate =
    generateAccess !== "denied" && generateAccess !== "unsupported";

  const hasDraft = Object.values(draftValues).some(
    (value) => typeof value === "string" && value.length > 0,
  );

  useEffect(() => {
    if (hasDraft) return draftRegistry.register();
  }, [hasDraft]);

  const invalidations = [
    queryKeys.pluginCredentials(name),
    queryKeys.pluginCredentialsList(),
    queryKeys.plugins(),
  ];

  const updateMutation = useResourceMutation(
    ({ credentials, replace = false }, { session }) =>
      callOperation("update_plugin_credentials", {
        path: { plugin_name: name },
        body: { credentials, replace },
        session,
      }),
    invalidations,
  );

  const deleteMutation = useResourceMutation(
    (field, { session }) =>
      callOperation("delete_plugin_credentials", {
        path: { plugin_name: name },
        ...(field ? { query: { field } } : {}),
        session,
      }),
    invalidations,
  );

  const generateMutation = useResourceMutation(
    ({ fields, force = false }, { session }) =>
      callOperation("generate_plugin_credentials", {
        path: { plugin_name: name },
        body: { fields, force },
        session,
      }),
    invalidations,
  );

  const busy =
    query.isFetching ||
    updateMutation.isPending ||
    deleteMutation.isPending ||
    generateMutation.isPending;

  const schema = query.data?.credentials_schema ?? null;
  const fieldStatuses = query.data?.fields ?? {};
  const properties = schema?.properties ?? {};
  const propertyEntries = Object.entries(properties);
  const anyConfigured = Object.values(fieldStatuses).some(
    (status) => status?.configured,
  );
  const readiness = query.data?.readiness ?? "unconfigured";
  const readinessBadge =
    READINESS_META[readiness] ?? READINESS_META.unconfigured;

  async function handleSave(event) {
    event.preventDefault();
    if (!canUpdate || busy) return;
    const payload = Object.fromEntries(
      Object.entries(draftValues).filter(
        ([, value]) => typeof value === "string" && value.length > 0,
      ),
    );
    if (!Object.keys(payload).length) return;
    try {
      await updateMutation.mutateAsync({
        credentials: payload,
        replace: false,
      });
      setDraftValues({});
      setVisibleFields({});
      addToast("Plugin credentials saved.", "success");
    } catch (error) {
      addToast(error.message || "Could not save credentials.", "error");
    }
  }

  async function handleGenerateField(fieldName, label, alreadyConfigured) {
    if (!canGenerate || busy) return;
    if (alreadyConfigured) {
      const confirmed = await confirmAction({
        title: `Regenerate ${label}`,
        message: `Replace the existing stored secret for "${label}" in plugin "${name}" with a newly generated value?`,
        confirmLabel: "Regenerate Secret",
        variant: "danger",
      });
      if (!confirmed) return;
    }
    try {
      const result = await generateMutation.mutateAsync({
        fields: [fieldName],
        force: alreadyConfigured,
      });
      const revealed = result?.revealed ?? {};
      if (Object.keys(revealed).length > 0) {
        setRevealedSecrets(revealed);
        setCopiedField(null);
      }
      addToast(
        alreadyConfigured ? `Regenerated "${label}".` : `Generated "${label}".`,
        "success",
      );
    } catch (error) {
      addToast(error.message || "Could not generate credential.", "error");
    }
  }

  async function handleDeleteField(fieldName, label) {
    if (!canDelete || busy) return;
    const confirmed = await confirmAction({
      title: `Delete ${label}`,
      message: `Permanently delete the stored credential "${label}" for plugin "${name}"?`,
      confirmLabel: "Delete Credential",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      await deleteMutation.mutateAsync(fieldName);
      setDraftValues((prev) => {
        const next = { ...prev };
        delete next[fieldName];
        return next;
      });
      addToast(`Credential "${label}" deleted.`, "success");
    } catch (error) {
      addToast(error.message || "Could not delete credential.", "error");
    }
  }

  async function handleDeleteAll() {
    if (!canDelete || busy) return;
    const confirmed = await confirmAction({
      title: "Delete All Credentials",
      message: `Permanently delete all stored credentials for plugin "${name}"?`,
      confirmLabel: "Delete All",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      await deleteMutation.mutateAsync(undefined);
      setDraftValues({});
      setVisibleFields({});
      addToast("All plugin credentials deleted.", "success");
    } catch (error) {
      addToast(error.message || "Could not delete credentials.", "error");
    }
  }

  async function handleRefresh() {
    if (hasDraft) {
      const ok = await confirmAction(
        "Discard unsaved credential inputs and refresh?",
      );
      if (!ok) return;
    }
    setDraftValues({});
    setVisibleFields({});
    await query.refetch();
  }

  async function handleCopyRevealed(fieldName, value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldName);
      addToast("Secret copied to clipboard.", "success");
    } catch {
      addToast("Could not copy to clipboard.", "error");
    }
  }

  return (
    <section
      className="settings-group plugin-credentials-section"
      aria-label={`${name} credentials`}
    >
      <QueryStatus query={query} />
      <div className="plugin-editor-heading">
        <div className="plugin-credentials-title">
          <h3>
            <KeyRound size={18} aria-hidden="true" />
            {name} Credentials
          </h3>
          {query.data && (
            <span
              className={`plugin-credential-badge ${readinessBadge.className}`}
            >
              {readinessBadge.label}
            </span>
          )}
        </div>
        <div className="plugin-credentials-header-actions">
          {query.data?.updated_at && (
            <span className="form-help-text plugin-credentials-updated">
              Updated {time.format(query.data.updated_at)}
            </span>
          )}
          <button
            type="button"
            className="action-button secondary"
            disabled={busy}
            onClick={() => void handleRefresh()}
          >
            <RefreshCw size={16} aria-hidden="true" />
            Refresh
          </button>
          {canDelete && anyConfigured && (
            <button
              type="button"
              className="action-button secondary danger-button"
              disabled={busy}
              onClick={() => void handleDeleteAll()}
            >
              <Trash2 size={16} aria-hidden="true" />
              Delete All
            </button>
          )}
        </div>
      </div>

      <p className="form-help-text plugin-credentials-notice">
        Stored secrets are write-only and never displayed after saving. Leave
        configured fields blank to keep their existing values, enter a new value
        to replace them, or generate fields that support automatic generation.
      </p>

      {query.data && (
        <form onSubmit={handleSave}>
          <fieldset className="form-fields" disabled={busy || !canUpdate}>
            <div className="settings-grid">
              {propertyEntries.map(([fieldName, originalProp]) => {
                const field = resolveFieldSchema(schema, originalProp);
                const status = fieldStatuses[fieldName] ?? {
                  configured: false,
                  required: Boolean(schema?.required?.includes(fieldName)),
                  generatable: Boolean(field?.["x-bsm-generate"]),
                };
                const label =
                  originalProp?.title ||
                  field.title ||
                  fieldName.replace(/_/g, " ");
                const inputId = `${fieldId}-cred-${fieldName}`;
                const helpId = `${fieldId}-cred-help-${fieldName}`;
                const isVisible = Boolean(visibleFields[fieldName]);
                const currentValue = draftValues[fieldName] ?? "";

                return (
                  <div className="setting-item" key={fieldName}>
                    <div className="plugin-credential-field-header">
                      <label className="form-label" htmlFor={inputId}>
                        {label}
                        {status.required && (
                          <span
                            className="plugin-credential-required"
                            aria-hidden="true"
                          >
                            {" "}
                            *
                          </span>
                        )}
                      </label>
                      <div className="plugin-credential-field-meta">
                        <span
                          className={`plugin-credential-badge ${
                            status.configured
                              ? "plugin-credential-configured"
                              : "plugin-credential-unset"
                          }`}
                        >
                          {status.configured ? "Configured" : "Not set"}
                        </span>
                        {canGenerate && status.generatable && (
                          <button
                            type="button"
                            className="action-button secondary plugin-credential-clear-btn"
                            disabled={busy}
                            aria-label={
                              status.configured
                                ? `Regenerate ${label}`
                                : `Generate ${label}`
                            }
                            onClick={() =>
                              void handleGenerateField(
                                fieldName,
                                label,
                                Boolean(status.configured),
                              )
                            }
                          >
                            <Sparkles size={14} aria-hidden="true" />
                            {status.configured ? "Regenerate" : "Generate"}
                          </button>
                        )}
                        {canDelete && status.configured && (
                          <button
                            type="button"
                            className="action-button secondary danger-button plugin-credential-clear-btn"
                            disabled={busy}
                            aria-label={`Delete ${label}`}
                            onClick={() =>
                              void handleDeleteField(fieldName, label)
                            }
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="plugin-credential-input-row">
                      <input
                        id={inputId}
                        className="form-input"
                        type={isVisible ? "text" : "password"}
                        value={currentValue}
                        autoComplete="new-password"
                        spellCheck={false}
                        placeholder={
                          status.configured
                            ? "Configured — enter a new value to replace"
                            : "Enter value…"
                        }
                        required={status.required && !status.configured}
                        minLength={field.minLength}
                        maxLength={field.maxLength}
                        pattern={field.pattern}
                        aria-describedby={
                          field.description ? helpId : undefined
                        }
                        onChange={(event) =>
                          setDraftValues((prev) => ({
                            ...prev,
                            [fieldName]: event.target.value,
                          }))
                        }
                      />
                      <button
                        type="button"
                        className="icon-button plugin-credential-visibility-btn"
                        aria-label={
                          isVisible ? `Hide ${label}` : `Show ${label}`
                        }
                        aria-pressed={isVisible}
                        disabled={busy}
                        onClick={() =>
                          setVisibleFields((prev) => ({
                            ...prev,
                            [fieldName]: !prev[fieldName],
                          }))
                        }
                      >
                        {isVisible ? (
                          <EyeOff size={16} aria-hidden="true" />
                        ) : (
                          <Eye size={16} aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    {field.description && (
                      <small id={helpId} className="form-help-text">
                        {field.description}
                      </small>
                    )}
                  </div>
                );
              })}
            </div>

            {canUpdate && (
              <div className="form-actions">
                <span className="form-help-text">
                  {hasDraft
                    ? "Enter values for fields you want to set or replace."
                    : "No credential changes entered."}
                </span>
                <button
                  className="action-button"
                  type="submit"
                  disabled={!hasDraft || busy}
                >
                  <Save size={16} aria-hidden="true" />
                  {updateMutation.isPending ? "Saving…" : "Save Credentials"}
                </button>
              </div>
            )}
          </fieldset>
        </form>
      )}

      {revealedSecrets && (
        <Modal
          open
          onClose={() => {
            setRevealedSecrets(null);
            setCopiedField(null);
          }}
          title="Generated Secret (Shown Once)"
        >
          <p className="form-help-text">
            Copy and store this value now. It will not be displayed again after
            you close this dialog.
          </p>
          {Object.entries(revealedSecrets).map(([fieldName, secretValue]) => {
            const secretInputId = `revealed-secret-${fieldName}`;
            return (
              <div className="setting-item" key={fieldName}>
                <label className="form-label" htmlFor={secretInputId}>
                  {fieldName}
                </label>
                <div className="plugin-credential-input-row">
                  <input
                    id={secretInputId}
                    className="form-input"
                    type="text"
                    readOnly
                    value={secretValue}
                    onFocus={(event) => event.target.select()}
                  />
                  <button
                    type="button"
                    className="action-button secondary"
                    onClick={() =>
                      void handleCopyRevealed(fieldName, secretValue)
                    }
                  >
                    {copiedField === fieldName ? (
                      <Check size={16} aria-hidden="true" />
                    ) : (
                      <Copy size={16} aria-hidden="true" />
                    )}
                    {copiedField === fieldName ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
            );
          })}
          <div className="modal-actions">
            <button
              type="button"
              className="action-button"
              onClick={() => {
                setRevealedSecrets(null);
                setCopiedField(null);
              }}
            >
              Done
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
