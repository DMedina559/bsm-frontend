import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import JSON5 from "json5";
import DynamicPage from "./DynamicPage";
import { useDialog } from "../contexts/DialogContext";
import { useToast } from "../contexts/ToastContext";
import { triggerBlobDownload } from "../utils/download";
import { collectWebSocketTopics } from "../features/plugins/pluginSchema";
import { validatePluginSchema } from "../features/plugins/pluginValidator";
import {
  applyPageEnvelopeSettings,
  buildComponentRegistryManifest,
  buildPluginPageJsonSchema,
  extractRawSocketTopics,
  insertComponentsIntoSchema,
  schemaToPythonDict,
} from "../features/plugins/componentCatalog";
import {
  PluginStreamSimulatorContext,
  createStreamSimulatorBus,
} from "../features/plugins/streamSimulator";
import PlaygroundComponentBuilder from "../features/plugins/PlaygroundComponentBuilder";
import {
  Play,
  Code,
  Eye,
  BookOpen,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Wand2,
  Download,
  Upload,
  Copy,
  Undo2,
  Columns2,
  Wrench,
  Send,
  FileJson,
} from "lucide-react";
import "../styles/playground.css";

const DEFAULT_JSON = `{
  "type": "Container",
  "children": [
    {
      "type": "Card",
      "props": {
        "title": "Welcome to the Playground"
      },
      "children": [
        {
          "type": "Text",
          "props": {
            "content": "Type or paste your JSON schema here to see it rendered in the preview."
          }
        }
      ]
    }
  ]
}`;

const PLAYGROUND_TEMPLATES = [
  {
    id: "welcome",
    label: "Starter: Welcome Card",
    schema: DEFAULT_JSON,
  },
  {
    id: "form-rules",
    label: "Form & Conditional Rules",
    schema: JSON.stringify(
      {
        title: "Plugin Configuration",
        description:
          "Demonstrates seeded form defaults, validation rules, compound visibleIf/disabledIf rules, and dry-run actions.",
        initialValues: {
          mode: "balanced",
          maxPlayers: 10,
          enableAlerts: true,
        },
        body: [
          {
            type: "Card",
            props: {
              title: "Settings",
              subtitle: "Adjust values to preview live rule evaluation",
              icon: "Settings",
            },
            children: [
              {
                type: "Select",
                props: {
                  id: "mode",
                  label: "Performance Mode",
                  options: ["eco", "balanced", "performance"],
                },
              },
              {
                type: "Slider",
                props: {
                  id: "maxPlayers",
                  label: "Max Players",
                  min: 1,
                  max: 40,
                  step: 1,
                },
              },
              {
                type: "Switch",
                props: {
                  id: "enableAlerts",
                  label: "Enable threshold alerts",
                },
              },
              {
                type: "Input",
                props: {
                  id: "webhookUrl",
                  label: "Alert Webhook URL",
                  placeholder: "https://hooks.example.com/notify",
                  required: true,
                  visibleIf: {
                    all: [
                      { field: "enableAlerts", equals: true },
                      { field: "maxPlayers", gte: 5 },
                    ],
                  },
                },
              },
              {
                type: "Row",
                props: { gap: "10px" },
                children: [
                  {
                    type: "Button",
                    props: {
                      label: "Save Changes",
                      variant: "primary",
                      icon: "Save",
                      onClickAction: [
                        {
                          type: "api_call",
                          method: "PUT",
                          endpoint: "/api/plugins/demo/settings",
                          includeFormState: true,
                          confirm: {
                            title: "Apply settings?",
                            message:
                              "This will update the plugin configuration.",
                          },
                        },
                        {
                          type: "toast",
                          variant: "success",
                          message: "Settings workflow completed.",
                        },
                      ],
                    },
                  },
                  {
                    type: "Button",
                    props: {
                      label: "Reset Defaults",
                      variant: "secondary",
                      onClickAction: { type: "reset_form" },
                    },
                  },
                ],
              },
            ],
          },
        ],
      },
      null,
      2,
    ),
  },
  {
    id: "metrics-chart",
    label: "Metrics, Grid & Chart",
    schema: JSON.stringify(
      [
        {
          type: "Grid",
          props: { columns: 3, gap: "12px" },
          children: [
            {
              type: "StatCard",
              props: {
                label: "TPS",
                value: "19.9",
                icon: "Activity",
                trend: "up",
                trendLabel: "+0.2",
              },
            },
            {
              type: "StatCard",
              props: {
                label: "Active Players",
                value: 14,
                subtitle: "Peak today: 22",
                icon: "Users",
              },
            },
            {
              type: "StatCard",
              props: {
                label: "Memory",
                value: "1.8 GB",
                icon: "Cpu",
                trend: "down",
                trendLabel: "-5%",
              },
            },
          ],
        },
        {
          type: "Card",
          props: { title: "Disk & Tick Telemetry", icon: "BarChart3" },
          children: [
            {
              type: "ProgressBar",
              props: {
                label: "World Storage Usage",
                value: 68,
                max: 100,
                variant: "warning",
              },
            },
            {
              type: "Chart",
              props: {
                type: "line",
                xAxisKey: "time",
                series: [{ dataKey: "tps", name: "TPS" }],
                data: [
                  { time: "10:00", tps: 19.8 },
                  { time: "10:05", tps: 19.6 },
                  { time: "10:10", tps: 20.0 },
                  { time: "10:15", tps: 19.9 },
                ],
              },
            },
            {
              type: "KeyValueList",
              props: {
                items: [
                  { label: "Region", value: "us-west-2" },
                  { label: "Build", value: "1.21.44", monospace: true },
                ],
              },
            },
          ],
        },
      ],
      null,
      2,
    ),
  },
  {
    id: "tabs-table-modal",
    label: "Tabs, Table & Modal",
    schema: JSON.stringify(
      [
        {
          type: "Tabs",
          props: { activeTab: "players", ariaLabel: "Plugin sections" },
          children: [
            {
              type: "Container",
              props: { id: "players", label: "Players" },
              children: [
                {
                  type: "Table",
                  props: {
                    headers: ["Player", "Status", "Action"],
                    rows: [
                      [
                        "Alex",
                        {
                          type: "Badge",
                          props: { content: "Online", variant: "success" },
                        },
                        {
                          type: "Button",
                          props: {
                            label: "Inspect",
                            variant: "secondary",
                            compact: true,
                            onClickAction: {
                              type: "open_modal",
                              modalId: "playerModal",
                            },
                          },
                        },
                      ],
                    ],
                  },
                },
              ],
            },
            {
              type: "Container",
              props: { id: "archives", label: "Archives" },
              children: [
                {
                  type: "EmptyState",
                  props: {
                    icon: "Archive",
                    title: "No archived snapshots",
                    description:
                      "Create a snapshot to see archived entries listed here.",
                  },
                },
              ],
            },
          ],
        },
        {
          type: "Modal",
          props: { id: "playerModal", title: "Player Details" },
          children: [
            {
              type: "Text",
              props: { content: "Connected to Survival for 42 minutes." },
            },
            {
              type: "Button",
              props: {
                label: "Close",
                variant: "secondary",
                onClickAction: { type: "close_modal" },
              },
            },
          ],
        },
      ],
      null,
      2,
    ),
  },
  {
    id: "logs-code",
    label: "Logs, Alerts & CopyField",
    schema: JSON.stringify(
      {
        title: "Live Diagnostics",
        description:
          "Open Preview Tools in Rendered view to send simulated WebSocket frames to the live widgets below.",
        websocketSubscriptions: [
          "plugin:demo:{server}:logs",
          "plugin:demo:{server}:stats",
        ],
        body: [
          {
            type: "Alert",
            props: {
              variant: "info",
              title: "Live Diagnostics Ready",
              message:
                "Emit frames to plugin:demo:{server}:logs or plugin:demo:{server}:stats from Preview Tools.",
            },
          },
          {
            type: "Grid",
            props: { columns: 2, gap: "12px" },
            children: [
              {
                type: "StatCard",
                props: {
                  label: "Live TPS",
                  value: "20.0",
                  icon: "Activity",
                  socketTopic: "plugin:demo:{server}:stats",
                  dataKey: "tps",
                },
              },
              {
                type: "Card",
                props: { title: "Plugin Tags & Token", icon: "Tag" },
                children: [
                  {
                    type: "TagList",
                    props: {
                      tags: [
                        { label: "Bedrock", variant: "primary" },
                        { label: "Streaming", variant: "success" },
                        "Diagnostics",
                      ],
                    },
                  },
                  {
                    type: "CopyField",
                    props: {
                      label: "Webhook Secret",
                      value: "bsm_demo_token_9f8e7d6c",
                      secret: true,
                    },
                  },
                ],
              },
            ],
          },
          {
            type: "LogViewer",
            props: {
              height: 180,
              socketTopic: "plugin:demo:{server}:logs",
              lines: [
                "[INFO] Plugin initialized",
                "[INFO] Registered native UI route",
                "[WARN] Cache warmup took 420ms",
              ],
            },
          },
          {
            type: "CodeBlock",
            props: {
              title: "Sample Command",
              content: "bsm plugin reload demo-plugin",
            },
          },
        ],
      },
      null,
      2,
    ),
  },
];

const PYTHON_LITERALS = { True: "true", False: "false", None: "null" };
const MAX_HISTORY = 25;

const WS_PAYLOAD_PRESETS = [
  { label: "Log line", payload: '"[INFO] Simulated log line"' },
  { label: "Stat JSON", payload: '{"tps": 19.9, "players": 12}' },
  { label: "Chart point", payload: '{"time": "10:20", "tps": 19.8}' },
];

const MAX_IMPORT_BYTES = 1024 * 1024;

function isValidSchemaRoot(data) {
  return data !== null && typeof data === "object";
}

function replacePythonLiterals(source) {
  let out = "";
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (
      (ch === '"' || ch === "'") &&
      source[i + 1] === ch &&
      source[i + 2] === ch
    ) {
      const delim = ch.repeat(3);
      const closeIdx = source.indexOf(delim, i + 3);
      if (closeIdx === -1) {
        out += JSON.stringify(source.slice(i + 3));
        break;
      }
      out += JSON.stringify(source.slice(i + 3, closeIdx));
      i = closeIdx + 3;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      out += ch;
      i += 1;
      while (i < source.length) {
        const current = source[i];
        out += current;
        i += 1;
        if (current === "\\" && i < source.length) {
          out += source[i];
          i += 1;
          continue;
        }
        if (current === quote) break;
      }
      continue;
    }
    if (ch === "#") {
      const end = source.indexOf("\n", i);
      if (end === -1) {
        out += `//${source.slice(i + 1)}`;
        break;
      }
      out += `//${source.slice(i + 1, end + 1)}`;
      i = end + 1;
      continue;
    }
    if (ch === "/" && source[i + 1] === "/") {
      const end = source.indexOf("\n", i);
      if (end === -1) {
        out += source.slice(i);
        break;
      }
      out += source.slice(i, end + 1);
      i = end + 1;
      continue;
    }
    if (ch === "/" && source[i + 1] === "*") {
      const end = source.indexOf("*/", i + 2);
      if (end === -1) {
        out += source.slice(i);
        break;
      }
      out += source.slice(i, end + 2);
      i = end + 2;
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let end = i + 1;
      while (end < source.length && /[A-Za-z0-9_$]/.test(source[end])) end += 1;
      const word = source.slice(i, end);
      let lookahead = end;
      while (lookahead < source.length && /\s/.test(source[lookahead])) {
        lookahead += 1;
      }
      const isObjectKey = source[lookahead] === ":";
      out +=
        !isObjectKey && Object.hasOwn(PYTHON_LITERALS, word)
          ? PYTHON_LITERALS[word]
          : word;
      i = end;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function parsePlaygroundInput(source) {
  try {
    return { ok: true, format: "json", data: JSON.parse(source) };
  } catch {
    try {
      const sanitized = replacePythonLiterals(source);
      return { ok: true, format: "json5", data: JSON5.parse(sanitized) };
    } catch (fallbackErr) {
      return { ok: false, error: fallbackErr.message };
    }
  }
}

function downloadJsonFile(filename, data) {
  const blob = new Blob([`${JSON.stringify(data, null, 2)}\n`], {
    type: "application/json",
  });
  triggerBlobDownload(blob, filename);
}

const DEFAULT_PAGE_SETTINGS = {
  title: "",
  description: "",
  refreshInterval: "",
  websocketSubscriptions: [],
  autoAttachTopic: true,
  initialValues: {},
};

const Playground = () => {
  const [jsonInput, setJsonInput] = useState(DEFAULT_JSON);
  const [history, setHistory] = useState([]);
  const [schemaJson, setSchemaJson] = useState(null);
  const [previewResetToken, setPreviewResetToken] = useState(0);
  const [activeTab, setActiveTab] = useState("raw");
  const [splitView, setSplitView] = useState(false);
  const [renderedSource, setRenderedSource] = useState(null);
  const [selectedTemplate, setSelectedTemplate] = useState("welcome");
  const [dryRun, setDryRun] = useState(true);
  const [showReference, setShowReference] = useState(false);
  const [showDevTools, setShowDevTools] = useState(false);
  const [simulatedServer, setSimulatedServer] = useState("demo-server");
  const [liveFormState, setLiveFormState] = useState({});
  const [simTopic, setSimTopic] = useState("");
  const [simPayload, setSimPayload] = useState('"[INFO] Simulated log line"');
  const [actionLog, setActionLog] = useState([]);
  const [pageSettings, setPageSettings] = useState(DEFAULT_PAGE_SETTINGS);
  const [streamBus] = useState(() => createStreamSimulatorBus());
  const nextLogIdRef = useRef(0);
  const fileInputRef = useRef(null);
  const lastManualSnapshotRef = useRef(DEFAULT_JSON);
  const manualEditTimerRef = useRef(null);
  const { addToast } = useToast();
  const dialog = useDialog();

  useEffect(
    () => () => {
      if (manualEditTimerRef.current) {
        window.clearTimeout(manualEditTimerRef.current);
      }
    },
    [],
  );

  const diagnostics = useMemo(() => {
    const parsed = parsePlaygroundInput(jsonInput);
    if (!parsed.ok) {
      return {
        parseError: parsed.error,
        valid: false,
        errors: [],
        warnings: [],
      };
    }
    const validation = validatePluginSchema(parsed.data);
    return {
      parseError: null,
      ...validation,
    };
  }, [jsonInput]);

  const detectedTopics = useMemo(
    () =>
      schemaJson ? collectWebSocketTopics(schemaJson, simulatedServer) : [],
    [schemaJson, simulatedServer],
  );

  const effectiveSimTopic = simTopic.trim() || detectedTopics[0] || "";

  const pushHistory = useCallback((snapshot) => {
    if (manualEditTimerRef.current) {
      window.clearTimeout(manualEditTimerRef.current);
      manualEditTimerRef.current = null;
    }
    lastManualSnapshotRef.current = snapshot;
    setHistory((previous) => {
      if (previous[previous.length - 1] === snapshot) return previous;
      return [...previous.slice(-(MAX_HISTORY - 1)), snapshot];
    });
  }, []);

  const syncIfLive = useCallback(
    (nextText, { resetPreview = false } = {}) => {
      if (!splitView && activeTab !== "rendered") return;
      const parsed = parsePlaygroundInput(nextText);
      if (parsed.ok && isValidSchemaRoot(parsed.data)) {
        setSchemaJson(parsed.data);
        setRenderedSource(nextText);
        if (resetPreview) {
          setPreviewResetToken((token) => token + 1);
        }
      }
    },
    [splitView, activeTab],
  );

  const handleDryRunAction = useCallback((entry) => {
    nextLogIdRef.current += 1;
    setActionLog((previous) => [
      { id: `act-${nextLogIdRef.current}`, ...entry },
      ...previous.slice(0, 24),
    ]);
  }, []);

  const handleDryRunToggle = async (nextChecked) => {
    if (!nextChecked && dialog?.confirmAction) {
      const confirmed = await dialog.confirmAction({
        title: "Disable dry-run mode?",
        message:
          "Disabling dry-run allows actions in the Playground to send real authenticated requests to your BSM backend and subscribe to live WebSocket topics.",
        confirmLabel: "Enable live actions",
        cancelLabel: "Keep dry-run",
        variant: "danger",
      });
      if (!confirmed) return;
    }
    setDryRun(nextChecked);
  };

  const handleRender = () => {
    const parsed = parsePlaygroundInput(jsonInput);
    if (!parsed.ok) {
      addToast("Invalid JSON or Object: " + parsed.error, "error");
      return false;
    }
    if (!isValidSchemaRoot(parsed.data)) {
      addToast("Schema root must be an object or array.", "error");
      return false;
    }
    setSchemaJson(parsed.data);
    setRenderedSource(jsonInput);
    setPreviewResetToken((token) => token + 1);
    if (!splitView) setActiveTab("rendered");
    addToast(
      parsed.format === "json"
        ? "Schema rendered successfully"
        : "Schema (Python/JS format) rendered successfully",
      "success",
    );
    return true;
  };

  const handleEditorChange = (nextText) => {
    if (!manualEditTimerRef.current) {
      lastManualSnapshotRef.current = jsonInput;
    }
    if (manualEditTimerRef.current) {
      window.clearTimeout(manualEditTimerRef.current);
    }
    manualEditTimerRef.current = window.setTimeout(() => {
      manualEditTimerRef.current = null;
      const snapshot = lastManualSnapshotRef.current;
      if (snapshot !== nextText) {
        setHistory((previous) => {
          if (previous[previous.length - 1] === snapshot) return previous;
          return [...previous.slice(-(MAX_HISTORY - 1)), snapshot];
        });
      }
    }, 800);

    setJsonInput(nextText);
    setSelectedTemplate("");
    if (splitView) {
      const parsed = parsePlaygroundInput(nextText);
      if (parsed.ok && isValidSchemaRoot(parsed.data)) {
        setSchemaJson(parsed.data);
        setRenderedSource(nextText);
      }
    }
  };

  const handleTemplateChange = (templateId) => {
    const template = PLAYGROUND_TEMPLATES.find((t) => t.id === templateId);
    if (!template) return;
    setSelectedTemplate(templateId);
    pushHistory(jsonInput);
    setJsonInput(template.schema);
    setSimTopic("");
    setActionLog([]);
    setLiveFormState({});
    syncIfLive(template.schema, { resetPreview: true });
  };

  const handleInsertComponents = (types, options = {}) => {
    const {
      mode = "append",
      wrapInEnvelope = false,
      pageMeta = null,
      attachSocketTopic = false,
    } = options;
    let baseSchema = null;
    if (mode === "append") {
      const parsed = parsePlaygroundInput(jsonInput);
      if (!parsed.ok) {
        addToast(
          "Fix syntax errors before inserting into the current schema: " +
            parsed.error,
          "error",
        );
        return;
      }
      baseSchema = parsed.data;
    }
    const nextSchema = insertComponentsIntoSchema(baseSchema, types, {
      mode,
      wrapInEnvelope,
      pageMeta,
      attachSocketTopic,
    });
    const nextText = JSON.stringify(nextSchema, null, 2);
    pushHistory(jsonInput);
    setJsonInput(nextText);
    setSelectedTemplate("");
    if (mode === "replace") {
      setSimTopic("");
      setActionLog([]);
      setLiveFormState({});
    }
    if (splitView || activeTab === "rendered") {
      setSchemaJson(nextSchema);
      setRenderedSource(nextText);
      if (mode === "replace") {
        setPreviewResetToken((token) => token + 1);
      }
    }
    addToast(
      mode === "replace"
        ? `Built starter page with ${types.length} component${types.length === 1 ? "" : "s"}`
        : `Inserted ${types.length} component${types.length === 1 ? "" : "s"} into schema`,
      "success",
    );
  };

  const handleApplyPageSettings = (pageMeta) => {
    const parsed = parsePlaygroundInput(jsonInput);
    if (!parsed.ok) {
      addToast(
        "Fix syntax errors before applying page settings: " + parsed.error,
        "error",
      );
      return;
    }
    const nextSchema = applyPageEnvelopeSettings(parsed.data, pageMeta);
    const nextText = JSON.stringify(nextSchema, null, 2);
    pushHistory(jsonInput);
    setJsonInput(nextText);
    setSelectedTemplate("");
    if (splitView || activeTab === "rendered") {
      setSchemaJson(nextSchema);
      setRenderedSource(nextText);
    }
    addToast("Applied page envelope settings to schema", "success");
  };

  const handleLoadPageSettings = () => {
    const parsed = parsePlaygroundInput(jsonInput);
    if (!parsed.ok) {
      addToast(
        "Fix syntax errors before loading page settings: " + parsed.error,
        "error",
      );
      return null;
    }
    const data = parsed.data;
    const isObjectRoot =
      data && typeof data === "object" && !Array.isArray(data);
    const rawTopics = extractRawSocketTopics(data);
    addToast("Loaded settings from current schema", "info");
    return {
      title: isObjectRoot && typeof data.title === "string" ? data.title : "",
      description:
        isObjectRoot && typeof data.description === "string"
          ? data.description
          : "",
      refreshInterval:
        isObjectRoot && typeof data.refreshInterval === "number"
          ? data.refreshInterval
          : (data?.props?.refreshInterval ?? null),
      websocketSubscriptions: rawTopics,
      initialValues:
        isObjectRoot &&
        data.initialValues &&
        typeof data.initialValues === "object" &&
        !Array.isArray(data.initialValues)
          ? data.initialValues
          : {},
    };
  };

  const handleCopySnippet = async (snippetText, componentType) => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(snippetText);
      addToast(`Copied ${componentType} snippet`, "success");
      return true;
    } catch {
      addToast("Could not copy to clipboard", "error");
      return false;
    }
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    if (manualEditTimerRef.current) {
      window.clearTimeout(manualEditTimerRef.current);
      manualEditTimerRef.current = null;
    }
    const previous = history[history.length - 1];
    setHistory((stack) => stack.slice(0, -1));
    setJsonInput(previous);
    setSelectedTemplate("");
    syncIfLive(previous, { resetPreview: true });
  };

  const handleFormat = () => {
    const parsed = parsePlaygroundInput(jsonInput);
    if (!parsed.ok) {
      addToast("Cannot format invalid JSON: " + parsed.error, "error");
      return;
    }
    const formatted = JSON.stringify(parsed.data, null, 2);
    if (formatted !== jsonInput) {
      pushHistory(jsonInput);
      setJsonInput(formatted);
      syncIfLive(formatted);
    }
  };

  const handleCopyPythonDict = async () => {
    const parsed = parsePlaygroundInput(jsonInput);
    if (!parsed.ok) {
      addToast("Cannot convert invalid JSON: " + parsed.error, "error");
      return;
    }
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(schemaToPythonDict(parsed.data));
      addToast("Copied schema as Python dict", "success");
    } catch {
      addToast("Could not copy to clipboard", "error");
    }
  };

  const handleDownloadRegistry = () => {
    downloadJsonFile(
      "bsm-plugin-ui-registry.json",
      buildComponentRegistryManifest(),
    );
    addToast("Downloaded component registry JSON", "success");
  };

  const handleDownloadJsonSchema = () => {
    downloadJsonFile(
      "bsm-plugin-page.schema.json",
      buildPluginPageJsonSchema(),
    );
    addToast("Downloaded page JSON Schema", "success");
  };

  const handleDownloadPageSchema = () => {
    const parsed = parsePlaygroundInput(jsonInput);
    if (!parsed.ok) {
      addToast("Cannot download invalid JSON: " + parsed.error, "error");
      return;
    }
    downloadJsonFile("plugin-page.json", parsed.data);
    addToast("Downloaded current page schema", "success");
  };

  const handleImportFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      addToast("Imported schema file exceeds the 1 MB size limit.", "error");
      return;
    }
    try {
      const content = await file.text();
      pushHistory(jsonInput);
      setJsonInput(content);
      setSelectedTemplate("");
      setSimTopic("");
      setActionLog([]);
      const parsed = parsePlaygroundInput(content);
      if (!parsed.ok || !isValidSchemaRoot(parsed.data)) {
        addToast(
          `Loaded ${file.name}, but it contains syntax or root schema errors.`,
          "warning",
        );
        return;
      }
      syncIfLive(content, { resetPreview: true });
      addToast(`Loaded ${file.name}`, "success");
    } catch {
      addToast("Failed to read imported file", "error");
    }
  };

  const handleToggleSplitView = () => {
    if (!splitView) {
      const parsed = parsePlaygroundInput(jsonInput);
      if (!parsed.ok) {
        addToast("Invalid JSON or Object: " + parsed.error, "error");
        return;
      }
      if (!isValidSchemaRoot(parsed.data)) {
        addToast("Schema root must be an object or array.", "error");
        return;
      }
      setSchemaJson(parsed.data);
      setRenderedSource(jsonInput);
      setSplitView(true);
    } else {
      setSplitView(false);
    }
  };

  const handleSendSimulatedFrame = () => {
    if (!effectiveSimTopic) {
      addToast("Enter a WebSocket topic to emit a test frame", "warning");
      return;
    }
    const parsed = parsePlaygroundInput(simPayload);
    const data = parsed.ok ? parsed.data : simPayload;
    streamBus.emit({ topic: effectiveSimTopic, data });
    addToast(`Sent simulated frame to ${effectiveSimTopic}`, "info");
  };

  const selectTab = (tab) => {
    if (tab === "rendered" && renderedSource !== jsonInput) {
      const ok = handleRender();
      if (!ok) return false;
      if (splitView) setSplitView(false);
      setActiveTab("rendered");
      return true;
    }
    if (splitView) setSplitView(false);
    setActiveTab(tab);
    return true;
  };

  const handleTabKeys = (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next =
      event.key === "Home"
        ? "raw"
        : event.key === "End"
          ? "rendered"
          : activeTab === "raw"
            ? "rendered"
            : "raw";
    if (selectTab(next))
      event.currentTarget.parentElement
        .querySelector(`#playground-tab-${next}`)
        ?.focus();
  };

  const isRawVisible = splitView || activeTab === "raw";
  const isRenderedVisible = splitView || activeTab === "rendered";

  return (
    <div className="playground-page">
      <div className="playground-header">
        <div>
          <span className="playground-eyebrow">Developer tools</span>
          <h1>Developer Playground</h1>
          <p>
            Compose, validate, export, and preview native plugin pages with live
            diagnostics.
          </p>
        </div>
        <div className="playground-header-actions">
          <select
            aria-label="Schema template"
            className="form-input playground-template-select"
            value={selectedTemplate}
            onChange={(event) => handleTemplateChange(event.target.value)}
          >
            {selectedTemplate === "" && (
              <option value="" disabled>
                Custom schema…
              </option>
            )}
            {PLAYGROUND_TEMPLATES.map((template) => (
              <option key={template.id} value={template.id}>
                {template.label}
              </option>
            ))}
          </select>
          <button
            className="action-button secondary"
            type="button"
            aria-expanded={showReference}
            onClick={() => setShowReference((prev) => !prev)}
          >
            <BookOpen size={15} aria-hidden="true" />
            Component Reference &amp; Builder
          </button>
          <button
            className="action-button primary"
            onClick={handleRender}
            type="button"
          >
            <Play size={15} aria-hidden="true" />
            Render Page
          </button>
        </div>
      </div>

      <div
        className="playground-downloads-bar"
        aria-label="Registry downloads and schema exports"
      >
        <div className="playground-downloads-group">
          <span className="playground-downloads-label">Developer Registry</span>
          <button
            type="button"
            className="action-button secondary compact"
            onClick={handleDownloadRegistry}
          >
            <Download size={13} aria-hidden="true" />
            Download Registry JSON
          </button>
          <button
            type="button"
            className="action-button secondary compact"
            onClick={handleDownloadJsonSchema}
          >
            <FileJson size={13} aria-hidden="true" />
            Download JSON Schema
          </button>
        </div>
        <div className="playground-downloads-group">
          <button
            type="button"
            className="action-button secondary compact"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={13} aria-hidden="true" />
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.json5,.txt,application/json"
            onChange={handleImportFile}
            hidden
            aria-label="Import schema file"
          />
          <button
            type="button"
            className="action-button secondary compact"
            onClick={handleDownloadPageSchema}
          >
            <Download size={13} aria-hidden="true" />
            Download Page JSON
          </button>
          <button
            type="button"
            className="action-button secondary compact"
            onClick={handleCopyPythonDict}
          >
            <Copy size={13} aria-hidden="true" />
            Copy Python Dict
          </button>
        </div>
      </div>

      {showReference && (
        <PlaygroundComponentBuilder
          pageSettings={pageSettings}
          onPageSettingsChange={setPageSettings}
          onInsertComponents={handleInsertComponents}
          onApplyPageSettings={handleApplyPageSettings}
          onLoadPageSettings={handleLoadPageSettings}
          onCopySnippet={handleCopySnippet}
        />
      )}

      <section className="playground-workspace">
        <div className="playground-toolbar">
          <div
            role="tablist"
            aria-label="Playground views"
            className="playground-tabs"
          >
            {[
              { id: "raw", label: "Raw", icon: Code },
              { id: "rendered", label: "Rendered", icon: Eye },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                id={`playground-tab-${id}`}
                role="tab"
                type="button"
                aria-selected={!splitView && activeTab === id}
                aria-controls={`playground-panel-${id}`}
                tabIndex={
                  (!splitView && activeTab === id) ||
                  (splitView && id === "raw")
                    ? 0
                    : -1
                }
                onClick={() => selectTab(id)}
                onKeyDown={handleTabKeys}
              >
                <Icon size={15} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <div className="playground-toolbar-meta">
            <button
              type="button"
              className={`action-button secondary compact${splitView ? " playground-toggle-active" : ""}`}
              aria-pressed={splitView}
              onClick={handleToggleSplitView}
            >
              <Columns2 size={13} aria-hidden="true" />
              Split View
            </button>
            <label className="playground-dry-run-toggle">
              <input
                type="checkbox"
                checked={dryRun}
                onChange={(event) => handleDryRunToggle(event.target.checked)}
              />
              <span>Dry-run actions</span>
            </label>
            <span className="playground-document-status">
              {renderedSource === jsonInput
                ? "Preview up to date"
                : renderedSource === null
                  ? "Ready to render"
                  : "Preview has pending changes"}
            </span>
          </div>
        </div>

        <div
          className={`playground-panels${splitView ? " playground-panels--split" : ""}`}
        >
          <div
            id="playground-panel-raw"
            role="tabpanel"
            aria-labelledby="playground-tab-raw"
            hidden={!isRawVisible}
            className="playground-panel"
          >
            <div className="playground-editor-header">
              <label htmlFor="playground-json">
                Page schema<span>JSON / JSON5 / Python dict</span>
              </label>
              <div className="playground-editor-actions">
                <button
                  type="button"
                  className="action-button secondary compact"
                  disabled={history.length === 0}
                  onClick={handleUndo}
                >
                  <Undo2 size={13} aria-hidden="true" />
                  Undo
                </button>
                <button
                  type="button"
                  className="action-button secondary compact"
                  onClick={handleFormat}
                >
                  <Wand2 size={13} aria-hidden="true" />
                  Format
                </button>
              </div>
            </div>
            <textarea
              id="playground-json"
              aria-label="JSON schema"
              spellCheck={false}
              value={jsonInput}
              onChange={(event) => handleEditorChange(event.target.value)}
              placeholder="Paste your JSON schema here…"
            />

            <div
              className="playground-diagnostics"
              aria-label="Schema diagnostics"
            >
              {diagnostics.parseError ? (
                <div className="playground-diagnostic playground-diagnostic--error">
                  <AlertCircle size={14} aria-hidden="true" />
                  <span>Syntax error: {diagnostics.parseError}</span>
                </div>
              ) : diagnostics.errors.length === 0 &&
                diagnostics.warnings.length === 0 ? (
                <div className="playground-diagnostic playground-diagnostic--ok">
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <span>Schema valid</span>
                </div>
              ) : (
                <div className="playground-diagnostic-list">
                  {diagnostics.errors.map((err) => (
                    <div
                      key={`err-${err.path}-${err.message}`}
                      className="playground-diagnostic playground-diagnostic--error"
                    >
                      <AlertCircle size={14} aria-hidden="true" />
                      <span>
                        <strong>{err.path}</strong>: {err.message}
                      </span>
                    </div>
                  ))}
                  {diagnostics.warnings.map((warn) => (
                    <div
                      key={`warn-${warn.path}-${warn.message}`}
                      className="playground-diagnostic playground-diagnostic--warning"
                    >
                      <AlertTriangle size={14} aria-hidden="true" />
                      <span>
                        <strong>{warn.path}</strong>: {warn.message}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <p>
              Switch to Rendered or enable Split View to preview your latest
              changes. Invalid input stays editable so you can correct it.
            </p>
          </div>

          <div
            id="playground-panel-rendered"
            role="tabpanel"
            aria-labelledby="playground-tab-rendered"
            hidden={!isRenderedVisible}
            className="playground-panel playground-preview"
          >
            {isRenderedVisible && (
              <div className="playground-preview-toolbar">
                <button
                  type="button"
                  className="action-button secondary compact"
                  aria-expanded={showDevTools}
                  onClick={() => setShowDevTools((prev) => !prev)}
                >
                  <Wrench size={13} aria-hidden="true" />
                  Preview Tools
                </button>
                {simulatedServer && (
                  <span className="playground-preview-meta">
                    Server: <code>{simulatedServer}</code>
                  </span>
                )}
              </div>
            )}

            {isRenderedVisible && showDevTools && (
              <section
                className="playground-devtools"
                aria-label="Preview developer tools"
              >
                <div className="playground-devtools-row">
                  <label className="playground-devtools-field">
                    <span>Simulated Server ({"{server}"})</span>
                    <input
                      type="text"
                      className="form-input"
                      aria-label="Simulated server"
                      value={simulatedServer}
                      onChange={(event) => {
                        setSimulatedServer(event.target.value);
                        setSimTopic("");
                      }}
                      placeholder="demo-server"
                    />
                  </label>
                  <label className="playground-devtools-field">
                    <span>WebSocket Topic</span>
                    <input
                      type="text"
                      className="form-input"
                      aria-label="WebSocket topic"
                      value={simTopic}
                      onChange={(event) => setSimTopic(event.target.value)}
                      placeholder={
                        detectedTopics[0] || "plugin:demo:demo-server:logs"
                      }
                    />
                  </label>
                  <label className="playground-devtools-field playground-devtools-field--wide">
                    <span>Frame Payload (JSON or text)</span>
                    <input
                      type="text"
                      className="form-input"
                      aria-label="WebSocket payload"
                      value={simPayload}
                      onChange={(event) => setSimPayload(event.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="action-button primary compact"
                    onClick={handleSendSimulatedFrame}
                  >
                    <Send size={13} aria-hidden="true" />
                    Send Frame
                  </button>
                </div>

                <div className="playground-detected-topics">
                  <span>Payload presets:</span>
                  {WS_PAYLOAD_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className="playground-topic-chip"
                      onClick={() => setSimPayload(preset.payload)}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {detectedTopics.length > 0 && (
                  <div className="playground-detected-topics">
                    <span>Detected topics:</span>
                    {detectedTopics.map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        className="playground-topic-chip"
                        onClick={() => setSimTopic(topic)}
                      >
                        {topic}
                      </button>
                    ))}
                  </div>
                )}

                <div className="playground-formstate-inspector">
                  <h3>Live Form State</h3>
                  <pre className="playground-action-payload">
                    {JSON.stringify(liveFormState, null, 2)}
                  </pre>
                </div>
              </section>
            )}

            {schemaJson !== null && isRenderedVisible && (
              <PluginStreamSimulatorContext value={streamBus}>
                <DynamicPage
                  schemaJson={schemaJson}
                  dryRun={dryRun}
                  onDryRunAction={handleDryRunAction}
                  serverOverride={simulatedServer}
                  onFormStateChange={setLiveFormState}
                  preserveState={splitView}
                  resetToken={previewResetToken}
                />
              </PluginStreamSimulatorContext>
            )}

            {isRenderedVisible && actionLog.length > 0 && (
              <section
                className="playground-action-inspector"
                aria-label="Dry-run action log"
              >
                <div className="playground-action-inspector-header">
                  <h2>Intercepted Actions ({actionLog.length})</h2>
                  <button
                    type="button"
                    className="action-button secondary compact"
                    onClick={() => setActionLog([])}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    Clear
                  </button>
                </div>
                <ul className="playground-action-list">
                  {actionLog.map((entry) => {
                    const summaryTarget =
                      entry.endpoint ||
                      entry.route ||
                      (entry.params
                        ? `?${new URLSearchParams(entry.params).toString()}`
                        : entry.type);
                    const detailData =
                      entry.payload !== undefined
                        ? entry.payload
                        : entry.params !== undefined
                          ? entry.params
                          : undefined;
                    return (
                      <li key={entry.id} className="playground-action-entry">
                        <div className="playground-action-summary">
                          <span className="badge primary">
                            {entry.method || entry.type}
                          </span>
                          <code>{summaryTarget}</code>
                        </div>
                        {detailData !== undefined && (
                          <pre className="playground-action-payload">
                            {JSON.stringify(detailData, null, 2)}
                          </pre>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
export default Playground;
