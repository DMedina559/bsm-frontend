import {
  ACTION_COMPONENT_TYPES,
  ALLOWED_ACTION_METHODS,
  ALLOWED_ACTION_TYPES,
  DISPLAY_COMPONENT_TYPES,
  INPUT_COMPONENT_TYPES,
  KNOWN_COMPONENT_TYPES,
  LAYOUT_COMPONENT_TYPES,
  PLUGIN_ICON_NAMES,
} from "./pluginRuntimeConstants";

export {
  ACTION_COMPONENT_TYPES,
  ALLOWED_ACTION_METHODS,
  ALLOWED_ACTION_TYPES,
  DISPLAY_COMPONENT_TYPES,
  INPUT_COMPONENT_TYPES,
  KNOWN_COMPONENT_TYPES,
  LAYOUT_COMPONENT_TYPES,
  PLUGIN_ICON_NAMES,
};

/**
 * Validate that a plugin endpoint (schema fetch, api_call, download_file, navigate.url)
 * resolves strictly within the current origin over http/https without traversal tricks.
 */
export function normalizePluginEndpoint(url) {
  const trimmed = typeof url === "string" ? url.trim() : "";
  if (
    !trimmed ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    [...trimmed].some(
      (character) =>
        character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    )
  ) {
    return null;
  }
  const baseOrigin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "http://localhost";
  let parsed;
  try {
    parsed = new URL(trimmed, baseOrigin);
  } catch {
    return null;
  }
  if (
    parsed.origin !== baseOrigin ||
    !["http:", "https:"].includes(parsed.protocol)
  ) {
    return null;
  }
  return parsed.pathname + parsed.search;
}

/**
 * Normalize either a legacy array/node schema or the optional page envelope
 * ({ title, description, refreshInterval, websocketSubscriptions, initialValues, body }).
 */
export function normalizePageSchema(raw) {
  if (!raw) return { nodes: null, meta: {} };
  if (Array.isArray(raw)) {
    return { nodes: raw, meta: {} };
  }
  if (typeof raw !== "object") {
    return { nodes: null, meta: {} };
  }
  const isEnvelope =
    !Object.hasOwn(raw, "type") &&
    (Object.hasOwn(raw, "body") || Object.hasOwn(raw, "layout"));
  const rawSubscriptions = Array.isArray(raw.websocketSubscriptions)
    ? raw.websocketSubscriptions
    : Array.isArray(raw.props?.websocketSubscriptions)
      ? raw.props.websocketSubscriptions
      : [];
  const meta = {
    title: typeof raw.title === "string" ? raw.title : undefined,
    description:
      typeof raw.description === "string" ? raw.description : undefined,
    refreshInterval: raw.refreshInterval ?? raw.props?.refreshInterval,
    websocketSubscriptions: rawSubscriptions,
    initialValues:
      raw.initialValues &&
      typeof raw.initialValues === "object" &&
      !Array.isArray(raw.initialValues)
        ? raw.initialValues
        : {},
  };
  return {
    nodes: isEnvelope ? (raw.body ?? raw.layout ?? null) : raw,
    meta,
  };
}

export function normalizeSelectOptions(options) {
  if (!Array.isArray(options)) return [];
  return options
    .map((option) => {
      if (option == null) return null;
      if (typeof option === "string" || typeof option === "number") {
        const text = String(option);
        return { label: text, value: text };
      }
      if (typeof option === "object") {
        const value = option.value ?? option.label ?? "";
        return {
          label: String(option.label ?? option.value ?? ""),
          value: String(value),
          disabled: Boolean(option.disabled),
        };
      }
      return null;
    })
    .filter(Boolean);
}

/** Walk every component node in a schema, including Table cell nodes. */
export function walkPluginNodes(nodes, visitor, path = "$") {
  if (!nodes) return;
  if (Array.isArray(nodes)) {
    nodes.forEach((child, index) =>
      walkPluginNodes(child, visitor, `${path}[${index}]`),
    );
    return;
  }
  if (typeof nodes !== "object") return;
  const shouldContinue = visitor(nodes, path);
  if (shouldContinue === false) return;
  if (nodes.type === "Table" && Array.isArray(nodes.props?.rows)) {
    nodes.props.rows.forEach((row, rowIndex) => {
      if (!Array.isArray(row)) return;
      row.forEach((cell, cellIndex) => {
        if (cell && typeof cell === "object" && typeof cell.type === "string") {
          walkPluginNodes(
            cell,
            visitor,
            `${path}.props.rows[${rowIndex}][${cellIndex}]`,
          );
        }
      });
    });
  }
  if (nodes.children !== undefined && nodes.children !== null) {
    if (Array.isArray(nodes.children)) {
      nodes.children.forEach((child, index) =>
        walkPluginNodes(child, visitor, `${path}.children[${index}]`),
      );
    } else if (typeof nodes.children === "object") {
      walkPluginNodes(nodes.children, visitor, `${path}.children`);
    }
  }
}

/**
 * Collect default form values from schema inputs and optional meta.initialValues
 * so untouched fields are included in formState and visibleIf/disabledIf rules.
 */
export function collectInitialFormState(raw) {
  const { nodes, meta } = normalizePageSchema(raw);
  const initial = { ...(meta.initialValues ?? {}) };
  walkPluginNodes(nodes, (node) => {
    if (!INPUT_COMPONENT_TYPES.has(node.type)) return;
    const props = node.props ?? {};
    const key = props.id || props.name;
    if (!key || typeof key !== "string") return;

    const hasExplicitMeta = Object.hasOwn(initial, key);
    if (node.type === "Switch" || node.type === "Checkbox") {
      if (props.checked !== undefined) initial[key] = Boolean(props.checked);
      else if (props.defaultChecked !== undefined)
        initial[key] = Boolean(props.defaultChecked);
      else if (props.value !== undefined) initial[key] = Boolean(props.value);
      else if (!hasExplicitMeta) initial[key] = false;
      return;
    }

    if (node.type === "Slider") {
      const candidate = props.value ?? props.defaultValue;
      if (candidate !== undefined && Number.isFinite(Number(candidate))) {
        initial[key] = Number(candidate);
      } else if (!hasExplicitMeta) {
        const min = Number(props.min);
        initial[key] = Number.isFinite(min) ? min : 0;
      }
      return;
    }

    if (node.type === "Select") {
      if (props.value !== undefined) initial[key] = String(props.value);
      else if (props.defaultValue !== undefined)
        initial[key] = String(props.defaultValue);
      else if (!hasExplicitMeta) {
        const options = normalizeSelectOptions(props.options);
        initial[key] = props.placeholder ? "" : (options[0]?.value ?? "");
      }
      return;
    }

    if (node.type === "FileUpload") {
      if (!hasExplicitMeta) initial[key] = props.multiple ? [] : null;
      return;
    }

    // Input & Textarea
    if (props.value !== undefined) initial[key] = props.value;
    else if (props.defaultValue !== undefined)
      initial[key] = props.defaultValue;
    else if (!hasExplicitMeta) initial[key] = "";
  });
  return initial;
}

export function resolveSocketTopic(topic, server) {
  if (typeof topic !== "string") return null;
  const trimmed = topic.trim();
  if (!trimmed) return null;
  if (trimmed.includes("{server}") && !server) return null;
  return trimmed.replaceAll("{server}", server || "");
}

/**
 * Collect all unique WebSocket topics from both root websocketSubscriptions
 * and any descendant component props.socketTopic.
 */
export function collectWebSocketTopics(raw, server) {
  const { nodes, meta } = normalizePageSchema(raw);
  const topics = new Set();
  for (const rawTopic of meta.websocketSubscriptions ?? []) {
    const resolved = resolveSocketTopic(rawTopic, server);
    if (resolved) topics.add(resolved);
  }
  walkPluginNodes(nodes, (node) => {
    const resolved = resolveSocketTopic(node.props?.socketTopic, server);
    if (resolved) topics.add(resolved);
  });
  return [...topics];
}

function isEmptyValue(value) {
  if (value === null || value === undefined || value === "") return true;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/**
 * Evaluate declarative visibleIf / disabledIf rules safely against formState.
 * Supports:
 * - { all: [...] }, { any: [...] }, { not: rule }
 * - { field, equals, notEquals, in, notIn, gt, gte, lt, lte, contains, isEmpty }
 * - { field } (truthiness)
 */
export function evaluateRule(rule, formState = {}) {
  if (!rule || typeof rule !== "object") return undefined;

  if (Array.isArray(rule.all)) {
    return rule.all.every((sub) => evaluateRule(sub, formState) === true);
  }
  if (Array.isArray(rule.any)) {
    return rule.any.some((sub) => evaluateRule(sub, formState) === true);
  }
  if (rule.not && typeof rule.not === "object") {
    const nested = evaluateRule(rule.not, formState);
    return nested === undefined ? undefined : !nested;
  }

  const {
    field,
    equals,
    notEquals,
    in: inArray,
    notIn,
    gt,
    gte,
    lt,
    lte,
    contains,
    isEmpty,
  } = rule;
  if (!field || typeof field !== "string") return undefined;
  const fieldValue = Object.hasOwn(formState, field)
    ? formState[field]
    : undefined;

  if (equals !== undefined) return fieldValue === equals;
  if (notEquals !== undefined) return fieldValue !== notEquals;
  if (Array.isArray(inArray)) return inArray.includes(fieldValue);
  if (Array.isArray(notIn)) return !notIn.includes(fieldValue);
  if (typeof isEmpty === "boolean")
    return isEmpty ? isEmptyValue(fieldValue) : !isEmptyValue(fieldValue);
  if (contains !== undefined) {
    if (Array.isArray(fieldValue)) return fieldValue.includes(contains);
    if (typeof fieldValue === "string")
      return fieldValue.includes(String(contains));
    return false;
  }
  if (
    gt !== undefined ||
    gte !== undefined ||
    lt !== undefined ||
    lte !== undefined
  ) {
    const num = Number(fieldValue);
    if (!Number.isFinite(num) || fieldValue === "" || fieldValue == null)
      return false;
    if (gt !== undefined && !(num > Number(gt))) return false;
    if (gte !== undefined && !(num >= Number(gte))) return false;
    if (lt !== undefined && !(num < Number(lt))) return false;
    if (lte !== undefined && !(num <= Number(lte))) return false;
    return true;
  }
  return Boolean(fieldValue);
}

/**
 * Validate visible form fields declared in a plugin schema against formState.
 * Returns { valid, errors } where errors maps fieldKey -> user-facing message.
 */
export function validatePluginForm(raw, formState = {}) {
  const { nodes } = normalizePageSchema(raw);
  const errors = {};
  const safeState = formState && typeof formState === "object" ? formState : {};

  walkPluginNodes(nodes, (node) => {
    const props = node.props ?? {};
    if (props.visibleIf && evaluateRule(props.visibleIf, safeState) === false) {
      return false;
    }
    if (!INPUT_COMPONENT_TYPES.has(node.type)) return;
    if (
      props.disabled ||
      (props.disabledIf && evaluateRule(props.disabledIf, safeState) === true)
    ) {
      return;
    }
    const key = props.id || props.name;
    if (!key || typeof key !== "string") return;

    const label = props.label || key;
    const value = Object.hasOwn(safeState, key) ? safeState[key] : undefined;

    if (props.required) {
      if (node.type === "Checkbox" || node.type === "Switch") {
        if (!value) {
          errors[key] = `${label} is required.`;
          return;
        }
      } else if (
        value === null ||
        value === undefined ||
        (typeof value === "string" && value.trim() === "") ||
        (Array.isArray(value) && value.length === 0)
      ) {
        errors[key] = `${label} is required.`;
        return;
      }
    }

    if (value === null || value === undefined || value === "") return;

    if (node.type === "Input" || node.type === "Textarea") {
      const text = String(value);
      if (
        typeof props.minLength === "number" &&
        text.length < props.minLength
      ) {
        errors[key] =
          `${label} must be at least ${props.minLength} characters.`;
        return;
      }
      if (
        typeof props.maxLength === "number" &&
        text.length > props.maxLength
      ) {
        errors[key] = `${label} must be at most ${props.maxLength} characters.`;
        return;
      }
      if (typeof props.pattern === "string" && props.pattern) {
        try {
          const regex = new RegExp(props.pattern);
          if (!regex.test(text)) {
            errors[key] =
              props.patternMessage ||
              `${label} does not match the required format.`;
            return;
          }
        } catch {
          // Ignore malformed regex at runtime; flagged by validatePluginSchema.
        }
      }
    }

    if (
      (node.type === "Input" && props.type === "number") ||
      node.type === "Slider"
    ) {
      const num = Number(value);
      if (!Number.isFinite(num)) {
        errors[key] = `${label} must be a valid number.`;
        return;
      }
      if (props.min !== undefined && num < Number(props.min)) {
        errors[key] = `${label} must be at least ${props.min}.`;
        return;
      }
      if (props.max !== undefined && num > Number(props.max)) {
        errors[key] = `${label} must be at most ${props.max}.`;
      }
    }
  });

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
