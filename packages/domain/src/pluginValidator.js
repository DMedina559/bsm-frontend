import Ajv from "ajv";
import { isSafeUrl } from "./urlValidation.js";
import {
  ALLOWED_ACTION_METHODS,
  ALLOWED_ACTION_TYPES,
  ALLOWED_INPUT_TYPES,
  ALLOWED_RULE_KEYS,
  CONTAINER_COMPONENT_TYPES,
  INPUT_COMPONENT_TYPES,
  KNOWN_COMPONENT_TYPES,
  MAX_SCHEMA_DEPTH,
  MAX_SCHEMA_NODES,
  PLUGIN_ICON_NAMES,
} from "./pluginRuntimeConstants.js";
import { buildPluginPageJsonSchema } from "./componentCatalog.js";
import {
  isUnsafeRegexPattern,
  normalizePageSchema,
  normalizePluginEndpoint,
  walkPluginNodes,
} from "./pluginSchema.js";

export const PLUGIN_PAGE_JSON_SCHEMA = buildPluginPageJsonSchema();

const AjvConstructor = /** @type {any} */ (Ajv);
const ajv = new AjvConstructor({ allErrors: true, strict: true });
const validateArrayRoot = ajv.compile({
  $schema: PLUGIN_PAGE_JSON_SCHEMA.$schema,
  type: "array",
  items: { $ref: "#/definitions/node" },
  definitions: PLUGIN_PAGE_JSON_SCHEMA.definitions,
});
const validateEnvelopeRoot = ajv.compile({
  $schema: PLUGIN_PAGE_JSON_SCHEMA.$schema,
  $ref: "#/definitions/pageEnvelope",
  definitions: PLUGIN_PAGE_JSON_SCHEMA.definitions,
});
const validateComponentRoot = ajv.compile({
  $schema: PLUGIN_PAGE_JSON_SCHEMA.$schema,
  $ref: "#/definitions/rootComponentNode",
  definitions: PLUGIN_PAGE_JSON_SCHEMA.definitions,
});

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasControlChars(value) {
  return [...value].some(
    (character) =>
      character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
  );
}

function pointerToJsonPath(instancePath) {
  if (!instancePath) return "$";
  const segments = instancePath.split("/").slice(1);
  let out = "$";
  for (const rawSeg of segments) {
    const seg = rawSeg.replace(/~1/g, "/").replace(/~0/g, "~");
    if (/^\d+$/.test(seg)) {
      out += `[${seg}]`;
    } else {
      out += `.${seg}`;
    }
  }
  return out;
}

const RULE_COMPARISON_GROUPS = [
  "equals",
  "notEquals",
  "in",
  "notIn",
  "isEmpty",
  "contains",
];
const RULE_NUMERIC_OPS = ["gt", "gte", "lt", "lte"];

function validateRuleSpec(rule, path, errors, warnings, depth = 0) {
  if (depth > MAX_SCHEMA_DEPTH) {
    errors.push({
      path,
      message: `Conditional rule exceeds maximum nesting depth (${MAX_SCHEMA_DEPTH}).`,
    });
    return;
  }
  if (!isPlainObject(rule)) {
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
  const combinators = ["all", "any", "not"].filter(
    (key) => rule[key] !== undefined,
  );
  const hasCombinator = combinators.length > 0;
  if (combinators.length > 1) {
    warnings.push({
      path,
      message: `Conditional rule combines multiple combinators (${combinators.join(", ")}); only "${combinators[0]}" is evaluated.`,
    });
  }
  if (hasCombinator && rule.field !== undefined) {
    warnings.push({
      path,
      message: `Conditional rule combines "${combinators[0]}" with "field"; "field" is ignored.`,
    });
  }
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
  if (!hasCombinator) {
    const activeGroups = RULE_COMPARISON_GROUPS.filter(
      (op) => rule[op] !== undefined,
    );
    if (RULE_NUMERIC_OPS.some((op) => rule[op] !== undefined)) {
      activeGroups.push("numeric");
    }
    if (activeGroups.length > 1) {
      warnings.push({
        path,
        message: `Conditional rule mixes multiple comparison operators (${activeGroups.join(", ")}); only the highest-precedence operator is evaluated.`,
      });
    }
  }
  if (rule.all !== undefined) {
    if (!Array.isArray(rule.all)) {
      errors.push({
        path: `${path}.all`,
        message: '"all" must be an array of rules.',
      });
    } else {
      if (rule.all.length === 0) {
        warnings.push({
          path: `${path}.all`,
          message: '"all" combinator array is empty (always evaluates true).',
        });
      }
      rule.all.forEach((sub, idx) =>
        validateRuleSpec(
          sub,
          `${path}.all[${idx}]`,
          errors,
          warnings,
          depth + 1,
        ),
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
      if (rule.any.length === 0) {
        warnings.push({
          path: `${path}.any`,
          message: '"any" combinator array is empty (always evaluates false).',
        });
      }
      rule.any.forEach((sub, idx) =>
        validateRuleSpec(
          sub,
          `${path}.any[${idx}]`,
          errors,
          warnings,
          depth + 1,
        ),
      );
    }
  }
  if (rule.not !== undefined) {
    validateRuleSpec(rule.not, `${path}.not`, errors, warnings, depth + 1);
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
  for (const numOp of RULE_NUMERIC_OPS) {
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

function validateConfirmSpec(confirm, path, errors) {
  if (typeof confirm === "string") return;
  if (!isPlainObject(confirm)) {
    errors.push({
      path,
      message: 'Action "confirm" must be a string or plain options object.',
    });
    return;
  }
  for (const key of ["title", "message", "confirmLabel", "cancelLabel"]) {
    if (confirm[key] !== undefined && typeof confirm[key] !== "string") {
      errors.push({
        path: `${path}.${key}`,
        message: `Confirm "${key}" must be a string.`,
      });
    }
  }
  if (
    confirm.variant !== undefined &&
    confirm.variant !== "primary" &&
    confirm.variant !== "danger"
  ) {
    errors.push({
      path: `${path}.variant`,
      message: 'Confirm "variant" must be "primary" or "danger".',
    });
  }
}

function validateSingleActionSpec(
  action,
  path,
  errors,
  warnings,
  referencedModalIds,
  actionPropName,
) {
  if (!isPlainObject(action)) {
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
  if (action.confirm !== undefined) {
    validateConfirmSpec(action.confirm, `${path}.confirm`, errors);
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
    if (
      action.type === "api_call" &&
      action.payload !== undefined &&
      !isPlainObject(action.payload)
    ) {
      errors.push({
        path: `${path}.payload`,
        message: 'api_call "payload" must be a plain object.',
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
    if (action.params !== undefined && !isPlainObject(action.params)) {
      errors.push({
        path: `${path}.params`,
        message: 'Navigate action "params" must be a plain object.',
      });
    }
    if (
      action.route !== undefined &&
      (typeof action.route !== "string" ||
        !action.route.startsWith("/") ||
        action.route.startsWith("//") ||
        action.route.includes("\\") ||
        hasControlChars(action.route))
    ) {
      errors.push({
        path: `${path}.route`,
        message: "Navigate action route must be a safe internal route.",
      });
    }
    if (
      action.dynamicParam !== undefined &&
      actionPropName !== "onChangeAction" &&
      actionPropName !== "onTabChangeAction"
    ) {
      warnings.push({
        path: `${path}.dynamicParam`,
        message:
          '"dynamicParam" is only populated on onChangeAction (inputs) and onTabChangeAction (Tabs).',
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
    if (typeof action.modalId !== "string" || !action.modalId.trim()) {
      errors.push({
        path: `${path}.modalId`,
        message: 'open_modal action requires a non-empty string "modalId".',
      });
    } else if (referencedModalIds) {
      referencedModalIds.push({ id: action.modalId, path });
    }
  }
  if (action.type === "copy") {
    if (action.text === undefined && action.content === undefined) {
      warnings.push({
        path,
        message:
          'copy action has neither "text" nor "content" and will copy an empty string.',
      });
    }
  }
  if (action.type === "set_field") {
    const hasField =
      typeof action.field === "string" && action.field.trim().length > 0;
    const hasFields = isPlainObject(action.fields);
    if (action.field !== undefined && !hasField) {
      errors.push({
        path: `${path}.field`,
        message: 'set_field "field" must be a non-empty string.',
      });
    }
    if (action.fields !== undefined && !hasFields) {
      errors.push({
        path: `${path}.fields`,
        message: 'set_field "fields" must be a plain object.',
      });
    }
    if (
      !hasField &&
      !hasFields &&
      action.field === undefined &&
      action.fields === undefined
    ) {
      errors.push({
        path,
        message: 'set_field action requires "field" or "fields".',
      });
    }
  }
  if (
    action.type === "toast" &&
    (typeof action.message !== "string" || !action.message.trim())
  ) {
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
  actionPropName,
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
        actionPropName,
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
    actionPropName,
  );
}

function validateMetaFields(target, prefix, errors) {
  if (!isPlainObject(target)) return;
  if (
    target.refreshInterval !== undefined &&
    (typeof target.refreshInterval !== "number" ||
      !Number.isFinite(target.refreshInterval) ||
      target.refreshInterval < 0)
  ) {
    errors.push({
      path: `${prefix}.refreshInterval`,
      message: "refreshInterval must be a non-negative finite number.",
    });
  }
  if (target.websocketSubscriptions !== undefined) {
    if (!Array.isArray(target.websocketSubscriptions)) {
      errors.push({
        path: `${prefix}.websocketSubscriptions`,
        message: "websocketSubscriptions must be an array of topic strings.",
      });
    } else {
      target.websocketSubscriptions.forEach((topic, index) => {
        if (typeof topic !== "string" || !topic.trim()) {
          errors.push({
            path: `${prefix}.websocketSubscriptions[${index}]`,
            message:
              "Each WebSocket subscription topic must be a non-empty string.",
          });
        }
      });
    }
  }
}

function validateEnvelopeMeta(raw, errors) {
  if (!isPlainObject(raw)) return;
  validateMetaFields(raw, "$", errors);
  if (Object.hasOwn(raw, "type") && isPlainObject(raw.props)) {
    validateMetaFields(raw.props, "$.props", errors);
  }
  if (raw.initialValues !== undefined && !isPlainObject(raw.initialValues)) {
    errors.push({
      path: "$.initialValues",
      message: "initialValues must be a plain key/value object.",
    });
  }
}

function runRootAjvValidation(raw) {
  if (Array.isArray(raw)) {
    const ok = validateArrayRoot(raw);
    return { ok, errors: ok ? [] : (validateArrayRoot.errors ?? []) };
  }
  if (isPlainObject(raw)) {
    const isEnvelope =
      !Object.hasOwn(raw, "type") &&
      (Object.hasOwn(raw, "body") || Object.hasOwn(raw, "layout"));
    if (isEnvelope) {
      const ok = validateEnvelopeRoot(raw);
      return { ok, errors: ok ? [] : (validateEnvelopeRoot.errors ?? []) };
    }
    if (Object.hasOwn(raw, "type")) {
      const ok = validateComponentRoot(raw);
      return { ok, errors: ok ? [] : (validateComponentRoot.errors ?? []) };
    }
  }
  return { ok: true, errors: [] };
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

  const { nodes } = normalizePageSchema(raw);
  const seenFieldKeys = new Set();
  const seenModalIds = new Set();
  const referencedModalIds = [];
  let limitHit = false;

  walkPluginNodes(
    nodes,
    (node, path) => {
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
      if (
        !CONTAINER_COMPONENT_TYPES.has(node.type) &&
        node.children !== undefined &&
        node.children !== null
      ) {
        errors.push({
          path: `${path}.children`,
          message: `Component "${node.type}" does not accept children.`,
        });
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

        if (
          node.type === "Input" &&
          props.type !== undefined &&
          !ALLOWED_INPUT_TYPES.has(props.type)
        ) {
          errors.push({
            path: `${path}.props.type`,
            message: `Unsupported Input type "${String(props.type)}".`,
          });
        }

        if (typeof props.pattern === "string" && props.pattern) {
          if (isUnsafeRegexPattern(props.pattern)) {
            errors.push({
              path: `${path}.props.pattern`,
              message:
                "Pattern exceeds safe length or contains nested quantifiers.",
            });
          } else {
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
      }

      if (node.type === "Modal") {
        if (typeof props.id !== "string" || !props.id.trim()) {
          warnings.push({
            path,
            message:
              'Modal is missing an "id" and cannot be opened by actions.',
          });
        } else if (seenModalIds.has(props.id)) {
          warnings.push({
            path,
            message: `Duplicate Modal id "${props.id}".`,
          });
        } else {
          seenModalIds.add(props.id);
        }
      }

      if (node.type === "Tabs" && Array.isArray(node.children)) {
        const seenTabIds = new Set();
        node.children.forEach((child, idx) => {
          if (!isPlainObject(child)) return;
          const tabId = child.props?.id;
          if (tabId === undefined || tabId === null || tabId === "") {
            warnings.push({
              path: `${path}.children[${idx}]`,
              message: 'Tab child is missing a non-empty "id".',
            });
          } else if (seenTabIds.has(tabId)) {
            warnings.push({
              path: `${path}.children[${idx}]`,
              message: `Duplicate Tab id "${String(tabId)}".`,
            });
          } else {
            seenTabIds.add(tabId);
          }
        });
      }

      if (node.type === "Icon" || props.icon) {
        const iconName = node.type === "Icon" ? props.name : props.icon;
        if (
          node.type === "Icon" &&
          (typeof iconName !== "string" || !iconName)
        ) {
          warnings.push({
            path,
            message: 'Icon is missing a "name" and will fall back to "Info".',
          });
        } else if (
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
        if (typeof props.src !== "string" || !props.src.trim()) {
          errors.push({
            path: `${path}.props.src`,
            message: `${node.type} requires a safe "src" URL.`,
          });
        } else if (!isSafeUrl(props.src)) {
          errors.push({
            path: `${path}.props.src`,
            message: `Unsafe URL "${props.src}" will be blocked.`,
          });
        } else if (/^http:\/\//i.test(props.src.trim())) {
          warnings.push({
            path: `${path}.props.src`,
            message: `Insecure http:// URL on ${node.type} will be blocked on HTTPS pages.`,
          });
        }
      }

      if (node.type === "Link") {
        if (typeof props.href !== "string" || !props.href.trim()) {
          errors.push({
            path: `${path}.props.href`,
            message: 'Link requires a safe "href" URL.',
          });
        } else {
          const trimmedHref = props.href.trim();
          const isAnchor = trimmedHref.startsWith("#");
          if (
            (isAnchor &&
              (trimmedHref.includes("\\") || hasControlChars(trimmedHref))) ||
            (!isAnchor && !isSafeUrl(trimmedHref))
          ) {
            errors.push({
              path: `${path}.props.href`,
              message: `Unsafe link href "${props.href}" will be blocked.`,
            });
          }
        }
      }

      if (node.type === "FileDownload") {
        if (!normalizePluginEndpoint(props.endpoint)) {
          errors.push({
            path: `${path}.props.endpoint`,
            message: "FileDownload requires a safe same-origin endpoint.",
          });
        }
        if (props.onClickAction !== undefined) {
          warnings.push({
            path: `${path}.props.onClickAction`,
            message:
              "FileDownload uses its built-in download handler; onClickAction is ignored.",
          });
        }
      }

      if (node.type === "Table") {
        if (props.rows !== undefined && !Array.isArray(props.rows)) {
          errors.push({
            path: `${path}.props.rows`,
            message: "Table rows must be a 2D array.",
          });
        } else if (Array.isArray(props.rows)) {
          props.rows.forEach((row, rIndex) => {
            if (!Array.isArray(row)) {
              errors.push({
                path: `${path}.props.rows[${rIndex}]`,
                message: "Each Table row must be an array of cells.",
              });
              return;
            }
            row.forEach((cell, cIndex) => {
              if (
                cell &&
                typeof cell === "object" &&
                !Array.isArray(cell) &&
                Object.hasOwn(cell, "type") &&
                typeof cell.type !== "string"
              ) {
                errors.push({
                  path: `${path}.props.rows[${rIndex}][${cIndex}].type`,
                  message: "Table cell component node type must be a string.",
                });
              }
            });
          });
        }
      }

      if (node.type === "DraggableList") {
        if (props.items !== undefined && !Array.isArray(props.items)) {
          errors.push({
            path: `${path}.props.items`,
            message: "DraggableList items must be an array.",
          });
        } else if (Array.isArray(props.items)) {
          const seenItemIds = new Set();
          props.items.forEach((item, idx) => {
            const itemId = item?.id ?? item?.uuid;
            if (itemId === undefined || itemId === null || itemId === "") {
              warnings.push({
                path: `${path}.props.items[${idx}]`,
                message: 'DraggableList item is missing an "id" or "uuid".',
              });
            } else if (seenItemIds.has(itemId)) {
              warnings.push({
                path: `${path}.props.items[${idx}]`,
                message: `Duplicate DraggableList item id "${String(itemId)}".`,
              });
            } else {
              seenItemIds.add(itemId);
            }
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
        if (props[actionProp] !== undefined) {
          validateActionProp(
            props[actionProp],
            `${path}.props.${actionProp}`,
            errors,
            warnings,
            referencedModalIds,
            actionProp,
          );
        }
      }
    },
    "$",
    {
      includeLeafChildren: true,
      includeItemTemplate: true,
      onLimit: (kind, limitPath, limit) => {
        limitHit = true;
        errors.push({
          path: limitPath,
          message:
            kind === "depth"
              ? `Schema exceeds maximum nesting depth (${limit}).`
              : `Schema exceeds maximum node count (${limit}).`,
        });
      },
      onNestedArray: (nestedPath) => {
        errors.push({
          path: nestedPath,
          message:
            "Nested arrays are not valid component nodes; wrap children in a layout component.",
        });
      },
    },
  );

  for (const ref of referencedModalIds) {
    if (ref.id && !seenModalIds.has(ref.id)) {
      warnings.push({
        path: ref.path,
        message: `Modal "${ref.id}" is not defined in this schema.`,
      });
    }
  }

  if (!limitHit) {
    const ajvResult = runRootAjvValidation(raw);
    if (!ajvResult.ok && ajvResult.errors.length > 0) {
      const semanticErrorPaths = new Set(errors.map((e) => e.path));
      const warningPaths = new Set(warnings.map((w) => w.path));
      const seen = new Set();
      let ajvAdded = 0;

      for (const err of ajvResult.errors) {
        if (
          err.keyword === "if" ||
          err.keyword === "oneOf" ||
          err.keyword === "anyOf"
        ) {
          continue;
        }
        const errPath = pointerToJsonPath(err.instancePath);
        if (semanticErrorPaths.has(errPath)) continue;
        // Preserve intentional warning-only diagnostics (e.g., empty `{}` rule, missing Modal id / Icon name).
        if (
          warningPaths.has(errPath) &&
          (err.keyword === "minProperties" || err.keyword === "required")
        ) {
          continue;
        }
        if (
          err.keyword === "required" &&
          err.params?.missingProperty &&
          warningPaths.has(errPath.replace(/\.props$/, ""))
        ) {
          continue;
        }
        const message =
          err.message || "Schema does not match the plugin page format.";
        const sig = `${errPath}|${message}`;
        if (seen.has(sig)) continue;
        seen.add(sig);
        errors.push({ path: errPath, message });
        ajvAdded += 1;
        if (ajvAdded >= 15) break;
      }

      if (errors.length === 0) {
        const firstNonWarning = ajvResult.errors.find((err) => {
          const errPath = pointerToJsonPath(err.instancePath);
          return !warningPaths.has(errPath);
        });
        if (firstNonWarning) {
          errors.push({
            path: pointerToJsonPath(firstNonWarning.instancePath),
            message:
              firstNonWarning.message ||
              "Schema does not match the plugin page format.",
          });
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
