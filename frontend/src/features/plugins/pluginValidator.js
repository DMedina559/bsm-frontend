import Ajv from "ajv";
import { isSafeUrl } from "../../utils/urlValidation";
import {
  ALLOWED_ACTION_METHODS,
  ALLOWED_ACTION_TYPES,
  ALLOWED_RULE_KEYS,
  INPUT_COMPONENT_TYPES,
  KNOWN_COMPONENT_TYPES,
  PLUGIN_ICON_NAMES,
} from "./pluginRuntimeConstants";
import { buildPluginPageJsonSchema } from "./componentCatalog";
import {
  normalizePageSchema,
  normalizePluginEndpoint,
  walkPluginNodes,
} from "./pluginSchema";

export const PLUGIN_PAGE_JSON_SCHEMA = buildPluginPageJsonSchema();

const ajv = new Ajv({ allErrors: true, strict: false });
const compiledSchemaValidator = ajv.compile(PLUGIN_PAGE_JSON_SCHEMA);

function validateRuleSpec(rule, path, errors, warnings) {
  if (!rule || typeof rule !== "object" || Array.isArray(rule)) {
    errors.push({ path, message: "Conditional rule must be an object." });
    return;
  }
  const keys = Object.keys(rule);
  if (keys.length === 0) {
    warnings.push({ path, message: "Conditional rule is empty." });
    return;
  }
  for (const key of keys) {
    if (!ALLOWED_RULE_KEYS.has(key)) {
      errors.push({
        path: `${path}.${key}`,
        message: `Unknown rule operator "${key}". Allowed: ${[...ALLOWED_RULE_KEYS].join(", ")}.`,
      });
    }
  }
  const hasCombinator =
    rule.all !== undefined || rule.any !== undefined || rule.not !== undefined;
  if (
    !hasCombinator &&
    (typeof rule.field !== "string" || !rule.field.trim())
  ) {
    errors.push({
      path,
      message:
        'Conditional rule requires a "field" name or combinator (all/any/not).',
    });
  }
  if (rule.all !== undefined) {
    if (!Array.isArray(rule.all)) {
      errors.push({
        path: `${path}.all`,
        message: '"all" must be an array of rules.',
      });
    } else {
      rule.all.forEach((sub, idx) =>
        validateRuleSpec(sub, `${path}.all[${idx}]`, errors, warnings),
      );
    }
  }
  if (rule.any !== undefined) {
    if (!Array.isArray(rule.any)) {
      errors.push({
        path: `${path}.any`,
        message: '"any" must be an array of rules.',
      });
    } else {
      rule.any.forEach((sub, idx) =>
        validateRuleSpec(sub, `${path}.any[${idx}]`, errors, warnings),
      );
    }
  }
  if (rule.not !== undefined) {
    validateRuleSpec(rule.not, `${path}.not`, errors, warnings);
  }
  if (rule.in !== undefined && !Array.isArray(rule.in)) {
    errors.push({
      path: `${path}.in`,
      message: '"in" operator requires an array.',
    });
  }
  if (rule.notIn !== undefined && !Array.isArray(rule.notIn)) {
    errors.push({
      path: `${path}.notIn`,
      message: '"notIn" operator requires an array.',
    });
  }
  if (rule.isEmpty !== undefined && typeof rule.isEmpty !== "boolean") {
    errors.push({
      path: `${path}.isEmpty`,
      message: '"isEmpty" operator requires a boolean.',
    });
  }
  for (const numOp of ["gt", "gte", "lt", "lte"]) {
    if (
      rule[numOp] !== undefined &&
      (typeof rule[numOp] !== "number" || !Number.isFinite(rule[numOp]))
    ) {
      errors.push({
        path: `${path}.${numOp}`,
        message: `"${numOp}" operator requires a finite number.`,
      });
    }
  }
}

function validateSingleActionSpec(
  action,
  path,
  errors,
  warnings,
  referencedModalIds,
) {
  if (!action || typeof action !== "object" || Array.isArray(action)) {
    errors.push({ path, message: "Action must be an object." });
    return;
  }
  if (!ALLOWED_ACTION_TYPES.has(action.type)) {
    errors.push({
      path: `${path}.type`,
      message: `Unknown action type "${String(action.type)}".`,
    });
    return;
  }
  if (action.type === "api_call" || action.type === "download_file") {
    if (!normalizePluginEndpoint(action.endpoint)) {
      errors.push({
        path: `${path}.endpoint`,
        message: `Action "${action.type}" requires a safe same-origin endpoint.`,
      });
    }
    if (
      action.type === "api_call" &&
      action.method !== undefined &&
      !ALLOWED_ACTION_METHODS.has(String(action.method).toUpperCase())
    ) {
      errors.push({
        path: `${path}.method`,
        message: `Unsupported HTTP method "${String(action.method)}".`,
      });
    }
  }
  if (action.type === "navigate") {
    if (action.url !== undefined && !normalizePluginEndpoint(action.url)) {
      errors.push({
        path: `${path}.url`,
        message: "Navigate action url must be a safe same-origin path.",
      });
    }
    if (
      action.route !== undefined &&
      (typeof action.route !== "string" ||
        !action.route.startsWith("/") ||
        action.route.startsWith("//") ||
        action.route.includes("\\"))
    ) {
      errors.push({
        path: `${path}.route`,
        message: "Navigate action route must be a safe internal route.",
      });
    }
    if (
      action.url === undefined &&
      action.params === undefined &&
      action.route === undefined &&
      action.dynamicParam === undefined
    ) {
      warnings.push({
        path,
        message: "Navigate action has no url, params, or route.",
      });
    }
  }
  if (action.type === "open_modal") {
    if (!action.modalId) {
      errors.push({
        path: `${path}.modalId`,
        message: 'open_modal action requires a "modalId".',
      });
    } else if (referencedModalIds) {
      referencedModalIds.push({ id: action.modalId, path });
    }
  }
  if (action.type === "set_field" && !action.field && !action.fields) {
    errors.push({
      path,
      message: 'set_field action requires "field" or "fields".',
    });
  }
  if (action.type === "toast" && !action.message) {
    errors.push({
      path: `${path}.message`,
      message: 'toast action requires a "message".',
    });
  }
}

function validateActionProp(
  actionOrList,
  path,
  errors,
  warnings,
  referencedModalIds,
) {
  if (Array.isArray(actionOrList)) {
    if (actionOrList.length === 0) {
      warnings.push({ path, message: "Action array is empty." });
      return;
    }
    actionOrList.forEach((entry, index) =>
      validateSingleActionSpec(
        entry,
        `${path}[${index}]`,
        errors,
        warnings,
        referencedModalIds,
      ),
    );
    return;
  }
  validateSingleActionSpec(
    actionOrList,
    path,
    errors,
    warnings,
    referencedModalIds,
  );
}

function validateEnvelopeMeta(raw, errors) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
  if (
    raw.refreshInterval !== undefined &&
    (typeof raw.refreshInterval !== "number" ||
      !Number.isFinite(raw.refreshInterval) ||
      raw.refreshInterval < 0)
  ) {
    errors.push({
      path: "$.refreshInterval",
      message: "refreshInterval must be a non-negative finite number.",
    });
  }
  if (raw.websocketSubscriptions !== undefined) {
    if (!Array.isArray(raw.websocketSubscriptions)) {
      errors.push({
        path: "$.websocketSubscriptions",
        message: "websocketSubscriptions must be an array of topic strings.",
      });
    } else {
      raw.websocketSubscriptions.forEach((topic, index) => {
        if (typeof topic !== "string" || !topic.trim()) {
          errors.push({
            path: `$.websocketSubscriptions[${index}]`,
            message:
              "Each WebSocket subscription topic must be a non-empty string.",
          });
        }
      });
    }
  }
  if (
    raw.initialValues !== undefined &&
    (typeof raw.initialValues !== "object" ||
      raw.initialValues === null ||
      Array.isArray(raw.initialValues))
  ) {
    errors.push({
      path: "$.initialValues",
      message: "initialValues must be a plain key/value object.",
    });
  }
}

/**
 * Validate a dynamic page schema with Ajv + semantic plugin checks.
 * Used by Playground live diagnostics and tests (not bundled into DynamicPage).
 */
export function validatePluginSchema(raw) {
  const errors = [];
  const warnings = [];
  if (raw === null || raw === undefined || typeof raw !== "object") {
    return {
      valid: false,
      errors: [
        { path: "$", message: "Schema root must be an object or array." },
      ],
      warnings,
    };
  }

  validateEnvelopeMeta(raw, errors);

  const ajvValid = compiledSchemaValidator(raw);
  const { nodes } = normalizePageSchema(raw);
  const seenFieldKeys = new Set();
  const seenModalIds = new Set();
  const referencedModalIds = [];

  walkPluginNodes(nodes, (node, path) => {
    if (typeof node.type !== "string" || !node.type) {
      errors.push({
        path: `${path}.type`,
        message: "Component node is missing a string type.",
      });
      return;
    }
    if (!KNOWN_COMPONENT_TYPES.has(node.type)) {
      errors.push({
        path: `${path}.type`,
        message: `Unknown component type "${node.type}".`,
      });
      return;
    }
    if (
      node.props !== undefined &&
      (typeof node.props !== "object" ||
        node.props === null ||
        Array.isArray(node.props))
    ) {
      errors.push({
        path: `${path}.props`,
        message: "Component props must be an object.",
      });
      return;
    }
    const props = node.props ?? {};

    if (props.visibleIf !== undefined) {
      validateRuleSpec(
        props.visibleIf,
        `${path}.props.visibleIf`,
        errors,
        warnings,
      );
    }
    if (props.disabledIf !== undefined) {
      validateRuleSpec(
        props.disabledIf,
        `${path}.props.disabledIf`,
        errors,
        warnings,
      );
    }

    if (INPUT_COMPONENT_TYPES.has(node.type)) {
      const key = props.id || props.name;
      if (!key) {
        warnings.push({
          path,
          message: `${node.type} has no "id" or "name"; its value will not be tracked in formState.`,
        });
      } else if (seenFieldKeys.has(key)) {
        warnings.push({
          path,
          message: `Duplicate form field key "${key}".`,
        });
      } else {
        seenFieldKeys.add(key);
      }

      if (typeof props.pattern === "string" && props.pattern) {
        try {
          new RegExp(props.pattern);
        } catch {
          errors.push({
            path: `${path}.props.pattern`,
            message: `Invalid regular expression pattern "${props.pattern}".`,
          });
        }
      }
    }

    if (node.type === "Modal") {
      if (!props.id) {
        warnings.push({
          path,
          message: 'Modal is missing an "id" and cannot be opened by actions.',
        });
      } else {
        seenModalIds.add(props.id);
      }
    }

    if (node.type === "Icon" || props.icon) {
      const iconName = node.type === "Icon" ? props.name : props.icon;
      if (
        typeof iconName === "string" &&
        iconName &&
        !PLUGIN_ICON_NAMES.has(iconName)
      ) {
        warnings.push({
          path,
          message: `Unknown icon "${iconName}" will fall back to "Info".`,
        });
      }
    }

    if (node.type === "iframe" || node.type === "Image") {
      if (typeof props.src === "string" && !isSafeUrl(props.src)) {
        errors.push({
          path: `${path}.props.src`,
          message: `Unsafe URL "${props.src}" will be blocked.`,
        });
      }
    }

    if (node.type === "Link") {
      if (
        typeof props.href === "string" &&
        !props.href.trim().startsWith("#") &&
        !isSafeUrl(props.href)
      ) {
        errors.push({
          path: `${path}.props.href`,
          message: `Unsafe link href "${props.href}" will be blocked.`,
        });
      }
    }

    if (node.type === "FileDownload") {
      if (!normalizePluginEndpoint(props.endpoint)) {
        errors.push({
          path: `${path}.props.endpoint`,
          message: "FileDownload requires a safe same-origin endpoint.",
        });
      }
    }

    if (node.type === "DraggableList") {
      if (props.items !== undefined && !Array.isArray(props.items)) {
        errors.push({
          path: `${path}.props.items`,
          message: "DraggableList items must be an array.",
        });
      }
    }

    if (node.type === "Chart" && props.series !== undefined) {
      if (!Array.isArray(props.series)) {
        errors.push({
          path: `${path}.props.series`,
          message: "Chart series must be an array.",
        });
      }
    }

    for (const actionProp of [
      "onClickAction",
      "onChangeAction",
      "onReorderAction",
      "onTabChangeAction",
    ]) {
      if (props[actionProp]) {
        validateActionProp(
          props[actionProp],
          `${path}.props.${actionProp}`,
          errors,
          warnings,
          referencedModalIds,
        );
      }
    }
  });

  for (const ref of referencedModalIds) {
    if (ref.id && !seenModalIds.has(ref.id)) {
      warnings.push({
        path: ref.path,
        message: `Modal "${ref.id}" is not defined in this schema.`,
      });
    }
  }

  if (!ajvValid && errors.length === 0 && compiledSchemaValidator.errors) {
    const seen = new Set();
    for (const err of compiledSchemaValidator.errors) {
      const errPath = err.instancePath || "$";
      const message =
        err.message || "Schema does not match the plugin page format.";
      const sig = `${errPath}|${message}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      errors.push({ path: errPath, message });
      if (errors.length >= 10) break;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
