import { createJsonEnvelope, parseJsonEnvelope } from "./jsonEnvelope.js";
import { BUILT_IN_THEMES } from "./theme.js";
import {
  FONT_PRESETS,
  HEX_COLOR_RE,
  OVERRIDE_KEYS,
  OVERRIDE_TOKEN_META,
  RADIUS_PRESETS,
  contrast,
  deriveTokens,
  generatePaletteFromAccent,
  normalizeHex,
} from "./themeColors.js";

export { contrast };

export const PALETTE_JSON_KIND = "theme-palette";

export const PALETTE_FIELDS = {
  accent: "Accent",
  page: "Page background",
  surface: "Panel background",
  text: "Text",
  muted: "Secondary text",
};

export const DEFAULT_LIGHT_PALETTE = {
  accent: "#087b57",
  page: "#f3f6f4",
  surface: "#ffffff",
  text: "#16291e",
  muted: "#50685b",
};

export const DEFAULT_PALETTE = {
  name: "My palette",
  description: "",
  author: "",
  version: "",
  accent: "#159568",
  page: "#101a16",
  surface: "#192820",
  text: "#eaf5ee",
  muted: "#a7bdae",
};

function validateCoreColors(value, label = "Palette") {
  const result = {};
  for (const key of Object.keys(PALETTE_FIELDS)) {
    const raw = value?.[key];
    if (typeof raw !== "string" || !HEX_COLOR_RE.test(raw)) {
      throw new Error(`${label} colors must be six-digit hex colors.`);
    }
    result[key] = raw.toLowerCase();
  }
  const customCss = validateCustomCss(value.customCss);
  if (customCss) {
    result.customCss = customCss;
  }

  return result;
}

function validateOverrides(overrides) {
  if (overrides === undefined || overrides === null) return undefined;
  if (typeof overrides !== "object" || Array.isArray(overrides)) {
    throw new Error("Palette token overrides must be an object.");
  }
  const clean = {};
  for (const key of OVERRIDE_KEYS) {
    const raw = overrides[key];
    if (raw === undefined || raw === null || raw === "") continue;
    const normalized = normalizeHex(raw);
    if (!normalized) {
      throw new Error(
        `Override color for "${OVERRIDE_TOKEN_META[key].label}" must be a valid hex color.`,
      );
    }
    clean[key] = normalized;
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

export const MAX_CUSTOM_CSS_LENGTH = 32768;

export function validateCustomCss(raw) {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "string") {
    throw new Error("Custom CSS must be text.");
  }
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > MAX_CUSTOM_CSS_LENGTH) {
    throw new Error("Custom CSS exceeds the 32 KB limit.");
  }
  if (/@import\b/i.test(trimmed)) {
    throw new Error("External @import rules are not allowed in custom CSS.");
  }
  if (/url\(\s*["']?\s*(?:https?:|\/\/)/i.test(trimmed)) {
    throw new Error(
      "External http/https url() references are not allowed in custom CSS.",
    );
  }
  return trimmed;
}

function scopeCustomCss(css, themeAttr) {
  return css.replace(
    /:root\[data-theme(?:=(?:"[^"]*"|'[^']*'|[^\]]+))?\]/g,
    `:root${themeAttr}`,
  );
}

export function validatePalette(value) {
  if (
    !value ||
    typeof value.name !== "string" ||
    !value.name.trim() ||
    value.name.length > 60
  )
    throw new Error("Enter a palette name (up to 60 characters).");
  if (
    value.description !== undefined &&
    (typeof value.description !== "string" || value.description.length > 160)
  )
    throw new Error("Palette descriptions must be text, up to 160 characters.");
  if (
    value.author !== undefined &&
    (typeof value.author !== "string" || value.author.length > 60)
  )
    throw new Error("Author name must be text, up to 60 characters.");
  if (
    value.version !== undefined &&
    (typeof value.version !== "string" || value.version.length > 32)
  )
    throw new Error("Version must be text, up to 32 characters.");

  const core = validateCoreColors(value, "Palette");
  const author = (value.author || "").trim();
  const version = (value.version || "").trim();
  /** @type {Record<string, any>} */
  const result = {
    name: value.name.trim(),
    description: (value.description || "").trim(),
    ...(author ? { author } : {}),
    ...(version ? { version } : {}),
    ...core,
  };

  const overrides = validateOverrides(value.overrides);
  if (overrides) {
    result.overrides = overrides;
  }

  if (value.radius !== undefined && value.radius !== "balanced") {
    if (!Object.hasOwn(RADIUS_PRESETS, value.radius)) {
      throw new Error("Unsupported corner roundness preset.");
    }
    result.radius = value.radius;
  }

  if (value.font !== undefined && value.font !== "system") {
    if (!Object.hasOwn(FONT_PRESETS, value.font)) {
      throw new Error("Unsupported font preset.");
    }
    result.font = value.font;
  }

  if (value.dualMode === true) {
    result.dualMode = true;
    const lightSource =
      value.light && typeof value.light === "object"
        ? value.light
        : generatePaletteFromAccent(core.accent, { mode: "light" });
    const lightCore = validateCoreColors(lightSource, "Light mode palette");
    const lightOverrides = validateOverrides(lightSource.overrides);
    result.light = {
      ...lightCore,
      ...(lightOverrides ? { overrides: lightOverrides } : {}),
    };
  }

  const customCss = validateCustomCss(value.customCss);
  if (customCss) {
    result.customCss = customCss;
  }

  return result;
}

export function exportPaletteJson(value) {
  return JSON.stringify(
    createJsonEnvelope(PALETTE_JSON_KIND, { palette: validatePalette(value) }),
    null,
    2,
  );
}

export function importPaletteJson(rawText) {
  const envelope = parseJsonEnvelope(rawText, PALETTE_JSON_KIND, {
    maxBytes: 80000,
  });
  return validatePalette(envelope.palette);
}

const RESERVED_THEME_NAMES = new Set([
  ...BUILT_IN_THEMES.map((name) => name.toLowerCase()),
  "con",
  "prn",
  "aux",
  "nul",
  ...Array.from({ length: 9 }, (_, i) => `com${i + 1}`),
  ...Array.from({ length: 9 }, (_, i) => `lpt${i + 1}`),
]);

export function paletteThemeName(name) {
  let slug = String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^[^a-z0-9]+/, "")
    .replace(/-+$/g, "")
    .slice(0, 64);
  if (!slug) slug = "bedrock-theme";
  if (RESERVED_THEME_NAMES.has(slug)) {
    slug = `${slug.slice(0, 57)}-custom`;
  }
  return slug;
}

export function duplicatePaletteName(name, existingNames = []) {
  const base = String(name || "Palette")
    .trim()
    .replace(/\s*\(Copy(?:\s+\d+)?\)$/i, "");
  const existing = new Set(existingNames.map((n) => String(n).toLowerCase()));
  const first = `${base} (Copy)`.slice(0, 60);
  if (!existing.has(first.toLowerCase())) return first;
  for (let i = 2; i < 100; i += 1) {
    const suffix = ` (Copy ${i})`;
    const candidate = `${base.slice(0, 60 - suffix.length)}${suffix}`;
    if (!existing.has(candidate.toLowerCase())) return candidate;
  }
  return `${base.slice(0, 52)} (${Date.now() % 10000})`;
}

const LEGACY_ALIASES = {
  "bg-color": "page",
  "text-color": "text",
  "text-color-secondary": "muted",
  "header-text-color": "text",
  "container-background-color": "surface",
  "server-card-background-color": "surface",
  "border-color": "border",
  "button-background-color": "surface-raised",
  "button-text-color": "text",
  "button-border-color": "border",
  "primary-color": "accent",
  "primary-button-background-color": "accent-strong",
  "primary-button-border-color": "accent-strong",
  "primary-button-text-color": "on-accent",
  "primary-button-hover-background-color": "accent-hover",
  "primary-button-hover-border-color": "accent-hover",
  "form-input-background-color": "input",
  "input-background-color": "input",
  "form-input-text-color": "text",
  "form-input-border-color": "border",
  "form-label-text-color": "text",
  "table-header-background-color": "surface-raised",
  "table-header-text-color": "muted",
  "monitor-output-background-color": "console",
  "monitor-output-text-color": "console-text",
};

function buildColorDeclarations(core, overrides = {}) {
  const { resolved, onAccent } = deriveTokens(core, overrides);
  const lines = [
    `  --bsm-accent: ${core.accent};`,
    `  --bsm-accent-strong: ${resolved.accentStrong};`,
    `  --bsm-accent-hover: ${resolved.accentHover};`,
    `  --bsm-accent-soft: ${resolved.accentSoft};`,
    `  --bsm-on-accent: ${onAccent};`,
    `  --bsm-focus: ${core.accent};`,
    `  --bsm-page: ${core.page};`,
    `  --bsm-surface: ${core.surface};`,
    `  --bsm-surface-raised: ${resolved.surfaceRaised};`,
    `  --bsm-input: ${resolved.input};`,
    `  --bsm-text: ${core.text};`,
    `  --bsm-muted: ${core.muted};`,
    `  --bsm-border: ${resolved.border};`,
    `  --bsm-success: ${resolved.success};`,
    `  --bsm-warning: ${resolved.warning};`,
    `  --bsm-danger: ${resolved.danger};`,
    `  --bsm-danger-solid: ${resolved.dangerSolid};`,
    `  --bsm-info: ${resolved.info};`,
    `  --bsm-console: ${resolved.console};`,
    `  --bsm-console-text: ${resolved.consoleText};`,
    `  --bsm-chart-1: ${resolved.chart1};`,
    `  --bsm-chart-2: ${resolved.chart2};`,
    `  --bsm-chart-3: ${resolved.chart3};`,
    `  --sidebar-bg-custom: ${resolved.sidebarBg};`,
  ];

  for (const [alias, token] of Object.entries(LEGACY_ALIASES)) {
    lines.push(`  --${alias}: var(--bsm-${token});`);
  }

  return lines.join("\n");
}

function buildStyleDeclarations(palette) {
  const lines = [];
  const radiusPreset = palette.radius && RADIUS_PRESETS[palette.radius];
  if (radiusPreset && palette.radius !== "balanced") {
    lines.push(`  --bsm-radius-sm: ${radiusPreset.tokens.sm};`);
    lines.push(`  --bsm-radius-md: ${radiusPreset.tokens.md};`);
    lines.push(`  --bsm-radius-lg: ${radiusPreset.tokens.lg};`);
    lines.push(`  --bsm-radius-xl: ${radiusPreset.tokens.xl};`);
  }
  const fontPreset = palette.font && FONT_PRESETS[palette.font];
  if (fontPreset && palette.font !== "system") {
    lines.push(`  --bsm-font: ${fontPreset.value};`);
  }
  return lines.join("\n");
}

function sanitizeCommentValue(text) {
  return String(text || "")
    .replace(/\*\//g, "* /")
    .replace(/[\r\n]+/g, " ")
    .trim();
}

function buildMetadataHeader(palette) {
  const rows = [` * Theme: ${sanitizeCommentValue(palette.name)}`];
  if (palette.description) {
    rows.push(` * Description: ${sanitizeCommentValue(palette.description)}`);
  }
  if (palette.author) {
    rows.push(` * Author: ${sanitizeCommentValue(palette.author)}`);
  }
  if (palette.version) {
    rows.push(` * Version: ${sanitizeCommentValue(palette.version)}`);
  }
  return `/*\n${rows.join("\n")}\n */\n`;
}

/**
 * @param {any} value
 * @param {{ themeName?: string, includeHeader?: boolean }} [options]
 */
export function paletteCss(value, options = {}) {
  const { themeName, includeHeader } = options;
  const p = validatePalette(value);
  const themeAttr = themeName
    ? `[data-theme="${paletteThemeName(themeName)}"]`
    : "[data-theme]";
  const header =
    includeHeader === true || (includeHeader !== false && Boolean(themeName))
      ? buildMetadataHeader(p)
      : "";
  const styleDecl = buildStyleDeclarations(p);

  const scopedCustom = p.customCss
    ? `\n/* Custom CSS effects */\n${scopeCustomCss(p.customCss, themeAttr)}\n`
    : "";

  if (p.dualMode && p.light) {
    const darkSelector = `:root${themeAttr}[data-mode="dark"][data-density]`;
    const lightSelector = `:root${themeAttr}[data-mode="light"][data-density]`;
    const darkBody = buildColorDeclarations(p, p.overrides);
    const lightBody = buildColorDeclarations(p.light, p.light.overrides);
    const sharedBlock = styleDecl
      ? `:root${themeAttr}[data-mode][data-density] {\n${styleDecl}\n}\n`
      : "";
    return `${header}${sharedBlock}${darkSelector} {\n${darkBody}\n}\n${lightSelector} {\n${lightBody}\n}\n${scopedCustom}`;
  }

  const selector = `:root${themeAttr}[data-mode][data-density]`;
  const colorDecl = buildColorDeclarations(p, p.overrides);
  const extra = styleDecl ? `\n${styleDecl}` : "";
  return `${header}${selector} {\n${colorDecl}${extra}\n}\n${scopedCustom}`;
}
