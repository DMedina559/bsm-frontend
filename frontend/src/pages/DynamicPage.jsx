import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useServer } from "../contexts/ServerContext";
import {
  usePluginPage,
  usePluginSubscriptions,
} from "../features/plugins/usePluginPage";
import { usePluginActions } from "../features/plugins/usePluginActions";
import {
  collectInitialFormState,
  validatePluginForm,
} from "../features/plugins/pluginSchema";
import PluginErrorBoundary from "../features/plugins/PluginErrorBoundary";
import PluginRenderer from "../features/plugins/PluginRenderer";
import "../styles/plugin-page.css";

const inlineSchemaIds = new WeakMap();
let nextInlineSchemaId = 0;

function getInlineSchemaId(value) {
  if (!value || typeof value !== "object") return String(value ?? "");
  let id = inlineSchemaIds.get(value);
  if (id === undefined) {
    nextInlineSchemaId += 1;
    id = nextInlineSchemaId;
    inlineSchemaIds.set(value, id);
  }
  return String(id);
}

export default function DynamicPage({
  schemaJson,
  dryRun = false,
  onDryRunAction,
  serverOverride,
  onFormStateChange,
  preserveState = false,
  resetToken,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { selectedServer: contextServer } = useServer();
  const effectiveServer =
    serverOverride !== undefined ? serverOverride : contextServer;
  const query = usePluginPage({
    url: searchParams.get("url"),
    parameters: searchParams.toString(),
    server: effectiveServer,
    inline: schemaJson,
  });

  const [formState, setFormState] = useState(() =>
    collectInitialFormState(query.schema),
  );
  const [fieldErrors, setFieldErrors] = useState({});
  const formStateRef = useRef(formState);
  const [activeModalId, setActiveModalId] = useState(null);
  const lastScopeRef = useRef(query.scope);
  const lastInlineRef = useRef(schemaJson);
  const lastResetTokenRef = useRef(resetToken);

  useEffect(() => {
    const defaults = collectInitialFormState(query.schema);
    const tokenChanged = lastResetTokenRef.current !== resetToken;
    const scopeChanged =
      lastScopeRef.current !== query.scope ||
      tokenChanged ||
      (!preserveState && lastInlineRef.current !== schemaJson);
    if (scopeChanged) {
      lastScopeRef.current = query.scope;
      lastInlineRef.current = schemaJson;
      lastResetTokenRef.current = resetToken;
      formStateRef.current = defaults;
      setFormState(defaults);
      setFieldErrors({});
      setActiveModalId(null);
      return;
    }
    lastInlineRef.current = schemaJson;
    if (query.schema && Object.keys(defaults).length > 0) {
      setFormState((previous) => {
        let changed = false;
        const next = { ...previous };
        for (const [key, value] of Object.entries(defaults)) {
          if (!Object.hasOwn(next, key)) {
            next[key] = value;
            changed = true;
          }
        }
        if (!changed) return previous;
        formStateRef.current = next;
        return next;
      });
    }
  }, [query.scope, query.schema, schemaJson, preserveState, resetToken]);

  useEffect(() => {
    onFormStateChange?.(formState);
  }, [formState, onFormStateChange]);

  const clearFieldErrors = useCallback((keys) => {
    if (!Array.isArray(keys) || keys.length === 0) return;
    setFieldErrors((previous) => {
      if (!keys.some((key) => Object.hasOwn(previous, key))) return previous;
      const updated = { ...previous };
      keys.forEach((key) => {
        delete updated[key];
      });
      return updated;
    });
  }, []);

  const resetFormState = useCallback(() => {
    const defaults = collectInitialFormState(query.schema);
    formStateRef.current = defaults;
    setFormState(defaults);
    setFieldErrors({});
  }, [query.schema]);

  const validateForm = useCallback(() => {
    const result = validatePluginForm(query.schema, formStateRef.current, {
      activeModalId,
    });
    setFieldErrors(result.errors);
    return result;
  }, [query.schema, activeModalId]);

  usePluginSubscriptions(query.schema, effectiveServer, {
    enabled: !dryRun,
  });

  const { handleAction, isPending } = usePluginActions({
    scope: query.scope,
    formState,
    formStateRef,
    setFormState,
    clearFieldErrors,
    resetFormState,
    validateForm,
    selectedServer: effectiveServer,
    query,
    searchParams,
    setSearchParams,
    setActiveModalId,
    dryRun,
    onDryRunAction,
  });

  const handleInputChange = useCallback((id, value) => {
    const next = { ...formStateRef.current, [id]: value };
    formStateRef.current = next;
    setFormState(next);
    setFieldErrors((previous) => {
      if (!Object.hasOwn(previous, id)) return previous;
      const updated = { ...previous };
      delete updated[id];
      return updated;
    });
  }, []);

  if (query.loading) {
    return (
      <div role="status" className="container">
        Loading…
      </div>
    );
  }

  if (query.error) {
    return (
      <div className="container">
        <div className="message message-error plugin-error-banner" role="alert">
          <span>Error: {query.error}</span>
          {query.canRefresh && (
            <button
              type="button"
              className="action-button secondary compact"
              onClick={() => query.refetch()}
            >
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!query.schema || typeof query.schema !== "object") {
    return <div className="container">No schema loaded.</div>;
  }

  const resetKey = preserveState
    ? `${query.scope}:${resetToken ?? "live"}`
    : `${query.scope}:${schemaJson ? getInlineSchemaId(schemaJson) : "remote"}`;

  return (
    <div className="dynamic-page-wrapper">
      {(query.pageMeta?.title || query.pageMeta?.description) && (
        <header className="plugin-page-header">
          {query.pageMeta.title && <h1>{query.pageMeta.title}</h1>}
          {query.pageMeta.description && <p>{query.pageMeta.description}</p>}
        </header>
      )}
      {query.refreshing && (
        <div
          className="plugin-refresh-indicator"
          role="status"
          aria-live="polite"
        >
          Refreshing…
        </div>
      )}
      <PluginErrorBoundary
        resetKey={resetKey}
        onReset={query.canRefresh ? () => query.refetch() : undefined}
      >
        <PluginRenderer
          key={query.scope}
          schema={query.pageNodes}
          selectedServer={effectiveServer}
          formState={formState}
          fieldErrors={fieldErrors}
          handleAction={handleAction}
          handleInputChange={handleInputChange}
          activeModalId={activeModalId}
          setActiveModalId={setActiveModalId}
          isPending={isPending}
          dryRun={dryRun}
          onDryRunAction={onDryRunAction}
        />
      </PluginErrorBoundary>
    </div>
  );
}
