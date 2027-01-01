export function isUnsafeRegexPattern(pattern: any): boolean;
/**
 * Validate that a plugin endpoint (schema fetch, api_call, download_file, navigate.url)
 * resolves strictly within the current origin over http/https without traversal tricks.
 */
export function normalizePluginEndpoint(url: any): string | null;
/**
 * Normalize either a legacy array/node schema or the optional page envelope
 * ({ title, description, refreshInterval, websocketSubscriptions, initialValues, body }).
 */
export function normalizePageSchema(raw: any):
  | {
      nodes: null;
      meta: {};
    }
  | {
      nodes: any[];
      meta: {};
    }
  | {
      nodes: any;
      meta: {
        title: any;
        description: any;
        refreshInterval: any;
        websocketSubscriptions: any;
        initialValues: any;
      };
    };
export function normalizeSelectOptions(options: any): (
  | {
      label: string;
      value: string;
      disabled?: undefined;
    }
  | {
      label: string;
      value: string;
      disabled: boolean;
    }
  | null
)[];
/**
 * Walk every component node in a schema, including Table cell nodes and
 * DraggableList.props.itemTemplate, with recursion depth and node count caps.
 */
export function walkPluginNodes(
  nodes: any,
  visitor: any,
  path?: string,
  options?: {},
): void;
/**
 * Collect default form values from schema inputs and optional meta.initialValues
 * so untouched fields are included in formState and visibleIf/disabledIf rules.
 */
export function collectInitialFormState(raw: any): {};
export function resolveSocketTopic(topic: any, server: any): string | null;
/**
 * Collect all unique WebSocket topics from both root websocketSubscriptions
 * and any descendant component props.socketTopic.
 */
export function collectWebSocketTopics(raw: any, server: any): any[];
/**
 * Evaluate declarative visibleIf / disabledIf rules safely against formState.
 * Supports:
 * - { all: [...] }, { any: [...] }, { not: rule }
 * - { field, equals, notEquals, in, notIn, gt, gte, lt, lte, contains, isEmpty }
 * - { field } (truthiness)
 */
export function evaluateRule(rule: any, formState?: {}, depth?: number): any;
/**
 * Validate visible form fields declared in a plugin schema against formState.
 * Skips closed Modals, hidden subtrees, leaf children, and itemTemplates.
 * Returns { valid, errors } where errors maps fieldKey -> user-facing message.
 */
export function validatePluginForm(
  raw: any,
  formState?: {},
  {
    activeModalId,
  }?: {
    activeModalId?: null | undefined;
  },
): {
  valid: boolean;
  errors: {};
};
import { ACTION_COMPONENT_TYPES } from "./pluginRuntimeConstants.js";
import { ALLOWED_ACTION_METHODS } from "./pluginRuntimeConstants.js";
import { ALLOWED_ACTION_TYPES } from "./pluginRuntimeConstants.js";
import { ALLOWED_INPUT_TYPES } from "./pluginRuntimeConstants.js";
import { CONTAINER_COMPONENT_TYPES } from "./pluginRuntimeConstants.js";
import { DISPLAY_COMPONENT_TYPES } from "./pluginRuntimeConstants.js";
import { INPUT_COMPONENT_TYPES } from "./pluginRuntimeConstants.js";
import { KNOWN_COMPONENT_TYPES } from "./pluginRuntimeConstants.js";
import { LAYOUT_COMPONENT_TYPES } from "./pluginRuntimeConstants.js";
import { MAX_PATTERN_LENGTH } from "./pluginRuntimeConstants.js";
import { MAX_SCHEMA_DEPTH } from "./pluginRuntimeConstants.js";
import { MAX_SCHEMA_NODES } from "./pluginRuntimeConstants.js";
import { PLUGIN_ICON_NAMES } from "./pluginRuntimeConstants.js";
export {
  ACTION_COMPONENT_TYPES,
  ALLOWED_ACTION_METHODS,
  ALLOWED_ACTION_TYPES,
  ALLOWED_INPUT_TYPES,
  CONTAINER_COMPONENT_TYPES,
  DISPLAY_COMPONENT_TYPES,
  INPUT_COMPONENT_TYPES,
  KNOWN_COMPONENT_TYPES,
  LAYOUT_COMPONENT_TYPES,
  MAX_PATTERN_LENGTH,
  MAX_SCHEMA_DEPTH,
  MAX_SCHEMA_NODES,
  PLUGIN_ICON_NAMES,
};
