import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ACTION_SPECS,
  COMPONENT_CATALOG,
  COMPONENT_CATEGORIES,
  PLUGIN_ICON_NAMES_LIST,
  getComponentSpec,
} from "./componentCatalog";
import {
  Check,
  Copy,
  Download,
  Info,
  Layers,
  Plus,
  Radio,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";

const CATEGORY_TABS = [
  { id: "all", label: "All" },
  ...COMPONENT_CATEGORIES.map((category) => ({
    id: category.id,
    label: category.label,
  })),
];

const TOPIC_PRESETS = [
  { label: "Logs ({server})", topic: "plugin:demo:{server}:logs" },
  { label: "Stats ({server})", topic: "plugin:demo:{server}:stats" },
  { label: "Events (global)", topic: "plugin:demo:events" },
];

const EMPTY_TOPICS = [];
const EMPTY_INITIAL_VALUES = {};

function parseInitialValueInput(raw) {
  const trimmed = raw.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed === "null") return null;
  if (trimmed !== "" && Number.isFinite(Number(trimmed))) {
    return Number(trimmed);
  }
  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return raw;
    }
  }
  return raw;
}

export default function PlaygroundComponentBuilder({
  pageSettings,
  onPageSettingsChange,
  onInsertComponents,
  onApplyPageSettings,
  onLoadPageSettings,
  onCopySnippet,
}) {
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedTypes, setSelectedTypes] = useState([]);
  const [inspectedType, setInspectedType] = useState(
    COMPONENT_CATALOG[0]?.type ?? null,
  );
  const [copiedType, setCopiedType] = useState(null);
  const copyTimerRef = useRef(null);

  // Page Envelope & WebSocket builder state (persisted via parent when provided)
  const [showPageSettings, setShowPageSettings] = useState(false);
  const [localPageSettings, setLocalPageSettings] = useState({
    title: "",
    description: "",
    refreshInterval: "",
    websocketSubscriptions: [],
    autoAttachTopic: true,
    initialValues: {},
  });
  const settings = pageSettings ?? localPageSettings;
  const updateSettings = (updater) => {
    if (onPageSettingsChange) {
      onPageSettingsChange(updater);
    } else {
      setLocalPageSettings(updater);
    }
  };
  const pageTitle = settings.title ?? "";
  const pageDescription = settings.description ?? "";
  const refreshInterval = settings.refreshInterval ?? "";
  const wsTopics = settings.websocketSubscriptions ?? EMPTY_TOPICS;
  const autoAttachTopic = settings.autoAttachTopic ?? true;
  const initialValues = settings.initialValues ?? EMPTY_INITIAL_VALUES;

  const [topicDraft, setTopicDraft] = useState("");
  const [initKeyDraft, setInitKeyDraft] = useState("");
  const [initValDraft, setInitValDraft] = useState("");

  useEffect(
    () => () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

  const setPageTitle = (val) =>
    updateSettings((prev) => ({ ...prev, title: val }));
  const setPageDescription = (val) =>
    updateSettings((prev) => ({ ...prev, description: val }));
  const setRefreshInterval = (val) =>
    updateSettings((prev) => ({ ...prev, refreshInterval: val }));
  const setAutoAttachTopic = (val) =>
    updateSettings((prev) => ({ ...prev, autoAttachTopic: val }));

  const filteredComponents = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return COMPONENT_CATALOG.filter((comp) => {
      if (category !== "all" && comp.category !== category) return false;
      if (!needle) return true;
      const haystack = [
        comp.type,
        comp.category,
        comp.summary,
        comp.description,
        ...Object.keys(comp.props ?? {}),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [category, query]);

  const inspectedSpec = useMemo(
    () => (inspectedType ? getComponentSpec(inspectedType) : null),
    [inspectedType],
  );

  const pageMeta = useMemo(
    () => ({
      title: pageTitle,
      description: pageDescription,
      refreshInterval:
        refreshInterval === "" ? undefined : Number(refreshInterval),
      websocketSubscriptions: wsTopics,
      initialValues,
    }),
    [pageTitle, pageDescription, refreshInterval, wsTopics, initialValues],
  );

  const configuredCount = useMemo(() => {
    let count = 0;
    if (pageTitle.trim()) count += 1;
    if (pageDescription.trim()) count += 1;
    if (refreshInterval !== "" && Number(refreshInterval) > 0) count += 1;
    if (wsTopics.length > 0) count += 1;
    if (Object.keys(initialValues).length > 0) count += 1;
    return count;
  }, [pageTitle, pageDescription, refreshInterval, wsTopics, initialValues]);

  const toggleSelected = (type) => {
    setSelectedTypes((previous) =>
      previous.includes(type)
        ? previous.filter((item) => item !== type)
        : [...previous, type],
    );
  };

  const addTopic = (rawTopic) => {
    const cleaned = String(rawTopic ?? "").trim();
    if (!cleaned) return;
    updateSettings((prev) => {
      const current = prev.websocketSubscriptions ?? [];
      return current.includes(cleaned)
        ? prev
        : { ...prev, websocketSubscriptions: [...current, cleaned] };
    });
    setTopicDraft("");
  };

  const removeTopic = (topic) => {
    updateSettings((prev) => ({
      ...prev,
      websocketSubscriptions: (prev.websocketSubscriptions ?? []).filter(
        (item) => item !== topic,
      ),
    }));
  };

  const addInitialValue = () => {
    const key = initKeyDraft.trim();
    if (!key) return;
    updateSettings((prev) => ({
      ...prev,
      initialValues: {
        ...(prev.initialValues ?? {}),
        [key]: parseInitialValueInput(initValDraft),
      },
    }));
    setInitKeyDraft("");
    setInitValDraft("");
  };

  const removeInitialValue = (key) => {
    updateSettings((prev) => {
      const next = { ...(prev.initialValues ?? {}) };
      delete next[key];
      return { ...prev, initialValues: next };
    });
  };

  const handleLoadFromSchema = () => {
    const loaded = onLoadPageSettings?.();
    if (!loaded) return;
    updateSettings((prev) => ({
      ...prev,
      title: loaded.title || "",
      description: loaded.description || "",
      refreshInterval:
        loaded.refreshInterval != null ? String(loaded.refreshInterval) : "",
      websocketSubscriptions: Array.isArray(loaded.websocketSubscriptions)
        ? loaded.websocketSubscriptions
        : [],
      initialValues:
        loaded.initialValues && typeof loaded.initialValues === "object"
          ? { ...loaded.initialValues }
          : {},
    }));
  };

  const handleResetPageSettings = () => {
    updateSettings((prev) => ({
      ...prev,
      title: "",
      description: "",
      refreshInterval: "",
      websocketSubscriptions: [],
      initialValues: {},
    }));
    setTopicDraft("");
    setInitKeyDraft("");
    setInitValDraft("");
  };

  const handleCopy = async (spec) => {
    const snippetText = JSON.stringify(spec.snippet, null, 2);
    const copied = await onCopySnippet?.(snippetText, spec.type);
    if (copied === false) return;
    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current);
    }
    setCopiedType(spec.type);
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedType((current) => (current === spec.type ? null : current));
    }, 1500);
  };

  const handleBuildStarter = () => {
    if (selectedTypes.length === 0) return;
    onInsertComponents?.(selectedTypes, {
      mode: "replace",
      wrapInEnvelope: true,
      pageMeta,
      attachSocketTopic: autoAttachTopic,
    });
    setSelectedTypes([]);
  };

  const handleInsertSelected = () => {
    if (selectedTypes.length === 0) return;
    onInsertComponents?.(selectedTypes, {
      mode: "append",
      wrapInEnvelope: false,
      pageMeta,
      attachSocketTopic: autoAttachTopic,
    });
    setSelectedTypes([]);
  };

  return (
    <section
      className="playground-reference"
      aria-label="Plugin component reference"
    >
      <div className="playground-builder-header">
        <div className="playground-builder-title">
          <Layers size={15} aria-hidden="true" />
          <h2>Component Builder &amp; Reference</h2>
          <span className="playground-builder-count">
            {filteredComponents.length} / {COMPONENT_CATALOG.length} components
          </span>
        </div>

        <div className="playground-builder-controls">
          <button
            type="button"
            className={`action-button secondary compact${showPageSettings ? " playground-toggle-active" : ""}`}
            aria-expanded={showPageSettings}
            onClick={() => setShowPageSettings((prev) => !prev)}
          >
            <SlidersHorizontal size={13} aria-hidden="true" />
            Page Settings
            {configuredCount > 0 && (
              <span className="badge primary">{configuredCount}</span>
            )}
          </button>
          <div className="playground-builder-search">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search components"
              placeholder="Filter components or props…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div
            className="playground-builder-categories"
            role="group"
            aria-label="Filter by category"
          >
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`playground-category-pill${category === tab.id ? " active" : ""}`}
                aria-pressed={category === tab.id}
                onClick={() => setCategory(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {showPageSettings && (
        <div
          className="playground-page-settings"
          role="region"
          aria-label="Page envelope and WebSocket settings"
        >
          <div className="playground-page-settings-header">
            <div>
              <h3>Page Envelope &amp; WebSocket Subscriptions</h3>
              <p>
                Configure top-level metadata, live WebSocket subscriptions, and
                initial form values applied when building or updating a page.
              </p>
            </div>
            <div className="playground-page-settings-actions">
              <button
                type="button"
                className="action-button secondary compact"
                onClick={handleLoadFromSchema}
              >
                <Download size={12} aria-hidden="true" />
                Load from Schema
              </button>
              <button
                type="button"
                className="action-button secondary compact"
                onClick={handleResetPageSettings}
              >
                <RotateCcw size={12} aria-hidden="true" />
                Reset
              </button>
              <button
                type="button"
                className="action-button primary compact"
                onClick={() => onApplyPageSettings?.(pageMeta)}
              >
                <Check size={12} aria-hidden="true" />
                Apply Page Settings
              </button>
            </div>
          </div>

          <div className="playground-page-settings-grid">
            <label className="playground-devtools-field">
              <span>Page Title</span>
              <input
                type="text"
                className="form-input"
                aria-label="Page title"
                value={pageTitle}
                onChange={(event) => setPageTitle(event.target.value)}
                placeholder="e.g. Backup Manager"
              />
            </label>
            <label className="playground-devtools-field playground-devtools-field--wide">
              <span>Page Description</span>
              <input
                type="text"
                className="form-input"
                aria-label="Page description"
                value={pageDescription}
                onChange={(event) => setPageDescription(event.target.value)}
                placeholder="Optional subtitle rendered beneath the heading"
              />
            </label>
            <label className="playground-devtools-field playground-devtools-field--narrow">
              <span>Auto-Refresh (sec)</span>
              <input
                type="number"
                min="0"
                step="1"
                className="form-input"
                aria-label="Auto-refresh interval (seconds)"
                value={refreshInterval}
                onChange={(event) => setRefreshInterval(event.target.value)}
                placeholder="Off"
              />
            </label>
          </div>

          <div className="playground-page-settings-subsection">
            <div className="playground-subsection-heading">
              <Radio size={13} aria-hidden="true" />
              <h4>WebSocket Subscriptions</h4>
              <span className="playground-builder-count">
                Supports <code>{"{server}"}</code> placeholder
              </span>
            </div>
            <div className="playground-inline-adder">
              <input
                type="text"
                className="form-input"
                aria-label="WebSocket subscription topic"
                value={topicDraft}
                onChange={(event) => setTopicDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addTopic(topicDraft);
                  }
                }}
                placeholder="e.g. plugin:my_plugin:{server}:logs"
              />
              <button
                type="button"
                className="action-button secondary compact"
                onClick={() => addTopic(topicDraft)}
              >
                <Plus size={12} aria-hidden="true" />
                Subscribe Topic
              </button>
            </div>
            <div className="playground-detected-topics">
              <span>Quick presets:</span>
              {TOPIC_PRESETS.map((preset) => (
                <button
                  key={preset.topic}
                  type="button"
                  className="playground-topic-chip"
                  onClick={() => addTopic(preset.topic)}
                >
                  + {preset.label}
                </button>
              ))}
            </div>
            {wsTopics.length > 0 && (
              <div className="playground-chip-list">
                {wsTopics.map((topic) => (
                  <span key={topic} className="playground-removable-chip">
                    <code>{topic}</code>
                    <button
                      type="button"
                      aria-label={`Remove topic ${topic}`}
                      onClick={() => removeTopic(topic)}
                    >
                      <X size={11} aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <label className="playground-dry-run-toggle">
              <input
                type="checkbox"
                checked={autoAttachTopic}
                onChange={(event) => setAutoAttachTopic(event.target.checked)}
              />
              <span>
                Auto-attach first subscribed topic to inserted streaming widgets
                (<code>LogViewer</code>, <code>Chart</code>,{" "}
                <code>StatCard</code>)
              </span>
            </label>
          </div>

          <div className="playground-page-settings-subsection">
            <div className="playground-subsection-heading">
              <h4>Initial Form Values</h4>
              <span className="playground-builder-count">
                Seeded into <code>initialValues</code> before user input
              </span>
            </div>
            <div className="playground-inline-adder">
              <input
                type="text"
                className="form-input"
                aria-label="Initial value field key"
                value={initKeyDraft}
                onChange={(event) => setInitKeyDraft(event.target.value)}
                placeholder="Field id/name (e.g. enabled)"
              />
              <input
                type="text"
                className="form-input"
                aria-label="Initial field value"
                value={initValDraft}
                onChange={(event) => setInitValDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addInitialValue();
                  }
                }}
                placeholder="Value (true, 10, text, or JSON)"
              />
              <button
                type="button"
                className="action-button secondary compact"
                onClick={addInitialValue}
              >
                <Plus size={12} aria-hidden="true" />
                Add Default
              </button>
            </div>
            {Object.keys(initialValues).length > 0 && (
              <div className="playground-chip-list">
                {Object.entries(initialValues).map(([key, val]) => (
                  <span key={key} className="playground-removable-chip">
                    <code>
                      {key}: {JSON.stringify(val)}
                    </code>
                    <button
                      type="button"
                      aria-label={`Remove initial value ${key}`}
                      onClick={() => removeInitialValue(key)}
                    >
                      <X size={11} aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {selectedTypes.length > 0 && (
        <div
          className="playground-selection-bar"
          role="status"
          aria-live="polite"
        >
          <span className="playground-selection-summary">
            <strong>{selectedTypes.length}</strong> selected:{" "}
            <code>{selectedTypes.join(", ")}</code>
          </span>
          <div className="playground-selection-actions">
            <button
              type="button"
              className="action-button primary compact"
              onClick={handleBuildStarter}
            >
              <Sparkles size={13} aria-hidden="true" />
              Build Starter Page
            </button>
            <button
              type="button"
              className="action-button secondary compact"
              onClick={handleInsertSelected}
            >
              <Plus size={13} aria-hidden="true" />
              Insert into Schema
            </button>
            <button
              type="button"
              className="action-button secondary compact"
              onClick={() => setSelectedTypes([])}
            >
              <X size={13} aria-hidden="true" />
              Clear Selection
            </button>
          </div>
        </div>
      )}

      <div className="playground-builder-body">
        <div className="playground-component-grid">
          {filteredComponents.length === 0 ? (
            <p className="playground-builder-empty">
              No components match &ldquo;{query}&rdquo;.
            </p>
          ) : (
            filteredComponents.map((comp) => {
              const isSelected = selectedTypes.includes(comp.type);
              const isInspected = inspectedType === comp.type;
              return (
                <div
                  key={comp.type}
                  className={`playground-component-card${isSelected ? " selected" : ""}${isInspected ? " inspected" : ""}`}
                >
                  <div className="playground-component-card-top">
                    <label className="playground-component-select">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelected(comp.type)}
                        aria-label={`Select ${comp.type}`}
                      />
                      <span className="playground-component-name">
                        {comp.type}
                      </span>
                    </label>
                    <span className="playground-component-category">
                      {comp.category}
                    </span>
                  </div>
                  <p className="playground-component-summary">{comp.summary}</p>
                  <div className="playground-component-card-actions">
                    <button
                      type="button"
                      className="action-button secondary compact"
                      onClick={() =>
                        onInsertComponents?.([comp.type], {
                          mode: "append",
                          wrapInEnvelope: false,
                          pageMeta,
                          attachSocketTopic: autoAttachTopic,
                        })
                      }
                    >
                      <Plus size={12} aria-hidden="true" />
                      Insert
                    </button>
                    <button
                      type="button"
                      className="action-button secondary compact"
                      aria-pressed={isInspected}
                      onClick={() => setInspectedType(comp.type)}
                    >
                      <Info size={12} aria-hidden="true" />
                      Inspect
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {inspectedSpec && (
          <aside
            className="playground-component-inspector"
            aria-label={`Inspector for ${inspectedSpec.type}`}
          >
            <div className="playground-inspector-header">
              <div>
                <h3>{inspectedSpec.type}</h3>
                <span className="playground-component-category">
                  {inspectedSpec.category}
                </span>
              </div>
              <div className="playground-inspector-buttons">
                <button
                  type="button"
                  className="action-button secondary compact"
                  onClick={() => handleCopy(inspectedSpec)}
                >
                  {copiedType === inspectedSpec.type ? (
                    <Check size={12} aria-hidden="true" />
                  ) : (
                    <Copy size={12} aria-hidden="true" />
                  )}
                  {copiedType === inspectedSpec.type ? "Copied" : "Copy JSON"}
                </button>
                <button
                  type="button"
                  className="action-button primary compact"
                  onClick={() =>
                    onInsertComponents?.([inspectedSpec.type], {
                      mode: "append",
                      wrapInEnvelope: false,
                      pageMeta,
                      attachSocketTopic: autoAttachTopic,
                    })
                  }
                >
                  <Plus size={12} aria-hidden="true" />
                  Insert
                </button>
              </div>
            </div>

            <p className="playground-inspector-desc">
              {inspectedSpec.description}
            </p>

            <div className="playground-inspector-badges">
              {inspectedSpec.acceptsChildren && (
                <span className="badge secondary">children</span>
              )}
              {inspectedSpec.supportsFormBinding && (
                <span className="badge info">form-bound</span>
              )}
              {inspectedSpec.supportsStream && (
                <span className="badge success">socketTopic</span>
              )}
              {inspectedSpec.actions?.map((actionName) => (
                <span key={actionName} className="badge primary">
                  {actionName}
                </span>
              ))}
            </div>

            {Object.keys(inspectedSpec.props ?? {}).length > 0 && (
              <div className="playground-inspector-props">
                <h4>Props</h4>
                <div className="table-scroll-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Prop</th>
                        <th>Type</th>
                        <th>Default</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(inspectedSpec.props).map(
                        ([propName, spec]) => (
                          <tr key={propName}>
                            <td>
                              <code>
                                {propName}
                                {spec.required ? "*" : ""}
                              </code>
                            </td>
                            <td>
                              <code>
                                {Array.isArray(spec.enum) &&
                                spec.enum.length <= 5
                                  ? spec.enum.join(" | ")
                                  : spec.type}
                              </code>
                            </td>
                            <td>
                              <code>
                                {spec.default !== undefined
                                  ? JSON.stringify(spec.default)
                                  : "—"}
                              </code>
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="playground-inspector-snippet">
              <h4>Snippet</h4>
              <pre>{JSON.stringify(inspectedSpec.snippet, null, 2)}</pre>
            </div>
          </aside>
        )}
      </div>

      <div className="playground-reference-footers">
        <details className="playground-reference-icons">
          <summary>Action Handlers ({ACTION_SPECS.length})</summary>
          <p>
            {ACTION_SPECS.map((action) => action.type).join(", ")} — pass a
            single action object or an array of actions to run sequentially.
          </p>
        </details>
        <details className="playground-reference-icons">
          <summary>Available Icons ({PLUGIN_ICON_NAMES_LIST.length})</summary>
          <p>{PLUGIN_ICON_NAMES_LIST.join(", ")}</p>
        </details>
      </div>
    </section>
  );
}
