/**
 * Lightweight runtime constants shared by DynamicPage, PluginRenderer,
 * usePluginActions, and the full componentCatalog / pluginValidator modules.
 *
 * Kept tiny (~1.5 KB) so live DynamicPage routes never pull in Ajv or the full
 * documentation/snippet catalog.
 */

export const PLUGIN_ICON_NAMES_LIST = Object.freeze([
  "Activity",
  "AlertCircle",
  "AlertTriangle",
  "Archive",
  "ArrowDown",
  "ArrowUp",
  "BarChart3",
  "Check",
  "CheckCircle2",
  "ChevronDown",
  "ChevronUp",
  "Clock",
  "Copy",
  "Cpu",
  "Database",
  "Download",
  "Edit",
  "ExternalLink",
  "Eye",
  "EyeOff",
  "FileText",
  "Filter",
  "Folder",
  "HelpCircle",
  "Info",
  "Lock",
  "Play",
  "Plus",
  "RefreshCw",
  "RotateCcw",
  "Save",
  "Search",
  "Server",
  "Settings",
  "Shield",
  "Square",
  "Tag",
  "Terminal",
  "Trash2",
  "Unlock",
  "Upload",
  "Users",
  "Wrench",
  "X",
]);

export const PLUGIN_ICON_NAMES = new Set(PLUGIN_ICON_NAMES_LIST);

export const ALLOWED_ACTION_METHODS = new Set([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
]);

export const ALLOWED_ACTION_TYPES = new Set([
  "api_call",
  "download_file",
  "navigate",
  "open_modal",
  "close_modal",
  "refresh",
  "copy",
  "reset_form",
  "set_field",
  "toast",
]);

export const ALLOWED_RULE_KEYS = new Set([
  "all",
  "any",
  "not",
  "field",
  "equals",
  "notEquals",
  "in",
  "notIn",
  "gt",
  "gte",
  "lt",
  "lte",
  "contains",
  "isEmpty",
]);

export const LAYOUT_COMPONENT_TYPES = new Set([
  "Container",
  "Card",
  "Row",
  "Column",
  "Grid",
  "Divider",
  "Accordion",
  "Modal",
  "Tabs",
  "Tab",
  "DraggableList",
]);

export const INPUT_COMPONENT_TYPES = new Set([
  "Input",
  "Textarea",
  "Slider",
  "Select",
  "Switch",
  "Checkbox",
  "FileUpload",
]);

export const DISPLAY_COMPONENT_TYPES = new Set([
  "Text",
  "Label",
  "Badge",
  "TagList",
  "CopyField",
  "CodeBlock",
  "Image",
  "iframe",
  "Link",
  "LogViewer",
  "StatCard",
  "StatusIndicator",
  "ProgressBar",
  "Alert",
  "Table",
  "KeyValueList",
  "EmptyState",
  "Icon",
  "Chart",
]);

export const MAX_SCHEMA_DEPTH = 32;
export const MAX_SCHEMA_NODES = 1000;
export const MAX_PATTERN_LENGTH = 256;

export const ALLOWED_INPUT_TYPES = new Set([
  "text",
  "number",
  "password",
  "email",
  "url",
  "tel",
  "search",
  "date",
  "time",
  "datetime-local",
  "color",
]);

export const CONTAINER_COMPONENT_TYPES = new Set([
  "Container",
  "Card",
  "Row",
  "Column",
  "Grid",
  "Accordion",
  "Modal",
  "Tabs",
  "Tab",
  "EmptyState",
]);

export const BADGE_VARIANTS = new Set([
  "primary",
  "secondary",
  "success",
  "danger",
  "warning",
  "info",
  "dark",
]);

export const ALERT_VARIANTS = new Set([
  "info",
  "success",
  "warning",
  "danger",
  "error",
]);

export const STATUS_INDICATOR_VALUES = new Set([
  "running",
  "stopped",
  "warning",
]);

export const UNSAFE_OBJECT_KEYS = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

export const ACTION_COMPONENT_TYPES = new Set(["Button", "FileDownload"]);

export const KNOWN_COMPONENT_TYPES = new Set([
  ...LAYOUT_COMPONENT_TYPES,
  ...INPUT_COMPONENT_TYPES,
  ...DISPLAY_COMPONENT_TYPES,
  ...ACTION_COMPONENT_TYPES,
]);
