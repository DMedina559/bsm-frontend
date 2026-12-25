import { createJsonEnvelope, parseJsonEnvelope } from "./jsonEnvelope";
import { BUILT_IN_THEMES } from "./theme";

export const PALETTE_JSON_KIND = "theme-palette";

export const PALETTE_FIELDS = {
  accent: "Accent",
  page: "Page background",
  surface: "Panel background",
  text: "Text",
  muted: "Secondary text",
};
export const DEFAULT_PALETTE = {
  name: "My palette",
  description: "",
  accent: "#159568",
  page: "#101a16",
  surface: "#192820",
  text: "#eaf5ee",
  muted: "#a7bdae",
};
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
  const result = {
    name: value.name.trim(),
    description: (value.description || "").trim(),
  };
  for (const key of Object.keys(PALETTE_FIELDS)) {
    if (!/^#[0-9a-f]{6}$/i.test(value[key]))
      throw new Error("Palette colors must be six-digit hex colors.");
    result[key] = value[key];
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
    maxBytes: 20000,
  });
  return validatePalette(envelope.palette);
}
function luminance(hex) {
  const c = hex
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a, b) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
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

export function paletteCss(value, { themeName } = {}) {
  const p = validatePalette(value);
  const onAccent =
    contrast(p.accent, "#ffffff") >= contrast(p.accent, "#000000")
      ? "#ffffff"
      : "#000000";
  const aliases = {
    "bg-color": "page",
    "text-color": "text",
    "text-color-secondary": "muted",
    "header-text-color": "text",
    "container-background-color": "surface",
    "sidebar-bg-custom": "surface",
    "server-card-background-color": "surface",
    "border-color": "border",
    "button-background-color": "surface-raised",
    "button-text-color": "text",
    "button-border-color": "border",
    "primary-color": "accent",
    "primary-button-background-color": "accent-strong",
    "primary-button-border-color": "accent-strong",
    "primary-button-text-color": "on-accent",
    "form-input-background-color": "input",
    "form-input-text-color": "text",
    "form-input-border-color": "border",
    "form-label-text-color": "text",
    "table-header-background-color": "surface-raised",
    "table-header-text-color": "muted",
  };
  const compatibility = Object.entries(aliases)
    .map(([key, value]) => `  --${key}: var(--bsm-${value});`)
    .join("\n");
  const selector = themeName
    ? `:root[data-theme="${paletteThemeName(themeName)}"][data-mode][data-density]`
    : ":root[data-theme][data-mode][data-density]";
  return `${selector} {\n  --bsm-accent: ${p.accent};\n  --bsm-accent-strong: ${p.accent};\n  --bsm-accent-hover: ${p.accent};\n  --bsm-on-accent: ${onAccent};\n  --bsm-focus: ${p.accent};\n  --bsm-page: ${p.page};\n  --bsm-surface: ${p.surface};\n  --bsm-surface-raised: ${p.surface};\n  --bsm-input: ${p.surface};\n  --bsm-text: ${p.text};\n  --bsm-muted: ${p.muted};\n  --bsm-border: color-mix(in srgb, ${p.muted} 35%, ${p.surface});\n${compatibility}\n}\n`;
}
