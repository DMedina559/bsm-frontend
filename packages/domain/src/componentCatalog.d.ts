export {
  ALLOWED_ACTION_METHODS,
  PLUGIN_ICON_NAMES,
  PLUGIN_ICON_NAMES_LIST,
} from "./pluginRuntimeConstants.js";

export const PLUGIN_UI_SCHEMA_VERSION: string;
export const COMPONENT_CATEGORIES: readonly { id: string; label: string }[];
export const PAGE_ENVELOPE_SPEC: Readonly<Record<string, unknown>>;
export const RULE_OPERATORS_SPEC: readonly Readonly<Record<string, unknown>>[];
export const ACTION_SPECS: readonly Readonly<Record<string, unknown>>[];
export const ALLOWED_ACTION_TYPES: Set<string>;
export const COMPONENT_CATALOG: readonly Readonly<Record<string, unknown>>[];
export const COMPONENT_CATALOG_BY_TYPE: Readonly<
  Record<string, Readonly<Record<string, unknown>>>
>;
export const LAYOUT_COMPONENT_TYPES: Set<string>;
export const INPUT_COMPONENT_TYPES: Set<string>;
export const DISPLAY_COMPONENT_TYPES: Set<string>;
export const ACTION_COMPONENT_TYPES: Set<string>;
export const KNOWN_COMPONENT_TYPES: Set<string>;

export function getComponentSpec(
  type: string,
): Readonly<Record<string, unknown>> | null;
export function buildPluginPageJsonSchema(): Record<string, unknown>;
export function buildComponentRegistryManifest(): Record<string, unknown>;
export function buildComponentMarkdownDocs(): string;
export function extractRawSocketTopics(schema: unknown): string[];
export function applyPageEnvelopeSettings(
  schema: unknown,
  settings: Record<string, unknown>,
): Record<string, unknown>;
export function insertComponentsIntoSchema(
  schema: unknown,
  components: unknown[],
  options?: Record<string, unknown>,
): unknown;
export function schemaToPythonDict(
  value: unknown,
  indent?: number,
  depth?: number,
): string;
