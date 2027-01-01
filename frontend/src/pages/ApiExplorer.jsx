import { useAuth } from "../contexts/AuthContext";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import {
  Braces,
  Upload,
  Download,
  RefreshCw,
  Play,
  Square,
  Search,
  ArrowRight,
  FileJson,
  Network,
} from "lucide-react";
import {
  createExplorerClient,
  executeExplorerOperation,
  loadExplorerSchema,
} from "../api/explorer";
import { sessionSettings } from "../app/browserStorage";
import { triggerBlobDownload } from "../utils/download";
import {
  inspectSchema,
  exampleValue,
  prepareCall,
  resolve,
  objectFields,
  pretty,
  isBinaryField,
  requestBodyMedia,
} from "../features/api-explorer/schema";
import {
  Method,
  CodeView,
  SchemaView,
  SchemaField,
  DataView,
  CopyButton,
} from "../features/api-explorer/views";
import AccessPolicy from "../features/api-explorer/AccessPolicy";
import "../styles/api-explorer.css";

function Explorer() {
  const { user } = useAuth();
  const [schema, setSchema] = useState(null);
  const [source, setSource] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [connectedSource, setConnectedSource] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [operations, setOperations] = useState(
    /** @type {ReturnType<typeof inspectSchema>} */ ([]),
  );
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState("");
  const [view, setView] = useState("operations");
  const [tab, setTab] = useState("request");
  const [bodyMode, setBodyMode] = useState("fields");
  const [responseMode, setResponseMode] = useState("body");
  const [values, setValues] = useState({});
  const [body, setBody] = useState("");
  const [files, setFiles] = useState({});
  const [transferProgress, setTransferProgress] = useState("");
  const [model, setModel] = useState("");
  const [modelSearch, setModelSearch] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [schemaBusy, setSchemaBusy] = useState(false);
  const [requestBusy, setRequestBusy] = useState(false);
  const busy = schemaBusy || requestBusy;
  const schemaControllerRef = useRef(null);
  const requestControllerRef = useRef(null);
  const reloadSchemaRef = useRef(null);
  const connectedRef = useRef(false);
  useEffect(() => {
    const changed = () => {
      if (!connectedRef.current) return;
      schemaControllerRef.current?.abort();
      void reloadSchemaRef.current?.(true);
    };
    window.addEventListener("bsm:access-changed", changed);
    return () => window.removeEventListener("bsm:access-changed", changed);
  }, []);
  const fileInputRef = useRef(null);
  useEffect(
    () => () => {
      schemaControllerRef.current?.abort();
      requestControllerRef.current?.abort();
    },
    [],
  );
  const operation = useMemo(
    () => operations.find((item) => item.id === selected),
    [operations, selected],
  );
  const tags = useMemo(
    () =>
      [
        ...new Set(operations.flatMap((item) => item.definition.tags ?? [])),
      ].sort(),
    [operations],
  );
  const matches = useMemo(() => {
    const query = search.toLowerCase();
    return operations.filter(
      (item) =>
        (!tag || item.definition.tags?.includes(tag)) &&
        `${item.id} ${item.path} ${item.method} ${item.definition.summary} ${item.definition.tags?.join(" ")}`
          .toLowerCase()
          .includes(query),
    );
  }, [operations, tag, search]);
  const groups = useMemo(() => {
    const grouped = new Map();
    for (const item of matches) {
      const name = item.definition.tags?.[0] ?? "Other";
      if (!grouped.has(name)) grouped.set(name, []);
      grouped.get(name).push(item);
    }
    return grouped;
  }, [matches]);
  const client = useMemo(
    () => (schema ? createExplorerClient(schema) : null),
    [schema],
  );
  function load(
    value,
    name = "Pasted JSON",
    preserve = false,
    isConnected = false,
  ) {
    const next = inspectSchema(value);
    if (!isConnected) {
      schemaControllerRef.current?.abort();
      schemaControllerRef.current = null;
      requestControllerRef.current?.abort();
      requestControllerRef.current = null;
      setSchemaBusy(false);
      setRequestBusy(false);
    }
    connectedRef.current = isConnected;
    setConnectedSource(isConnected);
    setSchema(value);
    setOperations(next);
    const keep =
      preserve &&
      next.some(
        (item) =>
          item.id === selected &&
          item.path === operation?.path &&
          item.method === operation?.method,
      );
    setSelected(keep ? selected : (next[0]?.id ?? ""));
    if (!keep) {
      setModel("");
      setValues({});
      setBody("");
      setFiles({});
    }
    setTransferProgress("");
    setResult(null);
    setError("");
    setImportOpen(false);
    setSourceName(name);
    if (!preserve) {
      setTab("request");
      setView("operations");
      setTag("");
      setSearch("");
    }
  }
  async function live(preserve = false) {
    schemaControllerRef.current?.abort();
    setSchemaBusy(true);
    setError("");
    const abort = new AbortController();
    schemaControllerRef.current = abort;
    try {
      const value = await loadExplorerSchema(abort.signal);
      if (abort.signal.aborted) return;
      load(value, "Connected backend", preserve, true);
    } catch (e) {
      if (schemaControllerRef.current === abort) setError(e.message);
    } finally {
      if (schemaControllerRef.current === abort) {
        schemaControllerRef.current = null;
        setSchemaBusy(false);
      }
    }
  }
  useEffect(() => {
    reloadSchemaRef.current = live;
  });
  function choose(id) {
    setSelected(id);
    setValues({});
    setBody("");
    setFiles({});
    setTransferProgress("");
    setBodyMode("fields");
    setResult(null);
    setError("");
    setTab("request");
  }
  function inspectModel(name) {
    setModel(name);
    setModelSearch("");
    setView("models");
  }
  const preview = useMemo(() => {
    try {
      if (operation && client) {
        const options = prepareCall(schema, operation, values, body, files);
        return {
          method: operation.method,
          url: client.resolveOperationUrl(operation.id, options),
          ...options,
        };
      }
    } catch (e) {
      return { validation: e.message };
    }
    return undefined;
  }, [schema, operation, client, values, body, files]);
  function saveResponseFile() {
    if (!result) return;
    const blob =
      result.blob instanceof Blob
        ? result.blob
        : new Blob(
            [
              typeof result.data === "string"
                ? result.data
                : pretty(result.data),
            ],
            {
              type:
                result.headers?.["content-type"] ||
                (typeof result.data === "string"
                  ? "text/plain"
                  : "application/json"),
            },
          );
    const fallbackExt = result.blob instanceof Blob ? "bin" : "json";
    const filename =
      result.filename || `${operation?.id || "response"}.${fallbackExt}`;
    triggerBlobDownload(blob, filename);
  }
  async function execute(event) {
    event.preventDefault();
    requestControllerRef.current?.abort();
    setError("");
    setResult(null);
    setTransferProgress("");
    const abort = new AbortController();
    requestControllerRef.current = abort;
    try {
      const options = prepareCall(schema, operation, values, body, files);
      setRequestBusy(true);
      const response = await executeExplorerOperation(schema, operation.id, {
        ...options,
        signal: abort.signal,
        onUploadProgress: (loaded, total) => {
          if (requestControllerRef.current !== abort) return;
          setTransferProgress(
            total
              ? `Uploading… ${Math.round((loaded / total) * 100)}% (${loaded} / ${total} bytes)`
              : `Uploading… ${loaded} bytes`,
          );
        },
      });
      if (abort.signal.aborted) {
        if (requestControllerRef.current === abort) setError("Cancelled");
        return;
      }
      if (requestControllerRef.current !== abort) return;
      if (response.error) setError(response.error);
      setResult({
        ...response,
        blob: response.data instanceof Blob ? response.data : null,
        filename: response.filename || "",
        data:
          response.data instanceof Blob
            ? {
                binary: true,
                bytes: response.data.size,
                type: response.data.type,
                ...(response.filename ? { filename: response.filename } : {}),
              }
            : response.data,
      });
      setTab("response");
      setResponseMode("body");
    } catch (e) {
      if (requestControllerRef.current === abort) setError(e.message);
    } finally {
      if (requestControllerRef.current === abort) {
        requestControllerRef.current = null;
        setRequestBusy(false);
        setTransferProgress("");
      }
    }
  }
  const { mediaType: bodyMediaType, schema: bodySchema } =
    requestBodyMedia(operation);
  const isJsonBody = bodyMediaType === "application/json";
  const fields = bodySchema ? objectFields(schema, bodySchema) : {};
  let bodyObject;
  try {
    bodyObject = body.trim() ? JSON.parse(body) : {};
  } catch {
    bodyObject = null;
  }
  const fieldMode =
    fields.properties &&
    bodyObject &&
    typeof bodyObject === "object" &&
    !Array.isArray(bodyObject);
  const models = useMemo(
    () => Object.keys(schema?.components?.schemas ?? {}).sort(),
    [schema],
  );
  const selectedModel = schema?.components?.schemas?.[model];
  return (
    <div className="api-explorer">
      <div className="ae-page-header">
        <div>
          <div className="ae-eyebrow">
            <Network size={14} aria-hidden="true" /> Developer tools
          </div>
          <h1>API Explorer</h1>
          <p>Explore the contract. Build a request. Inspect the result.</p>
        </div>
        <div className="ae-header-actions">
          <button
            type="button"
            className="ae-button"
            disabled={busy}
            onClick={() => setImportOpen(!importOpen)}
          >
            <Upload size={15} aria-hidden="true" />
            Import contract
          </button>
          <button
            type="button"
            className="ae-button ae-primary"
            disabled={busy}
            onClick={() => live()}
          >
            <RefreshCw
              size={15}
              aria-hidden="true"
              className={busy ? "ae-spinning" : ""}
            />
            {schema ? "Refresh backend" : "Load connected backend"}
          </button>
        </div>
      </div>
      <input
        ref={fileInputRef}
        className="ae-file-input"
        aria-label="Upload OpenAPI JSON"
        type="file"
        accept=".json,application/json"
        disabled={busy}
        onChange={async (event) => {
          try {
            const file = event.target.files[0];
            if (file) {
              load(JSON.parse(await file.text()), file.name);
            }
          } catch (e) {
            setError(e.message);
          } finally {
            event.target.value = "";
          }
        }}
      />
      {importOpen && (
        <section className="ae-panel ae-import">
          <div className="ae-section-heading">
            <div>
              <h2>Import a contract</h2>
              <p>OpenAPI 3 JSON from a file or the clipboard.</p>
            </div>
            <button
              type="button"
              className="ae-button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              <FileJson size={15} aria-hidden="true" />
              Choose JSON file
            </button>
          </div>
          <label htmlFor="ae-schema-source" className="ae-label">
            OpenAPI JSON
          </label>
          <textarea
            id="ae-schema-source"
            rows={6}
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder={'{ "openapi": "3.1.0", "paths": { … } }'}
          />
          <div className="ae-import-footer">
            <span className="ae-muted">
              Requests use the connected BSM instance, including for imported
              contracts.
            </span>
            <button
              type="button"
              className="ae-button ae-primary"
              disabled={busy || !source.trim()}
              onClick={() => {
                try {
                  load(JSON.parse(source));
                } catch (e) {
                  setError(e.message);
                }
              }}
            >
              Load JSON
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </section>
      )}
      {error && (
        <div role="alert" className="ae-alert">
          {error}
          <button
            type="button"
            className="ae-button"
            onClick={() => setError("")}
          >
            Dismiss
          </button>
        </div>
      )}
      {busy && (
        <div role="status" className="ae-progress">
          <span>{transferProgress || "Request running…"}</span>
          <button
            type="button"
            className="ae-button"
            onClick={() => {
              schemaControllerRef.current?.abort();
              requestControllerRef.current?.abort();
            }}
          >
            <Square size={12} aria-hidden="true" />
            Cancel
          </button>
        </div>
      )}
      {!schema && !importOpen && (
        <section className="ae-panel ae-welcome">
          <div className="ae-welcome-icon">
            <Braces size={32} />
          </div>
          <h2>Your API, in one workspace</h2>
          <p>
            Load the live contract to browse core and plugin endpoints with
            validated inputs and readable responses.
          </p>
          <div className="ae-welcome-steps">
            <span>
              <b>01</b> Discover operations
            </span>
            <span>
              <b>02</b> Build typed requests
            </span>
            <span>
              <b>03</b> Explore responses
            </span>
          </div>
          <small>
            Uses your current session. Executed requests perform real actions.
          </small>
        </section>
      )}
      {schema && (
        <>
          <div className="ae-contract-bar">
            <div className="ae-contract-name">
              <span className="ae-connection-dot" />
              <strong>{schema.info?.title ?? "API contract"}</strong>
              <span className="ae-tag">{schema.info?.version}</span>
              <span className="ae-muted">{sourceName}</span>
            </div>
            <span className="ae-muted">
              OpenAPI {schema.openapi} · {operations.length} operations ·{" "}
              {models.length} models
            </span>
          </div>
          <div
            className="ae-workspace-tabs"
            role="tablist"
            aria-label="Explorer workspace"
          >
            {[
              ["operations", "Operations"],
              ["models", "Models"],
            ].map(([id, label], index, list) => (
              <button
                type="button"
                key={id}
                role="tab"
                aria-selected={view === id}
                tabIndex={view === id ? 0 : -1}
                onClick={() => setView(id)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                    event.preventDefault();
                    const next =
                      list[
                        (index +
                          (event.key === "ArrowRight" ? 1 : -1) +
                          list.length) %
                          list.length
                      ][0];
                    setView(next);
                  } else if (event.key === "Home") {
                    event.preventDefault();
                    setView(list[0][0]);
                  } else if (event.key === "End") {
                    event.preventDefault();
                    setView(list[list.length - 1][0]);
                  }
                }}
              >
                {label}
                <span>
                  {id === "operations" ? operations.length : models.length}
                </span>
              </button>
            ))}
          </div>
          {view === "operations" ? (
            <div className="ae-workspace">
              <aside
                className="ae-panel ae-browser"
                aria-label="Operation browser"
              >
                <label className="ae-search">
                  <Search size={16} />
                  <input
                    aria-label="Search operations"
                    placeholder="Search operations…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
                <select
                  aria-label="Filter by tag"
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                >
                  <option value="">All categories</option>
                  {tags.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
                <div className="ae-browser-count">
                  {matches.length}{" "}
                  {matches.length === 1 ? "operation" : "operations"}
                </div>
                <div className="ae-operation-list">
                  {[...groups].map(([name, items]) => (
                    <section key={name}>
                      <h3>
                        {name}
                        <span>{items.length}</span>
                      </h3>
                      {items.map((item) => (
                        <button
                          type="button"
                          className="ae-operation"
                          aria-label={`${item.method} ${item.id}`}
                          title={`${item.id}\n${item.path}`}
                          disabled={busy}
                          aria-pressed={selected === item.id}
                          key={item.id}
                          onClick={() => choose(item.id)}
                        >
                          <span className="ae-operation-title">
                            <Method method={item.method} />
                            <span>
                              {item.definition.summary ||
                                item.id.replaceAll("_", " ")}
                            </span>
                          </span>
                          <code>{item.path}</code>
                        </button>
                      ))}
                    </section>
                  ))}
                </div>
                {!matches.length && (
                  <p className="ae-empty-small">
                    No operations match your filters.
                  </p>
                )}
              </aside>
              <section className="ae-panel ae-operation-panel">
                {operation ? (
                  <>
                    <div className="ae-operation-header">
                      <div className="ae-eyebrow">
                        {operation.definition.tags?.join(" / ")}
                      </div>
                      <h2>
                        {operation.definition.summary ||
                          operation.id.replaceAll("_", " ")}
                      </h2>
                      <div className="ae-endpoint">
                        <Method method={operation.method} />
                        <code>{operation.path}</code>
                      </div>
                      <div className="ae-operation-id">{operation.id}</div>
                      <AccessPolicy
                        key={operation.id}
                        policy={operation.access}
                        permissions={user?.permissions}
                        connected={connectedSource}
                      />
                      {operation.definition.description && (
                        <p className="ae-description">
                          {operation.definition.description}
                        </p>
                      )}
                    </div>
                    <div
                      className="ae-tabs"
                      role="tablist"
                      aria-label="Operation details"
                    >
                      {[
                        ["request", "Request"],
                        ["response", "Response"],
                        ["schema", "Schema"],
                      ].map(([id, label], index, list) => (
                        <button
                          type="button"
                          key={id}
                          role="tab"
                          aria-selected={tab === id}
                          tabIndex={tab === id ? 0 : -1}
                          onClick={() => setTab(id)}
                          onKeyDown={(event) => {
                            if (
                              event.key === "ArrowRight" ||
                              event.key === "ArrowLeft"
                            ) {
                              event.preventDefault();
                              const next =
                                list[
                                  (index +
                                    (event.key === "ArrowRight" ? 1 : -1) +
                                    list.length) %
                                    list.length
                                ][0];
                              setTab(next);
                            } else if (event.key === "Home") {
                              event.preventDefault();
                              setTab(list[0][0]);
                            } else if (event.key === "End") {
                              event.preventDefault();
                              setTab(list[list.length - 1][0]);
                            }
                          }}
                        >
                          {label}
                          {id === "response" && result?.status && (
                            <span className="ae-tab-status">
                              {result.status}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                    {tab === "request" && (
                      <form onSubmit={execute} className="ae-request">
                        {operation.parameters.length > 0 ? (
                          <div className="ae-form-section">
                            <div className="ae-section-heading">
                              <h3>Parameters</h3>
                              <span className="ae-muted">
                                {operation.parameters.length}{" "}
                                {operation.parameters.length === 1
                                  ? "field"
                                  : "fields"}
                              </span>
                            </div>
                            {operation.parameters.map((parameter) => {
                              const key = `${parameter.in}:${parameter.name}`;
                              return (
                                <SchemaField
                                  key={`${selected}:${key}`}
                                  schema={schema}
                                  spec={parameter.schema ?? {}}
                                  name={parameter.name}
                                  location={parameter.in}
                                  required={parameter.required}
                                  value={values[key]}
                                  disabled={busy}
                                  onChange={(value) =>
                                    setValues({
                                      ...values,
                                      [key]:
                                        value === undefined
                                          ? ""
                                          : typeof value === "string"
                                            ? value
                                            : JSON.stringify(value),
                                    })
                                  }
                                />
                              );
                            })}
                          </div>
                        ) : (
                          <p className="ae-no-parameters">
                            This operation has no parameters.
                          </p>
                        )}
                        {bodySchema && (
                          <div className="ae-form-section">
                            <div className="ae-section-heading">
                              <h3>
                                Request body
                                {operation.request.required && (
                                  <span className="ae-required">required</span>
                                )}
                              </h3>
                              {isJsonBody && (
                                <button
                                  type="button"
                                  className="ae-button"
                                  disabled={busy}
                                  onClick={() =>
                                    setBody(
                                      pretty(exampleValue(schema, bodySchema)),
                                    )
                                  }
                                >
                                  Fill example
                                </button>
                              )}
                            </div>
                            <div className="ae-body-toolbar">
                              <div
                                className="ae-segment"
                                role="group"
                                aria-label="Body editor"
                              >
                                <button
                                  type="button"
                                  aria-pressed={bodyMode === "fields"}
                                  disabled={!fields.properties}
                                  onClick={() => setBodyMode("fields")}
                                >
                                  Fields
                                </button>
                                <button
                                  type="button"
                                  aria-pressed={bodyMode === "json"}
                                  disabled={!isJsonBody}
                                  onClick={() => setBodyMode("json")}
                                >
                                  JSON
                                </button>
                              </div>
                              <span className="ae-type">{bodyMediaType}</span>
                            </div>
                            {(bodyMode === "fields" || !isJsonBody) &&
                            fieldMode ? (
                              Object.entries(fields.properties)
                                .filter(([, raw]) => !raw.readOnly)
                                .map(([name, raw]) => {
                                  const binary = isBinaryField(schema, raw);
                                  return (
                                    <SchemaField
                                      key={`${selected}:${name}`}
                                      schema={schema}
                                      spec={raw}
                                      name={name}
                                      required={fields.required?.includes(name)}
                                      value={
                                        binary ? files[name] : bodyObject[name]
                                      }
                                      disabled={busy}
                                      onChange={(value) => {
                                        if (binary) {
                                          setFiles((prev) => {
                                            const next = { ...prev };
                                            if (!value) delete next[name];
                                            else next[name] = value;
                                            return next;
                                          });
                                          return;
                                        }
                                        const updated = { ...bodyObject };
                                        if (value === undefined)
                                          delete updated[name];
                                        else updated[name] = value;
                                        setBody(pretty(updated));
                                      }}
                                    />
                                  );
                                })
                            ) : (
                              <label className="ae-json-editor">
                                JSON body
                                <textarea
                                  aria-label="JSON body"
                                  disabled={busy}
                                  rows={10}
                                  value={body}
                                  onChange={(e) => setBody(e.target.value)}
                                  spellCheck={false}
                                  placeholder="Enter request JSON"
                                />
                              </label>
                            )}
                          </div>
                        )}
                        {!bodySchema && operation.request.required && (
                          <div className="ae-notice">
                            This operation requires{" "}
                            {Object.keys(operation.request.content ?? {}).join(
                              ", ",
                            )}
                            . View the schema for details.
                          </div>
                        )}
                        <div className="ae-request-footer">
                          <div className="ae-request-target">
                            <span className="ae-muted">Request preview</span>
                            <code>{preview?.url ?? operation.path}</code>
                            {preview?.validation && (
                              <small>{preview.validation}</small>
                            )}
                          </div>
                          <button
                            className="ae-button ae-primary"
                            disabled={busy || !preview || !!preview.validation}
                            type="submit"
                          >
                            <Play size={15} />
                            Execute {operation.method}
                          </button>
                        </div>
                        <p className="ae-action-note">
                          Runs against your connected backend with your current
                          permissions.
                        </p>
                      </form>
                    )}
                    {tab === "response" && (
                      <div className="ae-response">
                        {result ? (
                          <>
                            <div className="ae-response-meta">
                              <span
                                className={`ae-status ${result.status >= 400 || result.error ? "ae-status-error" : ""}`}
                              >
                                {result.status ??
                                  (result.error ? "Failed" : "Complete")}
                              </span>
                              <span>{result.durationMs} ms</span>
                              <span className="ae-type">
                                {result.headers?.["content-type"] ?? "Response"}
                              </span>
                            </div>
                            <div className="ae-response-toolbar">
                              <div
                                className="ae-segment"
                                role="group"
                                aria-label="Response format"
                              >
                                {[
                                  ["body", "Body"],
                                  ["headers", "Headers"],
                                  ["json", "JSON"],
                                ].map(([id, label]) => (
                                  <button
                                    type="button"
                                    key={id}
                                    aria-pressed={responseMode === id}
                                    onClick={() => setResponseMode(id)}
                                  >
                                    {label}
                                  </button>
                                ))}
                              </div>
                              <div className="ae-header-actions">
                                <button
                                  type="button"
                                  className="ae-button"
                                  onClick={saveResponseFile}
                                >
                                  <Download size={14} />
                                  {result.blob instanceof Blob
                                    ? "Download file"
                                    : "Save response"}
                                </button>
                                <CopyButton value={pretty(result.data)} />
                              </div>
                            </div>
                            <h3 className="ae-sr-only">Response</h3>
                            {responseMode === "body" ? (
                              <DataView key={selected} value={result.data} />
                            ) : responseMode === "headers" ? (
                              <DataView value={result.headers ?? {}} />
                            ) : (
                              <CodeView value={result.data} />
                            )}
                          </>
                        ) : (
                          <div className="ae-empty">
                            <ArrowRight size={26} />
                            <h3>No response yet</h3>
                            <p>
                              Execute a request to inspect its status, headers,
                              and data here.
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                    {tab === "schema" && (
                      <div className="ae-contract-details">
                        {bodySchema && (
                          <section>
                            <h3>Request model</h3>
                            <SchemaView
                              schema={schema}
                              value={bodySchema}
                              onModel={inspectModel}
                            />
                          </section>
                        )}
                        <h3>Responses</h3>
                        {Object.entries(
                          operation.definition.responses ?? {},
                        ).map(([status, raw]) => {
                          const response = resolve(schema, raw);
                          return (
                            <details
                              key={status}
                              className="ae-response-schema"
                              open={status.startsWith("2")}
                            >
                              <summary>
                                <span
                                  className={`ae-status ${status.startsWith("2") ? "" : "ae-status-neutral"}`}
                                >
                                  {status}
                                </span>
                                {response.description || "Response"}
                              </summary>
                              {Object.entries(response.content ?? {}).map(
                                ([media, content]) => (
                                  <div key={media}>
                                    <div className="ae-schema-media">
                                      {media}
                                    </div>
                                    <SchemaView
                                      schema={schema}
                                      value={content.schema ?? {}}
                                      onModel={inspectModel}
                                    />
                                  </div>
                                ),
                              )}
                            </details>
                          );
                        })}
                        <details className="ae-raw-contract">
                          <summary>Raw operation JSON</summary>
                          <CodeView value={operation.definition} />
                        </details>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="ae-empty">
                    <Braces size={28} />
                    <h2>Select an operation</h2>
                    <p>
                      Browse an endpoint to see its parameters and response
                      models.
                    </p>
                  </div>
                )}
              </section>
            </div>
          ) : (
            <div className="ae-workspace">
              <aside className="ae-panel ae-browser">
                <label className="ae-search">
                  <Search size={16} />
                  <input
                    aria-label="Search models"
                    placeholder="Search models…"
                    value={modelSearch}
                    onChange={(e) => setModelSearch(e.target.value)}
                  />
                </label>
                <div className="ae-browser-count">{models.length} models</div>
                <div className="ae-operation-list">
                  {models
                    .filter((name) =>
                      name.toLowerCase().includes(modelSearch.toLowerCase()),
                    )
                    .map((name) => (
                      <button
                        type="button"
                        key={name}
                        className="ae-model-item"
                        title={name}
                        aria-pressed={name === model}
                        onClick={() => setModel(name)}
                      >
                        <Braces size={14} />
                        <span>{name}</span>
                      </button>
                    ))}
                </div>
              </aside>
              <section className="ae-panel ae-model-panel">
                {selectedModel ? (
                  <>
                    <div className="ae-operation-header">
                      <div className="ae-eyebrow">Schema model</div>
                      <h2>{model}</h2>
                    </div>
                    <div className="ae-model-content">
                      <SchemaView
                        schema={schema}
                        value={selectedModel}
                        onModel={inspectModel}
                      />
                      <details className="ae-raw-contract">
                        <summary>Raw model JSON</summary>
                        <CodeView value={selectedModel} />
                      </details>
                    </div>
                  </>
                ) : (
                  <div className="ae-empty">
                    <Braces size={28} />
                    <h2>Explore typed models</h2>
                    <p>
                      Select a model to inspect its fields, types, requirements,
                      and defaults.
                    </p>
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
export default function ApiExplorer() {
  const location = useLocation();
  const flag = new URLSearchParams(location.search).get("hidden");
  const enabled =
    flag === "true" ||
    (flag !== "false" &&
      sessionSettings.getItem("show_hidden_flag") === "true");
  return enabled ? <Explorer /> : <Navigate to="/" replace />;
}
