// @ts-nocheck
/**
 * Single-source-of-truth catalog for the BSM Dynamic Plugin Page system.
 *
 * Kept strictly free of React and DOM imports so both browser code (Playground,
 * schema validation) and Node scripts (docs/registry/schema generation) can
 * import it directly.
 */

import {
  ALLOWED_ACTION_METHODS,
  ALLOWED_INPUT_TYPES,
  MAX_SCHEMA_DEPTH,
  PLUGIN_ICON_NAMES,
  PLUGIN_ICON_NAMES_LIST,
} from "./pluginRuntimeConstants.js";

export { ALLOWED_ACTION_METHODS, PLUGIN_ICON_NAMES, PLUGIN_ICON_NAMES_LIST };

export const PLUGIN_UI_SCHEMA_VERSION = "2.0.0";

export const COMPONENT_CATEGORIES = Object.freeze([
  { id: "layout", label: "Layout" },
  { id: "input", label: "Inputs" },
  { id: "display", label: "Display" },
  { id: "action", label: "Actions" },
]);

export const PAGE_ENVELOPE_SPEC = Object.freeze({
  description:
    "Optional top-level wrapper for a plugin page. Legacy schemas may return a root component object or an array of component nodes directly.",
  properties: {
    title: {
      type: "string",
      description: "Optional page heading rendered above the plugin body.",
    },
    description: {
      type: "string",
      description: "Optional subtitle rendered beneath the page heading.",
    },
    refreshInterval: {
      type: "number",
      description:
        "Auto-refresh interval in seconds (values >= 1000 are treated as milliseconds; clamped to >= 1000 ms).",
    },
    websocketSubscriptions: {
      type: "string[]",
      items: "string",
      description:
        "WebSocket topics to subscribe to on mount. Supports {server} placeholder.",
    },
    initialValues: {
      type: "object",
      description:
        "Initial formState key/value pairs seeded before user interaction.",
    },
    body: {
      type: "node | node[]",
      required: true,
      description: "Root component node or array of component nodes to render.",
    },
    layout: {
      type: "node | node[]",
      description: "Legacy alias for body.",
    },
  },
});

export const RULE_OPERATORS_SPEC = Object.freeze([
  {
    key: "all",
    type: "Rule[]",
    description: "Logical AND: every nested rule must evaluate to true.",
  },
  {
    key: "any",
    type: "Rule[]",
    description: "Logical OR: at least one nested rule must evaluate to true.",
  },
  {
    key: "not",
    type: "Rule",
    description: "Logical NOT: negates the nested rule result.",
  },
  {
    key: "field",
    type: "string",
    description:
      "Form field key (matching id or name). When used alone, checks truthiness.",
  },
  {
    key: "equals",
    type: "any",
    description: "Strict equality (===) against the field value.",
  },
  {
    key: "notEquals",
    type: "any",
    description: "Strict inequality (!==) against the field value.",
  },
  {
    key: "in",
    type: "any[]",
    description: "True when the field value is included in the array.",
  },
  {
    key: "notIn",
    type: "any[]",
    description: "True when the field value is not included in the array.",
  },
  {
    key: "gt",
    type: "number",
    description: "Numeric greater-than comparison.",
  },
  {
    key: "gte",
    type: "number",
    description: "Numeric greater-than-or-equal comparison.",
  },
  {
    key: "lt",
    type: "number",
    description: "Numeric less-than comparison.",
  },
  {
    key: "lte",
    type: "number",
    description: "Numeric less-than-or-equal comparison.",
  },
  {
    key: "contains",
    type: "string | any",
    description: "Substring check for strings or membership check for arrays.",
  },
  {
    key: "isEmpty",
    type: "boolean",
    description:
      "Checks whether a value is null, undefined, empty string, or empty array.",
  },
]);

const CONFIRM_ACTION_PROP = Object.freeze({
  type: "string | object",
  description:
    "Prompt for user confirmation before executing ({ title, message, confirmLabel, cancelLabel, variant }).",
});

export const ACTION_SPECS = Object.freeze([
  {
    type: "api_call",
    summary: "Invoke a same-origin backend API endpoint.",
    props: {
      endpoint: {
        type: "string",
        required: true,
        description: "Safe same-origin path (e.g. /api/v1/ext/demo/save).",
      },
      method: {
        type: "string",
        default: "POST",
        enum: ["GET", "POST", "PUT", "PATCH", "DELETE"],
        description: "HTTP method used for the request.",
      },
      payload: {
        type: "object",
        description: "Static payload merged with formState when submitted.",
      },
      includeFormState: {
        type: "boolean",
        default: false,
        description:
          "Merge current formState into the request body (auto-switches to FormData when Files are present).",
      },
      skipValidation: {
        type: "boolean",
        default: false,
        description:
          "Skip client-side field validation even when includeFormState is true.",
      },
      refresh: {
        type: "boolean",
        default: false,
        description: "Refetch the dynamic page definition after success.",
      },
      resetForm: {
        type: "boolean",
        default: false,
        description: "Reset formState back to initial defaults after success.",
      },
      closeModal: {
        type: "boolean",
        default: false,
        description: "Close any open plugin Modal after success.",
      },
      confirm: CONFIRM_ACTION_PROP,
    },
    example: {
      type: "api_call",
      method: "POST",
      endpoint: "/api/v1/ext/demo/save",
      includeFormState: true,
      refresh: true,
    },
  },
  {
    type: "download_file",
    summary: "Download a file from a same-origin backend endpoint.",
    props: {
      endpoint: {
        type: "string",
        required: true,
        description: "Safe same-origin download endpoint.",
      },
      filename: {
        type: "string",
        default: "download",
        description: "Suggested filename for the downloaded artifact.",
      },
      confirm: CONFIRM_ACTION_PROP,
    },
    example: {
      type: "download_file",
      endpoint: "/api/v1/ext/demo/export",
      filename: "report.json",
    },
  },
  {
    type: "navigate",
    summary:
      "Update query params on the current plugin view, switch plugin URL, or route within the SPA.",
    props: {
      url: {
        type: "string",
        description: "Target same-origin plugin page schema endpoint.",
      },
      params: {
        type: "object",
        description:
          "Query parameters to merge (null, undefined, or empty string removes a parameter).",
      },
      replaceParams: {
        type: "boolean",
        default: false,
        description:
          "Discard existing query parameters (except url) before applying params.",
      },
      dynamicParam: {
        type: "string",
        description:
          "For onChangeAction / onTabChangeAction: query param name populated with the control's new value.",
      },
      route: {
        type: "string",
        description:
          "Internal SPA route (e.g. /monitor or /plugins) navigated via React Router.",
      },
      confirm: CONFIRM_ACTION_PROP,
    },
    example: {
      type: "navigate",
      params: { tab: "logs" },
    },
  },
  {
    type: "open_modal",
    summary: "Open a Modal component defined on the page.",
    props: {
      modalId: {
        type: "string",
        required: true,
        description: "Matches the target Modal's props.id.",
      },
      confirm: CONFIRM_ACTION_PROP,
    },
    example: {
      type: "open_modal",
      modalId: "detailsModal",
    },
  },
  {
    type: "close_modal",
    summary: "Close the currently open Modal.",
    props: {
      confirm: CONFIRM_ACTION_PROP,
    },
    example: { type: "close_modal" },
  },
  {
    type: "refresh",
    summary: "Manually refetch the remote dynamic page definition.",
    props: {
      confirm: CONFIRM_ACTION_PROP,
    },
    example: { type: "refresh" },
  },
  {
    type: "copy",
    summary: "Copy text to the user's clipboard and show a confirmation toast.",
    props: {
      text: {
        type: "string",
        description: "Text to copy (also accepts content).",
      },
      content: {
        type: "string",
        description: "Alias for text.",
      },
      message: {
        type: "string",
        default: "Copied to clipboard",
        description: "Success toast message.",
      },
      confirm: CONFIRM_ACTION_PROP,
    },
    example: {
      type: "copy",
      text: "bsm plugin reload demo",
      message: "Command copied",
    },
  },
  {
    type: "reset_form",
    summary: "Reset formState and validation errors back to initial defaults.",
    props: {
      confirm: CONFIRM_ACTION_PROP,
    },
    example: { type: "reset_form" },
  },
  {
    type: "set_field",
    summary: "Update one or more fields in formState without an API call.",
    props: {
      field: {
        type: "string",
        description: "Single field key to update.",
      },
      value: {
        type: "any",
        description: "New value for field.",
      },
      fields: {
        type: "object",
        description: "Batch map of { fieldKey: value } updates.",
      },
      confirm: CONFIRM_ACTION_PROP,
    },
    example: {
      type: "set_field",
      field: "mode",
      value: "balanced",
    },
  },
  {
    type: "toast",
    summary: "Display a notification toast to the user.",
    props: {
      message: {
        type: "string",
        required: true,
        description: "Notification text to show.",
      },
      variant: {
        type: "string",
        default: "info",
        enum: ["info", "success", "warning", "error"],
        description: "Toast severity style.",
      },
      confirm: CONFIRM_ACTION_PROP,
    },
    example: {
      type: "toast",
      message: "Preset loaded",
      variant: "success",
    },
  },
]);

export const ALLOWED_ACTION_TYPES = new Set(ACTION_SPECS.map((a) => a.type));

const COMMON_META_PROPS = Object.freeze({
  className: {
    type: "string",
    description: "Optional extra CSS class names.",
  },
});

export const COMPONENT_CATALOG = Object.freeze([
  // --- LAYOUT ---
  {
    type: "Container",
    category: "layout",
    summary: "Vertical page section wrapper.",
    description:
      "Standard container block that groups child components with consistent spacing.",
    acceptsChildren: true,
    props: {
      id: {
        type: "string",
        description: "Optional identifier (used as tab id when inside Tabs).",
      },
      label: {
        type: "string",
        description: "Optional tab label when used as a direct child of Tabs.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Container",
      children: [
        {
          type: "Text",
          props: { content: "Section content" },
        },
      ],
    },
  },
  {
    type: "Card",
    category: "layout",
    summary: "Bordered surface with optional title, subtitle, and icon.",
    description:
      "Primary visual container for grouping related settings, metrics, or actions.",
    acceptsChildren: true,
    props: {
      title: { type: "string", description: "Header title text." },
      subtitle: {
        type: "string",
        description: "Secondary description below the title.",
      },
      icon: {
        type: "string",
        enum: PLUGIN_ICON_NAMES_LIST,
        description: "Optional Lucide icon name displayed in the card header.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Card",
      props: {
        title: "Section Title",
        subtitle: "Short description",
        icon: "Settings",
      },
      children: [
        {
          type: "Text",
          props: { content: "Card body content goes here." },
        },
      ],
    },
  },
  {
    type: "Row",
    category: "layout",
    summary: "Horizontal wrapping flex container.",
    description:
      "Lays out child components side-by-side and wraps cleanly on smaller viewports.",
    acceptsChildren: true,
    props: {
      gap: {
        type: "string",
        default: "12px",
        description: "CSS gap between children.",
      },
      align: {
        type: "string",
        description: "CSS align-items value (e.g. center, flex-start).",
      },
      justify: {
        type: "string",
        description: "CSS justify-content value (e.g. space-between).",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Row",
      props: { gap: "12px", align: "center" },
      children: [
        {
          type: "Button",
          props: {
            label: "Primary",
            variant: "primary",
            onClickAction: { type: "toast", message: "Clicked Primary" },
          },
        },
        {
          type: "Button",
          props: {
            label: "Secondary",
            variant: "secondary",
            onClickAction: { type: "toast", message: "Clicked Secondary" },
          },
        },
      ],
    },
  },
  {
    type: "Column",
    category: "layout",
    summary: "Vertical flex stack.",
    description:
      "Arranges child components vertically with configurable spacing and flex growth.",
    acceptsChildren: true,
    props: {
      gap: {
        type: "string",
        default: "12px",
        description: "CSS gap between stacked children.",
      },
      flex: {
        type: "number | string",
        default: 1,
        description: "CSS flex value when placed inside a Row.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Column",
      props: { gap: "10px" },
      children: [
        { type: "Text", props: { content: "First item" } },
        { type: "Text", props: { content: "Second item" } },
      ],
    },
  },
  {
    type: "Grid",
    category: "layout",
    summary: "Responsive CSS grid layout.",
    description:
      "Creates an equal-width multi-column or auto-fit responsive grid that collapses to 1 column on narrow screens.",
    acceptsChildren: true,
    props: {
      columns: {
        type: "number",
        description:
          "Fixed column count on desktop. Omit for responsive auto-fit columns.",
      },
      minColumnWidth: {
        type: "string",
        default: "240px",
        description: "Minimum column width when columns is omitted.",
      },
      gap: {
        type: "string",
        default: "16px",
        description: "CSS grid gap.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Grid",
      props: { columns: 2, gap: "12px" },
      children: [
        {
          type: "StatCard",
          props: { label: "Metric A", value: "42", icon: "Activity" },
        },
        {
          type: "StatCard",
          props: { label: "Metric B", value: "98%", icon: "CheckCircle2" },
        },
      ],
    },
  },
  {
    type: "Divider",
    category: "layout",
    summary: "Horizontal separator rule.",
    description: "Visual divider between sections.",
    acceptsChildren: false,
    props: {
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Divider",
    },
  },
  {
    type: "Accordion",
    category: "layout",
    summary: "Collapsible disclosure section.",
    description:
      "Accessible expandable panel with aria-expanded and aria-controls wiring.",
    acceptsChildren: true,
    props: {
      title: {
        type: "string",
        required: true,
        description: "Button label that toggles the panel.",
      },
      defaultOpen: {
        type: "boolean",
        default: false,
        description: "Whether the section starts expanded.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Accordion",
      props: { title: "Advanced Options", defaultOpen: false },
      children: [
        {
          type: "Text",
          props: { content: "Additional configuration details." },
        },
      ],
    },
  },
  {
    type: "Modal",
    category: "layout",
    summary: "Accessible dialog opened by open_modal actions.",
    description:
      "Focus-trapped modal dialog controlled via open_modal and close_modal actions.",
    acceptsChildren: true,
    props: {
      id: {
        type: "string",
        required: true,
        description: "Unique identifier referenced by open_modal.modalId.",
      },
      title: {
        type: "string",
        description: "Dialog header title.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Modal",
      props: { id: "sampleModal", title: "Modal Title" },
      children: [
        {
          type: "Text",
          props: { content: "Dialog body content." },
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
  },
  {
    type: "Tabs",
    category: "layout",
    summary: "Keyboard-accessible tabbed view container.",
    description:
      "Renders a WAI-ARIA tablist with roving tabindex, Arrow/Home/End keyboard navigation, and optional onTabChangeAction.",
    acceptsChildren: true,
    actions: ["onTabChangeAction"],
    props: {
      activeTab: {
        type: "string",
        description: "Initially selected child tab id.",
      },
      ariaLabel: {
        type: "string",
        default: "Section tabs",
        description: "Accessible label for the tablist.",
      },
      onTabChangeAction: {
        type: "Action | Action[]",
        description:
          "Optional action triggered when the active tab changes (supports navigate.dynamicParam, set_field, or api_call).",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Tabs",
      props: { activeTab: "overview", ariaLabel: "Plugin sections" },
      children: [
        {
          type: "Tab",
          props: { id: "overview", label: "Overview" },
          children: [{ type: "Text", props: { content: "Overview content." } }],
        },
        {
          type: "Tab",
          props: { id: "details", label: "Details" },
          children: [{ type: "Text", props: { content: "Details content." } }],
        },
      ],
    },
  },
  {
    type: "Tab",
    category: "layout",
    summary: "Single tab panel child for Tabs.",
    description:
      "Defines an individual tab pane inside a Tabs component using props.id and props.label.",
    acceptsChildren: true,
    props: {
      id: {
        type: "string",
        required: true,
        description: "Tab identifier matched against Tabs.activeTab.",
      },
      label: {
        type: "string",
        required: true,
        description: "Visible tab button label.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Tab",
      props: { id: "tabOne", label: "Tab One" },
      children: [{ type: "Text", props: { content: "Tab panel content." } }],
    },
  },
  {
    type: "DraggableList",
    category: "layout",
    summary: "Drag-and-drop / keyboard sortable list.",
    description:
      "Lazy-loaded sortable list supporting declarative JSON item templates ({{item.field}}), label/description/badge fields, and onReorderAction.",
    acceptsChildren: false,
    actions: ["onReorderAction"],
    props: {
      items: {
        type: "object[]",
        required: true,
        description: "Array of objects (each should have a unique id or uuid).",
      },
      labelField: {
        type: "string",
        description: "Item property rendered as primary label.",
      },
      descriptionField: {
        type: "string",
        description: "Optional item property rendered as secondary text.",
      },
      badgeField: {
        type: "string",
        description: "Optional item property rendered as a trailing badge.",
      },
      itemTemplate: {
        type: "ComponentNode",
        description:
          "Optional declarative component template supporting {{item.field}} and {{index}} interpolation.",
      },
      itemClassName: {
        type: "string",
        description: "Optional extra CSS class applied to each sortable item.",
      },
      disabled: {
        type: "boolean",
        default: false,
        description: "Disable reordering controls.",
      },
      showMoveButtons: {
        type: "boolean",
        default: true,
        description: "Show accessible Move Up / Move Down buttons.",
      },
      onReorderAction: {
        type: "Action | Action[]",
        description:
          "Action dispatched with payload.items set to the reordered array.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "DraggableList",
      props: {
        items: [
          { id: "first", name: "First Pack", role: "Behavior" },
          { id: "second", name: "Second Pack", role: "Resource" },
        ],
        labelField: "name",
        badgeField: "role",
        onReorderAction: {
          type: "api_call",
          method: "PUT",
          endpoint: "/api/v1/ext/demo/order",
          refresh: true,
        },
      },
    },
  },

  // --- INPUTS ---
  {
    type: "Input",
    category: "input",
    summary: "Single-line text, number, URL, or password input.",
    description:
      "Bound to formState by props.id or props.name, with optional label, helpText, and client-side validation constraints.",
    acceptsChildren: false,
    supportsFormBinding: true,
    actions: ["onChangeAction"],
    props: {
      id: {
        type: "string",
        description: "Unique formState key and HTML id.",
      },
      name: {
        type: "string",
        description: "Fallback formState key when id is omitted.",
      },
      label: { type: "string", description: "Visible field label." },
      ariaLabel: {
        type: "string",
        description: "Accessible label when visible label is omitted.",
      },
      type: {
        type: "string",
        default: "text",
        enum: [...ALLOWED_INPUT_TYPES],
        description: "HTML input type.",
      },
      value: {
        type: "string | number",
        description:
          "Initial/fallback value (takes precedence over defaultValue).",
      },
      defaultValue: {
        type: "string | number",
        description: "Initial seeded value.",
      },
      placeholder: { type: "string", description: "Placeholder hint text." },
      helpText: { type: "string", description: "Helper caption below field." },
      required: {
        type: "boolean",
        default: false,
        description: "Require a non-empty value before submission.",
      },
      minLength: { type: "number", description: "Minimum string length." },
      maxLength: { type: "number", description: "Maximum string length." },
      pattern: {
        type: "string",
        description: "Regular expression pattern validated before submission.",
      },
      patternMessage: {
        type: "string",
        description: "Custom validation error message when pattern fails.",
      },
      min: { type: "number", description: "Minimum numeric value." },
      max: { type: "number", description: "Maximum numeric value." },
      step: { type: "number", description: "Numeric step increment." },
      autoComplete: {
        type: "string",
        description: "HTML autocomplete hint.",
      },
      readOnly: {
        type: "boolean",
        default: false,
        description: "Make input read-only.",
      },
      disabled: {
        type: "boolean",
        default: false,
        description: "Disable input interaction.",
      },
      onChangeAction: {
        type: "Action | Action[]",
        description: "Optional action triggered on change.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Input",
      props: {
        id: "sampleInput",
        label: "Server Label",
        placeholder: "Enter a value…",
        defaultValue: "",
      },
    },
  },
  {
    type: "Textarea",
    category: "input",
    summary: "Multi-line text input.",
    description:
      "Resizable multi-line textarea bound to formState by id or name.",
    acceptsChildren: false,
    supportsFormBinding: true,
    actions: ["onChangeAction"],
    props: {
      id: { type: "string", description: "Unique formState key and HTML id." },
      name: { type: "string", description: "Fallback formState key." },
      label: { type: "string", description: "Visible field label." },
      ariaLabel: {
        type: "string",
        description: "Accessible label when visible label is omitted.",
      },
      value: {
        type: "string",
        description:
          "Initial/fallback value (takes precedence over defaultValue).",
      },
      defaultValue: { type: "string", description: "Initial text content." },
      placeholder: { type: "string", description: "Placeholder hint text." },
      rows: { type: "number", default: 4, description: "Visible row count." },
      helpText: { type: "string", description: "Helper caption." },
      required: {
        type: "boolean",
        default: false,
        description: "Require a non-empty value.",
      },
      minLength: { type: "number", description: "Minimum string length." },
      maxLength: { type: "number", description: "Maximum string length." },
      pattern: {
        type: "string",
        description: "Regular expression pattern validated before submission.",
      },
      patternMessage: {
        type: "string",
        description: "Custom validation error message when pattern fails.",
      },
      readOnly: {
        type: "boolean",
        default: false,
        description: "Make textarea read-only.",
      },
      disabled: {
        type: "boolean",
        default: false,
        description: "Disable textarea interaction.",
      },
      onChangeAction: {
        type: "Action | Action[]",
        description: "Optional action triggered on change.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Textarea",
      props: {
        id: "sampleNotes",
        label: "Notes",
        placeholder: "Enter multi-line notes…",
        rows: 4,
      },
    },
  },
  {
    type: "Select",
    category: "input",
    summary: "Dropdown selector.",
    description:
      "Select input accepting either shorthand strings (['a', 'b']) or { label, value, disabled } option objects.",
    acceptsChildren: false,
    supportsFormBinding: true,
    actions: ["onChangeAction"],
    props: {
      id: { type: "string", description: "Unique formState key and HTML id." },
      name: { type: "string", description: "Fallback formState key." },
      label: { type: "string", description: "Visible field label." },
      ariaLabel: {
        type: "string",
        description: "Accessible label when visible label is omitted.",
      },
      options: {
        type: "(string | number | { label, value, disabled? })[]",
        required: true,
        description: "Available dropdown options.",
      },
      value: {
        type: "string",
        description:
          "Initial/fallback value (takes precedence over defaultValue).",
      },
      defaultValue: {
        type: "string",
        description: "Initially selected value.",
      },
      placeholder: {
        type: "string",
        description: "Optional empty-value placeholder option.",
      },
      helpText: { type: "string", description: "Helper caption below select." },
      required: {
        type: "boolean",
        default: false,
        description: "Require a selection.",
      },
      disabled: {
        type: "boolean",
        default: false,
        description: "Disable select interaction.",
      },
      onChangeAction: {
        type: "Action | Action[]",
        description: "Optional action triggered on change.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Select",
      props: {
        id: "sampleSelect",
        label: "Mode",
        defaultValue: "balanced",
        options: [
          { label: "Eco", value: "eco" },
          { label: "Balanced", value: "balanced" },
          { label: "Performance", value: "performance" },
        ],
      },
    },
  },
  {
    type: "Slider",
    category: "input",
    summary: "Numeric range slider with live value readout.",
    description:
      "Range control bound to formState as a number, displaying the current value and optional unit.",
    acceptsChildren: false,
    supportsFormBinding: true,
    actions: ["onChangeAction"],
    props: {
      id: { type: "string", description: "Unique formState key." },
      name: { type: "string", description: "Fallback formState key." },
      label: { type: "string", description: "Visible field label." },
      ariaLabel: {
        type: "string",
        description: "Accessible label when visible label is omitted.",
      },
      min: {
        type: "number",
        default: 0,
        description: "Minimum numeric bound.",
      },
      max: {
        type: "number",
        default: 100,
        description: "Maximum numeric bound.",
      },
      step: { type: "number", default: 1, description: "Step increment." },
      value: {
        type: "number",
        description:
          "Initial/fallback numeric value (takes precedence over defaultValue).",
      },
      defaultValue: { type: "number", description: "Initial numeric value." },
      unit: {
        type: "string",
        default: "",
        description:
          "Optional unit suffix shown beside the value (e.g. % or ms).",
      },
      required: {
        type: "boolean",
        default: false,
        description: "Require a value before submission.",
      },
      helpText: { type: "string", description: "Helper caption." },
      disabled: {
        type: "boolean",
        default: false,
        description: "Disable slider interaction.",
      },
      onChangeAction: {
        type: "Action | Action[]",
        description: "Optional action triggered on change.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Slider",
      props: {
        id: "sampleSlider",
        label: "Threshold",
        min: 0,
        max: 100,
        step: 5,
        defaultValue: 50,
        unit: "%",
      },
    },
  },
  {
    type: "Switch",
    category: "input",
    summary: "Boolean toggle switch.",
    description: "Accessible toggle switch stored as a boolean in formState.",
    acceptsChildren: false,
    supportsFormBinding: true,
    actions: ["onChangeAction"],
    props: {
      id: { type: "string", description: "Unique formState key." },
      name: { type: "string", description: "Fallback formState key." },
      label: { type: "string", description: "Visible toggle label." },
      ariaLabel: {
        type: "string",
        description: "Accessible label when visible label is omitted.",
      },
      checked: {
        type: "boolean",
        description:
          "Initial/fallback checked state (takes precedence over defaultChecked).",
      },
      defaultChecked: {
        type: "boolean",
        default: false,
        description: "Initial toggle state.",
      },
      value: {
        type: "boolean",
        description: "Alias for initial toggle state.",
      },
      required: {
        type: "boolean",
        default: false,
        description: "Require toggle to be enabled.",
      },
      helpText: { type: "string", description: "Helper caption." },
      disabled: {
        type: "boolean",
        default: false,
        description: "Disable toggle interaction.",
      },
      onChangeAction: {
        type: "Action | Action[]",
        description: "Optional action triggered on change.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Switch",
      props: {
        id: "sampleSwitch",
        label: "Enable feature",
        defaultChecked: true,
      },
    },
  },
  {
    type: "Checkbox",
    category: "input",
    summary: "Boolean checkbox control.",
    description: "Standard checkbox stored as a boolean in formState.",
    acceptsChildren: false,
    supportsFormBinding: true,
    actions: ["onChangeAction"],
    props: {
      id: { type: "string", description: "Unique formState key." },
      name: { type: "string", description: "Fallback formState key." },
      label: { type: "string", description: "Visible checkbox label." },
      ariaLabel: {
        type: "string",
        description: "Accessible label when visible label is omitted.",
      },
      checked: {
        type: "boolean",
        description:
          "Initial/fallback checked state (takes precedence over defaultChecked).",
      },
      defaultChecked: {
        type: "boolean",
        default: false,
        description: "Initial checkbox state.",
      },
      value: {
        type: "boolean",
        description: "Alias for initial checkbox state.",
      },
      required: {
        type: "boolean",
        default: false,
        description: "Require checkbox to be checked.",
      },
      helpText: { type: "string", description: "Helper caption." },
      disabled: {
        type: "boolean",
        default: false,
        description: "Disable checkbox interaction.",
      },
      onChangeAction: {
        type: "Action | Action[]",
        description: "Optional action triggered on change.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Checkbox",
      props: {
        id: "sampleCheckbox",
        label: "Include archived items",
        defaultChecked: false,
      },
    },
  },
  {
    type: "FileUpload",
    category: "input",
    summary: "File picker or drag-and-drop upload zone.",
    description:
      "Stores a File (or File[] when multiple is true) in formState; api_call with includeFormState automatically submits multipart FormData.",
    acceptsChildren: false,
    supportsFormBinding: true,
    actions: ["onChangeAction"],
    props: {
      id: { type: "string", description: "Unique formState key." },
      name: { type: "string", description: "Fallback formState key." },
      label: { type: "string", description: "Visible field label." },
      ariaLabel: {
        type: "string",
        description: "Accessible label when visible label is omitted.",
      },
      accept: {
        type: "string",
        description: "Comma-separated file extensions or MIME types.",
      },
      multiple: {
        type: "boolean",
        default: false,
        description: "Allow selecting multiple files.",
      },
      dropzone: {
        type: "boolean",
        default: false,
        description: "Render as a rich drag-and-drop FileUploadDropzone.",
      },
      title: {
        type: "string",
        description: "Dropzone headline (implicitly enables dropzone mode).",
      },
      description: {
        type: "string",
        description: "Dropzone helper text (implicitly enables dropzone mode).",
      },
      buttonLabel: {
        type: "string",
        description: "Dropzone browse button label.",
      },
      required: {
        type: "boolean",
        default: false,
        description: "Require at least one selected file.",
      },
      helpText: { type: "string", description: "Helper caption." },
      disabled: {
        type: "boolean",
        default: false,
        description: "Disable file selection.",
      },
      onChangeAction: {
        type: "Action | Action[]",
        description: "Optional action triggered when file selection changes.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "FileUpload",
      props: {
        id: "sampleUpload",
        label: "Upload Archive",
        accept: ".zip,.mcpack",
        dropzone: true,
        title: "Drop a plugin archive here",
      },
    },
  },

  // --- DISPLAY ---
  {
    type: "Text",
    category: "display",
    summary: "Heading or body paragraph text.",
    description:
      "Renders semantic headings (h1-h4), body paragraphs, muted text, or small captions.",
    acceptsChildren: false,
    props: {
      content: { type: "string", required: true, description: "Text content." },
      variant: {
        type: "string",
        default: "body",
        enum: ["h1", "h2", "h3", "h4", "body", "muted", "caption"],
        description: "Typography style and semantic tag.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Text",
      props: {
        variant: "body",
        content: "Informational text displayed on the plugin page.",
      },
    },
  },
  {
    type: "Label",
    category: "display",
    summary: "Standalone HTML form label.",
    description: "Associates a visible label with an input by htmlFor.",
    acceptsChildren: false,
    props: {
      content: { type: "string", required: true },
      htmlFor: { type: "string", description: "Target input id." },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Label",
      props: { content: "Field Label", htmlFor: "sampleInput" },
    },
  },
  {
    type: "Badge",
    category: "display",
    summary: "Compact status pill.",
    description: "Small colored badge for tags, counts, or status labels.",
    acceptsChildren: false,
    props: {
      content: { type: "string", required: true },
      variant: {
        type: "string",
        default: "primary",
        enum: [
          "primary",
          "secondary",
          "success",
          "danger",
          "warning",
          "info",
          "dark",
        ],
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Badge",
      props: { content: "Active", variant: "success" },
    },
  },
  {
    type: "TagList",
    category: "display",
    summary: "Wrapping list of styled tags/chips.",
    description:
      "Renders an array of string tags or { label, variant } objects as a horizontal pill list.",
    acceptsChildren: false,
    props: {
      tags: {
        type: "(string | { label, variant? })[]",
        required: true,
        description: "Tags to display.",
      },
      variant: {
        type: "string",
        default: "secondary",
        enum: [
          "primary",
          "secondary",
          "success",
          "danger",
          "warning",
          "info",
          "dark",
        ],
        description: "Default badge variant for string tags.",
      },
      emptyText: {
        type: "string",
        description: "Optional fallback text when tags is empty.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "TagList",
      props: {
        tags: [
          { label: "Bedrock", variant: "primary" },
          { label: "Auto-Backup", variant: "success" },
          "Plugin",
        ],
      },
    },
  },
  {
    type: "CopyField",
    category: "display",
    summary: "Read-only field with one-click copy and optional secret mask.",
    description:
      "Ideal for displaying tokens, invite codes, connection URLs, or CLI snippets with one-click clipboard copy.",
    acceptsChildren: false,
    props: {
      label: { type: "string", description: "Visible label." },
      value: {
        type: "string",
        required: true,
        description: "Read-only string value to display and copy.",
      },
      secret: {
        type: "boolean",
        default: false,
        description: "Mask the value by default with a Show/Hide toggle.",
      },
      helpText: { type: "string", description: "Optional helper caption." },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "CopyField",
      props: {
        label: "Webhook Endpoint",
        value: "https://example.local/api/v1/ext/demo/hook",
        helpText: "Click Copy to place this URL on your clipboard.",
      },
    },
  },
  {
    type: "CodeBlock",
    category: "display",
    summary: "Monospace code viewer with copy button.",
    description:
      "Displays formatted text, commands, or JSON with a header copy button.",
    acceptsChildren: false,
    props: {
      content: { type: "string", required: true },
      title: { type: "string", description: "Optional header label." },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "CodeBlock",
      props: {
        title: "CLI Example",
        content: "bsm plugin reload demo",
      },
    },
  },
  {
    type: "Image",
    category: "display",
    summary: "Safe URL-validated image element.",
    description:
      "Renders an image after validating src against unsafe schemes; renders a fallback notice if blocked.",
    acceptsChildren: false,
    props: {
      src: { type: "string", required: true, description: "Safe image URL." },
      alt: {
        type: "string",
        default: "",
        description: "Accessible alternate text.",
      },
      width: { type: "number | string" },
      height: { type: "number | string" },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Image",
      props: {
        src: "/app/image/icon/web-app-manifest-192x192.png",
        alt: "Plugin illustration",
        width: 96,
      },
    },
  },
  {
    type: "iframe",
    category: "display",
    summary: "Sandboxed embedded frame.",
    description:
      "Embeds an external or plugin HTML view in a sandboxed iframe without allow-same-origin.",
    acceptsChildren: false,
    props: {
      src: { type: "string", required: true, description: "Safe frame URL." },
      title: {
        type: "string",
        default: "Plugin content",
        description: "Accessible iframe title.",
      },
      height: { type: "string | number", default: "400px" },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "iframe",
      props: {
        src: "https://example.com",
        title: "Embedded plugin preview",
        height: "240px",
      },
    },
  },
  {
    type: "Link",
    category: "display",
    summary: "SPA or external hyperlink.",
    description:
      "Uses React Router for internal /app/* paths when target is _self, and safe rel='noopener noreferrer' anchors for external URLs.",
    acceptsChildren: false,
    props: {
      href: {
        type: "string",
        required: true,
        description: "Target internal or external URL.",
      },
      label: {
        type: "string",
        required: true,
        description: "Visible link text.",
      },
      ariaLabel: {
        type: "string",
        description:
          "Optional accessible label override (useful for icon links).",
      },
      target: {
        type: "string",
        default: "_self",
        enum: ["_self", "_blank"],
        description: "Browser navigation target.",
      },
      icon: {
        type: "string",
        enum: PLUGIN_ICON_NAMES_LIST,
        description: "Optional icon name.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Link",
      props: {
        href: "/app/plugins",
        label: "Manage Plugins",
      },
    },
  },
  {
    type: "LogViewer",
    category: "display",
    summary:
      "Auto-scrolling log console with optional live WebSocket streaming.",
    description:
      "Displays bounded log lines (up to 1,000), pauses auto-scroll when the user scrolls up, and optionally streams live frames from socketTopic.",
    acceptsChildren: false,
    supportsStream: true,
    props: {
      lines: {
        type: "string[]",
        description: "Initial log lines.",
      },
      height: {
        type: "number | string",
        default: 200,
        description: "Viewer height in pixels or CSS length.",
      },
      ariaLabel: {
        type: "string",
        description: "Accessible label for the log output region.",
      },
      socketTopic: {
        type: "string",
        description:
          "Optional WebSocket topic (supports {server}) to stream live log lines.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "LogViewer",
      props: {
        height: 160,
        lines: ["[INFO] Plugin initialized", "[INFO] Waiting for events…"],
      },
    },
  },
  {
    type: "StatCard",
    category: "display",
    summary: "KPI metric card with optional live WebSocket updates.",
    description:
      "Displays a key metric value, icon, optional subtitle, trend arrow/label, and optional live updates via socketTopic + dataKey.",
    acceptsChildren: false,
    supportsStream: true,
    props: {
      label: { type: "string", required: true },
      value: { type: "string | number", required: true },
      subtitle: { type: "string" },
      icon: { type: "string", enum: PLUGIN_ICON_NAMES_LIST },
      trend: { type: "string", enum: ["up", "down", "neutral"] },
      trendLabel: { type: "string" },
      socketTopic: {
        type: "string",
        description: "Optional WebSocket topic for live updates.",
      },
      dataKey: {
        type: "string",
        description:
          "Optional dot-separated path into WebSocket message.data (omit for direct scalar values).",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "StatCard",
      props: {
        label: "Active Players",
        value: 12,
        subtitle: "Peak today: 18",
        icon: "Users",
        trend: "up",
        trendLabel: "+3",
      },
    },
  },
  {
    type: "StatusIndicator",
    category: "display",
    summary: "Inline status dot and text.",
    description: "Displays a colored status indicator dot next to status text.",
    acceptsChildren: false,
    props: {
      status: {
        type: "string",
        required: true,
        enum: ["running", "stopped", "warning"],
      },
      text: { type: "string", required: true },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "StatusIndicator",
      props: { status: "running", text: "Connected" },
    },
  },
  {
    type: "ProgressBar",
    category: "display",
    summary: "Accessible horizontal progress bar.",
    description:
      "Displays percentage progress using theme tokens with optional label and severity variant.",
    acceptsChildren: false,
    props: {
      value: { type: "number", default: 0 },
      max: { type: "number", default: 100 },
      label: { type: "string" },
      ariaLabel: { type: "string" },
      showLabel: { type: "boolean", default: true },
      variant: {
        type: "string",
        default: "primary",
        enum: ["primary", "success", "warning", "danger", "info"],
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "ProgressBar",
      props: {
        label: "Backup Progress",
        value: 65,
        max: 100,
        variant: "primary",
      },
    },
  },
  {
    type: "Alert",
    category: "display",
    summary: "Contextual info, success, warning, or error banner.",
    description:
      "Semantic status or alert callout box with automatic default icon and ARIA role.",
    acceptsChildren: false,
    props: {
      title: { type: "string" },
      message: { type: "string" },
      variant: {
        type: "string",
        default: "info",
        enum: ["info", "success", "warning", "danger", "error"],
      },
      icon: { type: "string", enum: PLUGIN_ICON_NAMES_LIST },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Alert",
      props: {
        variant: "info",
        title: "Notice",
        message: "Everything is configured properly.",
      },
    },
  },
  {
    type: "Table",
    category: "display",
    summary: "Responsive data table supporting nested component cells.",
    description:
      "Renders tabular data with mobile card labels, empty state message, and recursive rendering for component cells (Badges, Buttons, Links).",
    acceptsChildren: false,
    props: {
      headers: {
        type: "string[]",
        required: true,
        description: "Column header labels.",
      },
      rows: {
        type: "(string | number | ComponentNode)[][]",
        required: true,
        description: "2D array of cell primitives or nested component nodes.",
      },
      caption: {
        type: "string",
        description: "Optional accessible table caption.",
      },
      ariaLabel: {
        type: "string",
        description: "Optional accessible label for the table.",
      },
      responsive: {
        type: "boolean",
        default: true,
        description: "Enable mobile card layout with column labels.",
      },
      emptyMessage: {
        type: "string",
        default: "No data available.",
        description: "Fallback message when rows is empty.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Table",
      props: {
        headers: ["Name", "Status"],
        rows: [
          [
            "Survival",
            {
              type: "Badge",
              props: { content: "Running", variant: "success" },
            },
          ],
          [
            "Creative",
            {
              type: "Badge",
              props: { content: "Stopped", variant: "secondary" },
            },
          ],
        ],
      },
    },
  },
  {
    type: "KeyValueList",
    category: "display",
    summary: "Responsive key/value metadata grid.",
    description:
      "Displays structured key/value pairs using a semantic description list (`<dl>`).",
    acceptsChildren: false,
    props: {
      items: {
        type: "{ label: string, value: string, monospace?: boolean }[]",
        description: "Ordered list of key/value entries.",
      },
      entries: {
        type: "object",
        description: "Alternative plain key/value object.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "KeyValueList",
      props: {
        items: [
          { label: "Version", value: "1.21.44", monospace: true },
          { label: "Region", value: "us-west-2" },
        ],
      },
    },
  },
  {
    type: "EmptyState",
    category: "display",
    summary: "Centered empty-list placeholder with optional action buttons.",
    description:
      "Displays an icon, heading, description, and optional child actions when a dataset has no entries.",
    acceptsChildren: true,
    props: {
      icon: {
        type: "string",
        default: "Info",
        enum: PLUGIN_ICON_NAMES_LIST,
      },
      title: { type: "string" },
      description: { type: "string" },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "EmptyState",
      props: {
        icon: "Archive",
        title: "No records yet",
        description: "Run an action or create an entry to see it listed here.",
      },
    },
  },
  {
    type: "Icon",
    category: "display",
    summary: "Standalone Lucide icon from the curated plugin icon set.",
    description: "Renders a prototype-safe icon by name (falls back to Info).",
    acceptsChildren: false,
    props: {
      name: {
        type: "string",
        required: true,
        enum: PLUGIN_ICON_NAMES_LIST,
      },
      size: { type: "number", default: 20 },
      ariaLabel: { type: "string" },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Icon",
      props: { name: "Server", size: 20, ariaLabel: "Server" },
    },
  },
  {
    type: "Chart",
    category: "display",
    summary:
      "Lazy-loaded line, bar, area, or pie chart with live WebSocket streaming.",
    description:
      "Powered by Recharts (loaded on demand) with bounded rolling history when connected to socketTopic.",
    acceptsChildren: false,
    supportsStream: true,
    props: {
      type: {
        type: "string",
        default: "line",
        enum: ["line", "bar", "area", "pie"],
      },
      data: {
        type: "object[]",
        description:
          "Array of data point objects (pie slices may include an optional per-slice color).",
      },
      xAxisKey: {
        type: "string",
        default: "name",
        description: "Category axis field key (alias: xAxis).",
      },
      xAxis: {
        type: "string",
        description: "Legacy alias for xAxisKey.",
      },
      series: {
        type: "{ dataKey: string, name?: string, color?: string }[]",
        description: "Series definitions for line, bar, and area charts.",
      },
      dataKey: {
        type: "string",
        default: "value",
        description: "Pie value key (alias: valueKey).",
      },
      valueKey: {
        type: "string",
        description: "Alias for pie dataKey.",
      },
      nameKey: {
        type: "string",
        default: "name",
        description: "Pie label key.",
      },
      showLegend: {
        type: "boolean",
        default: false,
        description: "Display a Recharts legend.",
      },
      layout: {
        type: "string",
        default: "horizontal",
        enum: ["horizontal", "vertical"],
        description: "Cartesian chart orientation.",
      },
      height: {
        type: "number",
        default: 300,
        description: "Chart height in pixels.",
      },
      ariaLabel: {
        type: "string",
        description: "Accessible description of the chart for screen readers.",
      },
      colors: {
        type: "string[]",
        description: "Custom series/slice CSS colors.",
      },
      emptyMessage: {
        type: "string",
        default: "No chart data available.",
        description: "Fallback message when data is empty.",
      },
      socketTopic: {
        type: "string",
        description: "Optional WebSocket topic for live points.",
      },
      updateMode: {
        type: "string",
        default: "append",
        enum: ["append", "replace"],
        description: "How incoming stream frames update data.",
      },
      maxPoints: {
        type: "number",
        default: 20,
        description: "Maximum rolling points kept in memory.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Chart",
      props: {
        type: "line",
        xAxisKey: "time",
        series: [{ dataKey: "tps", name: "TPS" }],
        data: [
          { time: "10:00", tps: 19.8 },
          { time: "10:05", tps: 19.6 },
          { time: "10:10", tps: 20.0 },
        ],
      },
    },
  },

  // --- ACTIONS ---
  {
    type: "Button",
    category: "action",
    summary: "Action trigger button supporting single or chained actions.",
    description:
      "Executes onClickAction (single Action or Action[] chain), automatically showing busy state while API/download mutations are pending.",
    acceptsChildren: false,
    actions: ["onClickAction"],
    props: {
      label: {
        type: "string",
        required: true,
        description: "Visible button text.",
      },
      ariaLabel: {
        type: "string",
        description:
          "Accessible label override (recommended for icon-only buttons).",
      },
      variant: {
        type: "string",
        default: "primary",
        enum: ["primary", "secondary", "danger", "success", "warning"],
        description: "Visual button style.",
      },
      icon: {
        type: "string",
        enum: PLUGIN_ICON_NAMES_LIST,
        description: "Optional leading icon name.",
      },
      compact: {
        type: "boolean",
        default: false,
        description: "Use compact button sizing.",
      },
      disabled: {
        type: "boolean",
        default: false,
        description: "Disable button interaction.",
      },
      onClickAction: {
        type: "Action | Action[]",
        description: "Action or sequential array of actions executed on click.",
      },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "Button",
      props: {
        label: "Save Changes",
        variant: "primary",
        icon: "Save",
        onClickAction: {
          type: "api_call",
          method: "POST",
          endpoint: "/api/v1/ext/demo/save",
          includeFormState: true,
        },
      },
    },
  },
  {
    type: "FileDownload",
    category: "action",
    summary: "Button that triggers an authenticated file download.",
    description:
      "Downloads a file from a validated same-origin endpoint with a Download icon and busy feedback.",
    acceptsChildren: false,
    props: {
      label: { type: "string", default: "Download" },
      endpoint: {
        type: "string",
        required: true,
        description: "Safe same-origin file download endpoint.",
      },
      filename: {
        type: "string",
        default: "download",
        description: "Suggested downloaded filename.",
      },
      variant: {
        type: "string",
        default: "primary",
        enum: ["primary", "secondary", "danger", "success", "warning"],
      },
      compact: { type: "boolean", default: false },
      disabled: { type: "boolean", default: false },
      className: COMMON_META_PROPS.className,
    },
    snippet: {
      type: "FileDownload",
      props: {
        label: "Export Report",
        endpoint: "/api/v1/ext/demo/export",
        filename: "report.json",
        variant: "secondary",
      },
    },
  },
]);

export const COMPONENT_CATALOG_BY_TYPE = Object.freeze(
  Object.fromEntries(COMPONENT_CATALOG.map((entry) => [entry.type, entry])),
);

export const LAYOUT_COMPONENT_TYPES = new Set(
  COMPONENT_CATALOG.filter((c) => c.category === "layout").map((c) => c.type),
);

export const INPUT_COMPONENT_TYPES = new Set(
  COMPONENT_CATALOG.filter((c) => c.category === "input").map((c) => c.type),
);

export const DISPLAY_COMPONENT_TYPES = new Set(
  COMPONENT_CATALOG.filter((c) => c.category === "display").map((c) => c.type),
);

export const ACTION_COMPONENT_TYPES = new Set(
  COMPONENT_CATALOG.filter((c) => c.category === "action").map((c) => c.type),
);

export const KNOWN_COMPONENT_TYPES = new Set(
  COMPONENT_CATALOG.map((c) => c.type),
);

export function getComponentSpec(type) {
  if (typeof type !== "string") return null;
  return Object.hasOwn(COMPONENT_CATALOG_BY_TYPE, type)
    ? COMPONENT_CATALOG_BY_TYPE[type]
    : null;
}

function propSpecToJsonSchema(spec) {
  const out = {};
  if (spec.description) out.description = spec.description;
  if (spec.default !== undefined) out.default = spec.default;

  if (spec.enum === PLUGIN_ICON_NAMES_LIST) {
    out.anyOf = [
      { type: "string", enum: [...PLUGIN_ICON_NAMES_LIST] },
      { type: "string" },
    ];
    return out;
  }

  if (Array.isArray(spec.enum)) {
    out.enum = [...spec.enum];
  }
  switch (spec.type) {
    case "string":
      out.type = "string";
      break;
    case "number":
      out.type = "number";
      break;
    case "boolean":
      out.type = "boolean";
      break;
    case "object":
      out.type = "object";
      break;
    case "string[]":
      out.type = "array";
      out.items = { type: "string" };
      break;
    case "object[]":
      out.type = "array";
      out.items = { type: "object" };
      break;
    case "string | number":
    case "number | string":
      out.anyOf = [{ type: "string" }, { type: "number" }];
      break;
    case "Action | Action[]":
      out.oneOf = [
        { $ref: "#/definitions/action" },
        { type: "array", items: { $ref: "#/definitions/action" } },
      ];
      break;
    case "ComponentNode":
      out.$ref = "#/definitions/componentNode";
      break;
    case "(string | number | { label, value, disabled? })[]":
      out.type = "array";
      out.items = {
        oneOf: [
          { type: "string" },
          { type: "number" },
          {
            type: "object",
            properties: {
              label: { anyOf: [{ type: "string" }, { type: "number" }] },
              value: { anyOf: [{ type: "string" }, { type: "number" }] },
              disabled: { type: "boolean" },
            },
            anyOf: [
              {
                type: "object",
                required: ["value"],
                properties: { value: {} },
              },
              {
                type: "object",
                required: ["label"],
                properties: { label: {} },
              },
            ],
            additionalProperties: false,
          },
        ],
      };
      break;
    case "(string | { label, variant? })[]":
      out.type = "array";
      out.items = {
        oneOf: [
          { type: "string" },
          {
            type: "object",
            properties: {
              label: { type: "string" },
              content: { type: "string" },
              variant: {
                type: "string",
                enum: [
                  "primary",
                  "secondary",
                  "success",
                  "danger",
                  "warning",
                  "info",
                  "dark",
                ],
              },
            },
            anyOf: [
              {
                type: "object",
                required: ["label"],
                properties: { label: {} },
              },
              {
                type: "object",
                required: ["content"],
                properties: { content: {} },
              },
            ],
            additionalProperties: false,
          },
        ],
      };
      break;
    case "(string | number | ComponentNode)[][]":
      out.type = "array";
      out.items = {
        type: "array",
        items: {
          oneOf: [
            { type: "string" },
            { type: "number" },
            { type: "boolean" },
            { type: "null" },
            { $ref: "#/definitions/componentNode" },
          ],
        },
      };
      break;
    case "{ label: string, value: string, monospace?: boolean }[]":
      out.type = "array";
      out.items = {
        type: "object",
        required: ["label"],
        properties: {
          label: { anyOf: [{ type: "string" }, { type: "number" }] },
          value: {
            anyOf: [
              { type: "string" },
              { type: "number" },
              { type: "boolean" },
              { type: "null" },
            ],
          },
          monospace: { type: "boolean" },
        },
        additionalProperties: false,
      };
      break;
    case "{ dataKey: string, name?: string, color?: string }[]":
      out.type = "array";
      out.items = {
        type: "object",
        required: ["dataKey"],
        properties: {
          dataKey: { type: "string", minLength: 1 },
          name: { type: "string" },
          color: { type: "string" },
        },
        additionalProperties: false,
      };
      break;
    default:
      break;
  }
  return out;
}

/**
 * Build a JSON Schema Draft-07 specification with per-component prop schemas
 * for IDE autocompletion, backend validation, and Playground downloads.
 */
export function buildPluginPageJsonSchema() {
  const componentVariants = COMPONENT_CATALOG.map((entry) => {
    const propSchemas = {
      visibleIf: { $ref: "#/definitions/rule" },
      ...(entry.category === "input" ||
      entry.category === "action" ||
      entry.type === "DraggableList"
        ? { disabledIf: { $ref: "#/definitions/rule" } }
        : {}),
    };
    const requiredProps = [];
    for (const [propName, propSpec] of Object.entries(entry.props ?? {})) {
      propSchemas[propName] = propSpecToJsonSchema(propSpec);
      if (propSpec.required) {
        requiredProps.push(propName);
      }
    }

    const propsSchema = {
      type: "object",
      properties: propSchemas,
    };
    if (entry.type === "Button") {
      propsSchema.anyOf = [
        { type: "object", required: ["label"], properties: { label: {} } },
        {
          type: "object",
          required: ["ariaLabel"],
          properties: { ariaLabel: {} },
        },
      ];
    } else if (requiredProps.length > 0) {
      propsSchema.required = requiredProps;
    }

    const thenSchema = {
      type: "object",
      properties: {
        props: propsSchema,
        ...(entry.acceptsChildren ? {} : { children: { type: "null" } }),
      },
      ...(requiredProps.length > 0 ? { required: ["props"] } : {}),
    };

    return {
      if: {
        type: "object",
        properties: { type: { const: entry.type } },
        required: ["type"],
      },
      then: thenSchema,
    };
  });

  return {
    $schema: "http://json-schema.org/draft-07/schema#",
    $id: "https://bedrock-server-manager.readthedocs.io/schemas/plugin-page.schema.json",
    $comment: `Schema version ${PLUGIN_UI_SCHEMA_VERSION}`,
    title: "BSM Dynamic Plugin Page Schema",
    description:
      "Schema for Bedrock Server Manager native plugin UI pages. Supports a page envelope, a single root component node, or an array of component nodes.",
    oneOf: [
      { type: "array", items: { $ref: "#/definitions/node" } },
      { $ref: "#/definitions/pageEnvelope" },
      { $ref: "#/definitions/rootComponentNode" },
    ],
    definitions: {
      node: {
        oneOf: [
          { type: "string" },
          { type: "number" },
          { type: "boolean" },
          { type: "null" },
          { $ref: "#/definitions/componentNode" },
        ],
      },
      pageEnvelope: {
        type: "object",
        description: PAGE_ENVELOPE_SPEC.description,
        anyOf: [
          { type: "object", required: ["body"], properties: { body: {} } },
          { type: "object", required: ["layout"], properties: { layout: {} } },
        ],
        properties: {
          title: {
            type: "string",
            description: PAGE_ENVELOPE_SPEC.properties.title.description,
          },
          description: {
            type: "string",
            description: PAGE_ENVELOPE_SPEC.properties.description.description,
          },
          refreshInterval: {
            type: "number",
            minimum: 0,
            description:
              PAGE_ENVELOPE_SPEC.properties.refreshInterval.description,
          },
          websocketSubscriptions: {
            type: "array",
            items: { type: "string" },
            description:
              PAGE_ENVELOPE_SPEC.properties.websocketSubscriptions.description,
          },
          initialValues: {
            type: "object",
            description:
              PAGE_ENVELOPE_SPEC.properties.initialValues.description,
          },
          body: {
            description: PAGE_ENVELOPE_SPEC.properties.body.description,
            oneOf: [
              { type: "array", items: { $ref: "#/definitions/node" } },
              { $ref: "#/definitions/node" },
            ],
          },
          layout: {
            description: "Legacy alias for body.",
            oneOf: [
              { type: "array", items: { $ref: "#/definitions/node" } },
              { $ref: "#/definitions/node" },
            ],
          },
        },
        additionalProperties: false,
      },
      rule: {
        type: "object",
        description: "Declarative condition evaluated against formState.",
        minProperties: 1,
        additionalProperties: false,
        anyOf: [
          { type: "object", required: ["field"], properties: { field: {} } },
          { type: "object", required: ["all"], properties: { all: {} } },
          { type: "object", required: ["any"], properties: { any: {} } },
          { type: "object", required: ["not"], properties: { not: {} } },
        ],
        properties: {
          all: { type: "array", items: { $ref: "#/definitions/rule" } },
          any: { type: "array", items: { $ref: "#/definitions/rule" } },
          not: { $ref: "#/definitions/rule" },
          field: { type: "string", minLength: 1 },
          equals: {},
          notEquals: {},
          in: { type: "array" },
          notIn: { type: "array" },
          gt: { type: "number" },
          gte: { type: "number" },
          lt: { type: "number" },
          lte: { type: "number" },
          contains: {},
          isEmpty: { type: "boolean" },
        },
      },
      action: {
        type: "object",
        required: ["type"],
        additionalProperties: false,
        properties: {
          type: { type: "string", enum: [...ALLOWED_ACTION_TYPES] },
          endpoint: { type: "string", minLength: 1 },
          method: {
            anyOf: [
              { type: "string", enum: [...ALLOWED_ACTION_METHODS] },
              {
                type: "string",
                pattern:
                  "^([Gg][Ee][Tt]|[Pp][Oo][Ss][Tt]|[Pp][Uu][Tt]|[Pp][Aa][Tt][Cc][Hh]|[Dd][Ee][Ll][Ee][Tt][Ee])$",
              },
            ],
          },
          payload: { type: "object" },
          includeFormState: { type: "boolean" },
          skipValidation: { type: "boolean" },
          refresh: { type: "boolean" },
          resetForm: { type: "boolean" },
          closeModal: { type: "boolean" },
          confirm: {
            oneOf: [
              { type: "string" },
              {
                type: "object",
                additionalProperties: false,
                properties: {
                  title: { type: "string" },
                  message: { type: "string" },
                  confirmLabel: { type: "string" },
                  cancelLabel: { type: "string" },
                  variant: { type: "string", enum: ["primary", "danger"] },
                },
              },
            ],
          },
          filename: { type: "string" },
          url: { type: "string" },
          params: { type: "object" },
          replaceParams: { type: "boolean" },
          dynamicParam: { type: "string" },
          route: { type: "string" },
          modalId: { type: "string", minLength: 1 },
          text: { type: "string" },
          content: { type: "string" },
          message: { type: "string", minLength: 1 },
          variant: {
            type: "string",
            enum: ["info", "success", "warning", "error"],
          },
          field: { type: "string", minLength: 1 },
          value: {},
          fields: { type: "object" },
        },
        allOf: [
          {
            if: {
              type: "object",
              properties: { type: { enum: ["api_call", "download_file"] } },
              required: ["type"],
            },
            then: {
              type: "object",
              required: ["endpoint"],
              properties: { endpoint: {} },
            },
          },
          {
            if: {
              type: "object",
              properties: { type: { const: "open_modal" } },
              required: ["type"],
            },
            then: {
              type: "object",
              required: ["modalId"],
              properties: { modalId: {} },
            },
          },
          {
            if: {
              type: "object",
              properties: { type: { const: "toast" } },
              required: ["type"],
            },
            then: {
              type: "object",
              required: ["message"],
              properties: { message: {} },
            },
          },
          {
            if: {
              type: "object",
              properties: { type: { const: "set_field" } },
              required: ["type"],
            },
            then: {
              type: "object",
              anyOf: [
                {
                  type: "object",
                  required: ["field"],
                  properties: { field: {} },
                },
                {
                  type: "object",
                  required: ["fields"],
                  properties: { fields: {} },
                },
              ],
            },
          },
        ],
      },
      componentVariants: {
        allOf: componentVariants,
      },
      componentNode: {
        type: "object",
        required: ["type"],
        additionalProperties: false,
        properties: {
          type: { type: "string", enum: [...KNOWN_COMPONENT_TYPES] },
          props: { type: "object" },
          children: {
            oneOf: [
              { type: "array", items: { $ref: "#/definitions/node" } },
              { $ref: "#/definitions/node" },
            ],
          },
        },
        allOf: [{ $ref: "#/definitions/componentVariants" }],
      },
      rootComponentNode: {
        type: "object",
        required: ["type"],
        additionalProperties: false,
        properties: {
          type: { type: "string", enum: [...KNOWN_COMPONENT_TYPES] },
          props: { type: "object" },
          children: {
            oneOf: [
              { type: "array", items: { $ref: "#/definitions/node" } },
              { $ref: "#/definitions/node" },
            ],
          },
          title: { type: "string" },
          description: { type: "string" },
          refreshInterval: { type: "number", minimum: 0 },
          websocketSubscriptions: {
            type: "array",
            items: { type: "string" },
          },
          initialValues: { type: "object" },
        },
        allOf: [{ $ref: "#/definitions/componentVariants" }],
      },
    },
  };
}

/**
 * Build the downloadable developer component registry manifest.
 */
export function buildComponentRegistryManifest() {
  return {
    schemaVersion: PLUGIN_UI_SCHEMA_VERSION,
    specName: "bsm-plugin-ui-component-registry",
    description:
      "Machine-readable registry of Bedrock Server Manager native plugin UI components, actions, rule operators, page envelope properties, and icons.",
    counts: {
      components: COMPONENT_CATALOG.length,
      actions: ACTION_SPECS.length,
      icons: PLUGIN_ICON_NAMES_LIST.length,
    },
    categories: COMPONENT_CATEGORIES,
    pageEnvelope: PAGE_ENVELOPE_SPEC,
    rules: RULE_OPERATORS_SPEC,
    actions: ACTION_SPECS,
    icons: PLUGIN_ICON_NAMES_LIST,
    components: COMPONENT_CATALOG,
  };
}

function escapeMdCell(value) {
  return String(value ?? "").replace(/\|/g, "\\|");
}

/**
 * Generate Markdown reference documentation from the canonical component catalog.
 */
export function buildComponentMarkdownDocs() {
  const lines = [];
  lines.push("# BSM Dynamic Plugin UI Component Reference");
  lines.push("");
  lines.push(
    "> Auto-generated from `frontend/src/features/plugins/componentCatalog.js` (`npm run plugin-ui:generate`). Do not edit manually.",
  );
  lines.push("");
  lines.push(`- **Schema Version:** \`${PLUGIN_UI_SCHEMA_VERSION}\``);
  lines.push(`- **Components:** ${COMPONENT_CATALOG.length}`);
  lines.push(`- **Actions:** ${ACTION_SPECS.length}`);
  lines.push(`- **Icons:** ${PLUGIN_ICON_NAMES_LIST.length}`);
  lines.push(
    "- **Machine-readable artifacts:** [`component-registry.json`](./component-registry.json) · [`page-schema.json`](./page-schema.json)",
  );
  lines.push("");

  // Table of contents
  lines.push("## Contents");
  lines.push("");
  lines.push("- [Page Envelope](#page-envelope)");
  lines.push(
    "- [Conditional Rules (`visibleIf` / `disabledIf`)](#conditional-rules)",
  );
  lines.push("- [Actions & Action Chaining](#actions--action-chaining)");
  for (const cat of COMPONENT_CATEGORIES) {
    const anchor = `${cat.label.toLowerCase()}-components`;
    lines.push(`- [${cat.label} Components](#${anchor})`);
  }
  lines.push("- [Available Icons](#available-icons)");
  lines.push("");

  // Page Envelope
  lines.push("## Page Envelope");
  lines.push("");
  lines.push(PAGE_ENVELOPE_SPEC.description);
  lines.push("");
  lines.push("| Property | Type | Required | Description |");
  lines.push("| --- | --- | --- | --- |");
  for (const [name, prop] of Object.entries(PAGE_ENVELOPE_SPEC.properties)) {
    lines.push(
      `| \`${name}\` | \`${escapeMdCell(prop.type)}\` | ${prop.required ? "Yes" : "No"} | ${escapeMdCell(prop.description)} |`,
    );
  }
  lines.push("");

  // Conditional Rules
  lines.push("## Conditional Rules");
  lines.push("");
  lines.push(
    "Any component node supports `props.visibleIf` and `props.disabledIf` evaluated against `formState`.",
  );
  lines.push("");
  lines.push("| Operator | Type | Description |");
  lines.push("| --- | --- | --- |");
  for (const op of RULE_OPERATORS_SPEC) {
    lines.push(
      `| \`${op.key}\` | \`${escapeMdCell(op.type)}\` | ${escapeMdCell(op.description)} |`,
    );
  }
  lines.push("");

  // Actions
  lines.push("## Actions & Action Chaining");
  lines.push("");
  lines.push(
    "Action props (`onClickAction`, `onChangeAction`, `onReorderAction`, `onTabChangeAction`) accept either a single action object or an array of actions executed sequentially. Execution stops if a confirmation dialog is cancelled, validation fails, or a request throws. Props marked with `*` are required.",
  );
  lines.push("");
  for (const action of ACTION_SPECS) {
    lines.push(`### \`${action.type}\``);
    lines.push("");
    lines.push(action.summary);
    lines.push("");
    const propEntries = Object.entries(action.props ?? {});
    if (propEntries.length > 0) {
      lines.push("| Prop | Type | Default | Description |");
      lines.push("| --- | --- | --- | --- |");
      for (const [propName, spec] of propEntries) {
        const def =
          spec.default !== undefined
            ? `\`${escapeMdCell(JSON.stringify(spec.default))}\``
            : "—";
        const typeLabel = spec.enum
          ? spec.enum.map((v) => `\`${escapeMdCell(v)}\``).join(" \\| ")
          : `\`${escapeMdCell(spec.type)}\``;
        lines.push(
          `| \`${propName}\`${spec.required ? " *" : ""} | ${typeLabel} | ${def} | ${escapeMdCell(spec.description || "")} |`,
        );
      }
      lines.push("");
    }
    lines.push("```json");
    lines.push(JSON.stringify(action.example, null, 2));
    lines.push("```");
    lines.push("");
  }

  // Components grouped by category
  for (const cat of COMPONENT_CATEGORIES) {
    lines.push(`## ${cat.label} Components`);
    lines.push("");
    const items = COMPONENT_CATALOG.filter((c) => c.category === cat.id);
    for (const comp of items) {
      lines.push(`### \`${comp.type}\``);
      lines.push("");
      lines.push(comp.description);
      lines.push("");
      const badges = [];
      if (comp.acceptsChildren) badges.push("Accepts children");
      if (comp.supportsFormBinding) badges.push("Form-bound (`id` / `name`)");
      if (comp.supportsStream)
        badges.push("WebSocket streaming (`socketTopic`)");
      if (comp.actions?.length) {
        badges.push(
          `Actions: ${comp.actions.map((a) => `\`${a}\``).join(", ")}`,
        );
      }
      if (badges.length > 0) {
        lines.push(`_${badges.join(" · ")}_`);
        lines.push("");
      }
      const propEntries = Object.entries(comp.props ?? {});
      if (propEntries.length > 0) {
        lines.push("| Prop | Type | Default | Description |");
        lines.push("| --- | --- | --- | --- |");
        for (const [propName, spec] of propEntries) {
          const def =
            spec.default !== undefined
              ? `\`${escapeMdCell(JSON.stringify(spec.default))}\``
              : "—";
          const typeLabel =
            Array.isArray(spec.enum) && spec.enum.length <= 8
              ? spec.enum.map((v) => `\`${escapeMdCell(v)}\``).join(" \\| ")
              : `\`${escapeMdCell(spec.type)}\``;
          lines.push(
            `| \`${propName}\`${spec.required ? " *" : ""} | ${typeLabel} | ${def} | ${escapeMdCell(spec.description || "")} |`,
          );
        }
        lines.push("");
      }
      lines.push("```json");
      lines.push(JSON.stringify(comp.snippet, null, 2));
      lines.push("```");
      lines.push("");
    }
  }

  // Icons
  lines.push("## Available Icons");
  lines.push("");
  lines.push(
    "Icon names are matched case-sensitively against the curated Lucide icon set (unknown names fall back to `Info`).",
  );
  lines.push("");
  lines.push(PLUGIN_ICON_NAMES_LIST.map((name) => `\`${name}\``).join(", "));
  lines.push("");

  return lines.join("\n");
}

function collectExistingIds(node, ids, depth = 0) {
  if (!node || typeof node !== "object" || depth > MAX_SCHEMA_DEPTH) return;
  if (Array.isArray(node)) {
    node.forEach((entry) => collectExistingIds(entry, ids, depth + 1));
    return;
  }
  if (node.body) collectExistingIds(node.body, ids, depth + 1);
  if (node.layout) collectExistingIds(node.layout, ids, depth + 1);
  if (typeof node.props?.id === "string" && node.props.id) {
    ids.add(node.props.id);
  }
  if (typeof node.props?.name === "string" && node.props.name) {
    ids.add(node.props.name);
  }
  if (node.type === "Table" && Array.isArray(node.props?.rows)) {
    node.props.rows.forEach((row) => {
      if (Array.isArray(row)) {
        row.forEach((cell) => collectExistingIds(cell, ids, depth + 1));
      }
    });
  }
  if (
    node.type === "DraggableList" &&
    node.props?.itemTemplate &&
    typeof node.props.itemTemplate === "object"
  ) {
    collectExistingIds(node.props.itemTemplate, ids, depth + 1);
  }
  if (node.children) collectExistingIds(node.children, ids, depth + 1);
}

function uniquifyIds(node, usedIds, depth = 0, renamedIds = null) {
  if (!node || typeof node !== "object" || depth > MAX_SCHEMA_DEPTH)
    return node;
  if (Array.isArray(node)) {
    return node.map((entry) =>
      uniquifyIds(entry, usedIds, depth + 1, renamedIds),
    );
  }
  const cloned = { ...node };
  if (cloned.props && typeof cloned.props === "object") {
    cloned.props = { ...cloned.props };
    if (typeof cloned.props.id === "string" && cloned.props.id) {
      const originalId = cloned.props.id;
      let candidate = originalId;
      let counter = 2;
      while (usedIds.has(candidate)) {
        candidate = `${originalId}_${counter}`;
        counter += 1;
      }
      usedIds.add(candidate);
      cloned.props.id = candidate;
      if (renamedIds && candidate !== originalId) {
        renamedIds.set(originalId, candidate);
      }
    }
    if (
      !cloned.props.id &&
      typeof cloned.props.name === "string" &&
      cloned.props.name
    ) {
      let candidate = cloned.props.name;
      let counter = 2;
      while (usedIds.has(candidate)) {
        candidate = `${cloned.props.name}_${counter}`;
        counter += 1;
      }
      usedIds.add(candidate);
      cloned.props.name = candidate;
    }
    if (cloned.type === "Table" && Array.isArray(cloned.props.rows)) {
      cloned.props.rows = cloned.props.rows.map((row) =>
        Array.isArray(row)
          ? row.map((cell) =>
              cell && typeof cell === "object" && typeof cell.type === "string"
                ? uniquifyIds(cell, usedIds, depth + 1, renamedIds)
                : cell,
            )
          : row,
      );
    }
    if (
      cloned.type === "DraggableList" &&
      cloned.props.itemTemplate &&
      typeof cloned.props.itemTemplate === "object"
    ) {
      cloned.props.itemTemplate = uniquifyIds(
        cloned.props.itemTemplate,
        usedIds,
        depth + 1,
        renamedIds,
      );
    }
  }
  if (cloned.children !== undefined) {
    const childRenames = cloned.type === "Tabs" ? new Map() : renamedIds;
    cloned.children = uniquifyIds(
      cloned.children,
      usedIds,
      depth + 1,
      childRenames,
    );
    if (
      cloned.type === "Tabs" &&
      childRenames &&
      typeof cloned.props?.activeTab === "string" &&
      childRenames.has(cloned.props.activeTab)
    ) {
      cloned.props = {
        ...cloned.props,
        activeTab: childRenames.get(cloned.props.activeTab),
      };
    }
  }
  return cloned;
}

function collectRawTopicsFromNode(node, topics, depth = 0) {
  if (!node || typeof node !== "object" || depth > MAX_SCHEMA_DEPTH) return;
  if (Array.isArray(node)) {
    node.forEach((entry) => collectRawTopicsFromNode(entry, topics, depth + 1));
    return;
  }
  if (depth === 0) {
    const subs =
      node.websocketSubscriptions ?? node.props?.websocketSubscriptions;
    if (Array.isArray(subs)) {
      subs.forEach((topic) => {
        if (typeof topic === "string" && topic.trim()) {
          topics.add(topic.trim());
        }
      });
    }
  }
  if (
    typeof node.props?.socketTopic === "string" &&
    node.props.socketTopic.trim()
  ) {
    topics.add(node.props.socketTopic.trim());
  }
  if (node.type === "Table" && Array.isArray(node.props?.rows)) {
    node.props.rows.forEach((row) => {
      if (Array.isArray(row)) {
        row.forEach((cell) =>
          collectRawTopicsFromNode(cell, topics, depth + 1),
        );
      }
    });
  }
  if (
    node.type === "DraggableList" &&
    node.props?.itemTemplate &&
    typeof node.props.itemTemplate === "object"
  ) {
    collectRawTopicsFromNode(node.props.itemTemplate, topics, depth + 1);
  }
  if (node.body) collectRawTopicsFromNode(node.body, topics, depth + 1);
  if (node.layout) collectRawTopicsFromNode(node.layout, topics, depth + 1);
  if (node.children) collectRawTopicsFromNode(node.children, topics, depth + 1);
}

/**
 * Extract all raw WebSocket topics (preserving `{server}` placeholders) from a schema.
 */
export function extractRawSocketTopics(schema) {
  const topics = new Set();
  collectRawTopicsFromNode(schema, topics, 0);
  return [...topics];
}

function normalizePageMeta(pageMeta = {}) {
  if (!pageMeta || typeof pageMeta !== "object") return {};
  const result = {};
  if (typeof pageMeta.title === "string" && pageMeta.title.trim()) {
    result.title = pageMeta.title.trim();
  }
  if (typeof pageMeta.description === "string" && pageMeta.description.trim()) {
    result.description = pageMeta.description.trim();
  }
  const interval = Number(pageMeta.refreshInterval);
  if (
    pageMeta.refreshInterval !== "" &&
    pageMeta.refreshInterval !== null &&
    pageMeta.refreshInterval !== undefined &&
    Number.isFinite(interval) &&
    interval > 0
  ) {
    result.refreshInterval = interval;
  }
  if (Array.isArray(pageMeta.websocketSubscriptions)) {
    const cleaned = [
      ...new Set(
        pageMeta.websocketSubscriptions
          .filter((topic) => typeof topic === "string")
          .map((topic) => topic.trim())
          .filter(Boolean),
      ),
    ];
    if (cleaned.length > 0) {
      result.websocketSubscriptions = cleaned;
    }
  }
  if (
    pageMeta.initialValues &&
    typeof pageMeta.initialValues === "object" &&
    !Array.isArray(pageMeta.initialValues) &&
    Object.keys(pageMeta.initialValues).length > 0
  ) {
    result.initialValues = { ...pageMeta.initialValues };
  }
  return result;
}

/**
 * Apply page-level envelope settings (title, description, refreshInterval,
 * websocketSubscriptions, initialValues) to any existing schema, preserving
 * its body components (and optionally merging with existing envelope metadata).
 */
export function applyPageEnvelopeSettings(
  currentSchema,
  pageMeta = {},
  { mergeExisting = false } = {},
) {
  const existingMeta =
    mergeExisting &&
    currentSchema &&
    typeof currentSchema === "object" &&
    !Array.isArray(currentSchema)
      ? normalizePageMeta({
          title: currentSchema.title,
          description: currentSchema.description,
          refreshInterval:
            currentSchema.refreshInterval ??
            currentSchema.props?.refreshInterval,
          websocketSubscriptions:
            currentSchema.websocketSubscriptions ??
            currentSchema.props?.websocketSubscriptions,
          initialValues: currentSchema.initialValues,
        })
      : {};
  const meta = {
    ...existingMeta,
    ...normalizePageMeta(pageMeta),
  };
  let body = [];
  if (Array.isArray(currentSchema)) {
    body = JSON.parse(JSON.stringify(currentSchema));
  } else if (currentSchema && typeof currentSchema === "object") {
    const cloned = JSON.parse(JSON.stringify(currentSchema));
    if (!Object.hasOwn(cloned, "type") && Object.hasOwn(cloned, "body")) {
      body = Array.isArray(cloned.body)
        ? cloned.body
        : cloned.body
          ? [cloned.body]
          : [];
    } else if (
      !Object.hasOwn(cloned, "type") &&
      Object.hasOwn(cloned, "layout")
    ) {
      body = Array.isArray(cloned.layout)
        ? cloned.layout
        : cloned.layout
          ? [cloned.layout]
          : [];
    } else {
      body = [cloned];
    }
  }
  return {
    ...meta,
    body,
  };
}

/**
 * Build a starter schema or insert one or more catalog component snippets into
 * an existing schema while automatically avoiding duplicate field/modal IDs.
 */
export function insertComponentsIntoSchema(
  currentSchema,
  types,
  {
    mode = "append",
    wrapInEnvelope = true,
    pageMeta = null,
    attachSocketTopic = false,
  } = {},
) {
  const safeTypes = Array.isArray(types) ? types : [types];
  const specs = safeTypes.map(getComponentSpec).filter(Boolean);
  if (specs.length === 0) {
    return pageMeta
      ? applyPageEnvelopeSettings(currentSchema, pageMeta)
      : currentSchema;
  }

  const normalizedMeta = normalizePageMeta(pageMeta ?? {});
  const defaultTopic =
    typeof attachSocketTopic === "string" && attachSocketTopic.trim()
      ? attachSocketTopic.trim()
      : attachSocketTopic && normalizedMeta.websocketSubscriptions?.length
        ? normalizedMeta.websocketSubscriptions[0]
        : null;

  const usedIds = new Set();
  if (mode === "append" && currentSchema && typeof currentSchema === "object") {
    collectExistingIds(currentSchema, usedIds);
  }

  const snippets = specs.map((spec) => {
    const cloned = uniquifyIds(
      JSON.parse(JSON.stringify(spec.snippet)),
      usedIds,
    );
    if (defaultTopic && spec.supportsStream) {
      cloned.props = { ...(cloned.props ?? {}) };
      if (!cloned.props.socketTopic) {
        cloned.props.socketTopic = defaultTopic;
      }
    }
    return cloned;
  });

  if (
    mode === "replace" ||
    !currentSchema ||
    typeof currentSchema !== "object"
  ) {
    if (wrapInEnvelope) {
      return {
        title: normalizedMeta.title || "Custom Plugin Page",
        description:
          normalizedMeta.description ||
          `Built from ${specs.map((s) => s.type).join(", ")}.`,
        ...(normalizedMeta.refreshInterval !== undefined
          ? { refreshInterval: normalizedMeta.refreshInterval }
          : {}),
        ...(normalizedMeta.websocketSubscriptions
          ? { websocketSubscriptions: normalizedMeta.websocketSubscriptions }
          : {}),
        ...(normalizedMeta.initialValues
          ? { initialValues: normalizedMeta.initialValues }
          : {}),
        body: snippets,
      };
    }
    return snippets.length === 1 ? snippets[0] : snippets;
  }

  const next = JSON.parse(JSON.stringify(currentSchema));
  if (Array.isArray(next)) {
    return [...next, ...snippets];
  }
  if (
    !Object.hasOwn(next, "type") &&
    (Object.hasOwn(next, "body") || Object.hasOwn(next, "layout"))
  ) {
    const bodyKey = Object.hasOwn(next, "body") ? "body" : "layout";
    if (Array.isArray(next[bodyKey])) {
      next[bodyKey] = [...next[bodyKey], ...snippets];
    } else if (next[bodyKey]) {
      next[bodyKey] = [next[bodyKey], ...snippets];
    } else {
      next[bodyKey] = snippets;
    }
    if (defaultTopic) {
      const existing = Array.isArray(next.websocketSubscriptions)
        ? next.websocketSubscriptions
        : [];
      if (!existing.includes(defaultTopic)) {
        next.websocketSubscriptions = [...existing, defaultTopic];
      }
    }
    return next;
  }
  if (
    next.type === "Container" ||
    next.type === "Card" ||
    next.type === "Column" ||
    next.type === "Row" ||
    next.type === "Grid"
  ) {
    const existingChildren = Array.isArray(next.children)
      ? next.children
      : next.children != null
        ? [next.children]
        : [];
    next.children = [...existingChildren, ...snippets];
    if (defaultTopic) {
      const existing = Array.isArray(next.websocketSubscriptions)
        ? next.websocketSubscriptions
        : Array.isArray(next.props?.websocketSubscriptions)
          ? next.props.websocketSubscriptions
          : [];
      if (!existing.includes(defaultTopic)) {
        next.websocketSubscriptions = [...existing, defaultTopic];
      }
    }
    return next;
  }
  return [next, ...snippets];
}

/**
 * Serialize a JS/JSON schema object as a copy-pasteable Python dictionary/list literal.
 */
export function schemaToPythonDict(value, indent = 0, depth = 0) {
  if (depth > MAX_SCHEMA_DEPTH) return "None";
  const pad = " ".repeat(indent);
  const childPad = " ".repeat(indent + 2);
  if (value === null || value === undefined) return "None";
  if (value === true) return "True";
  if (value === false) return "False";
  if (typeof value === "number")
    return Number.isFinite(value) ? String(value) : "None";
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    const items = value.map(
      (entry) =>
        `${childPad}${schemaToPythonDict(entry, indent + 2, depth + 1)}`,
    );
    return `[\n${items.join(",\n")}\n${pad}]`;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return "{}";
    const lines = entries.map(
      ([k, v]) =>
        `${childPad}${JSON.stringify(k)}: ${schemaToPythonDict(v, indent + 2, depth + 1)}`,
    );
    return `{\n${lines.join(",\n")}\n${pad}}`;
  }
  return "None";
}
