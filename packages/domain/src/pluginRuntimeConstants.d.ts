/**
 * Lightweight runtime constants shared by DynamicPage, PluginRenderer,
 * usePluginActions, and the full componentCatalog / pluginValidator modules.
 *
 * Kept tiny (~1.5 KB) so live DynamicPage routes never pull in Ajv or the full
 * documentation/snippet catalog.
 */
export const PLUGIN_ICON_NAMES_LIST: readonly string[];
export const PLUGIN_ICON_NAMES: Set<string>;
export const ALLOWED_ACTION_METHODS: Set<string>;
export const ALLOWED_ACTION_TYPES: Set<string>;
export const ALLOWED_RULE_KEYS: Set<string>;
export const LAYOUT_COMPONENT_TYPES: Set<string>;
export const INPUT_COMPONENT_TYPES: Set<string>;
export const DISPLAY_COMPONENT_TYPES: Set<string>;
export const MAX_SCHEMA_DEPTH: 32;
export const MAX_SCHEMA_NODES: 1000;
export const MAX_PATTERN_LENGTH: 256;
export const ALLOWED_INPUT_TYPES: Set<string>;
export const CONTAINER_COMPONENT_TYPES: Set<string>;
export const BADGE_VARIANTS: Set<string>;
export const ALERT_VARIANTS: Set<string>;
export const STATUS_INDICATOR_VALUES: Set<string>;
export const UNSAFE_OBJECT_KEYS: Set<string>;
export const ACTION_COMPONENT_TYPES: Set<string>;
export const KNOWN_COMPONENT_TYPES: Set<string>;
