import { parse, generate } from "css-tree";
import {
  DEFAULT_LIGHT_PALETTE,
  DEFAULT_PALETTE,
  validateCustomCss,
  validatePalette,
} from "./palettes.js";
import {
  FONT_PRESETS,
  OVERRIDE_TOKEN_META,
  RADIUS_PRESETS,
  deriveTokens,
  hslToHex,
  normalizeHex,
  rgbToHex,
} from "./themeColors.js";

const CORE_TOKEN_MAP = {
  accent: ["--bsm-accent", "--primary-color"],
  page: ["--bsm-page", "--bg-color"],
  surface: [
    "--bsm-surface",
    "--container-background-color",
    "--server-card-background-color",
  ],
  text: ["--bsm-text", "--text-color", "--header-text-color"],
  muted: ["--bsm-muted", "--text-color-secondary"],
};

const OVERRIDE_ALIASES = {
  surfaceRaised: [
    "--bsm-surface-raised",
    "--button-background-color",
    "--table-header-background-color",
  ],
  input: [
    "--bsm-input",
    "--form-input-background-color",
    "--input-background-color",
  ],
  border: ["--bsm-border", "--border-color", "--form-input-border-color"],
  accentStrong: ["--bsm-accent-strong", "--primary-button-background-color"],
  accentHover: [
    "--bsm-accent-hover",
    "--primary-button-hover-background-color",
  ],
  accentSoft: ["--bsm-accent-soft"],
  sidebarBg: ["--sidebar-bg-custom"],
  success: ["--bsm-success", "--success-color"],
  warning: ["--bsm-warning", "--warning-color"],
  danger: ["--bsm-danger", "--validation-error-text-color"],
  dangerSolid: ["--bsm-danger-solid", "--danger-button-background-color"],
  info: ["--bsm-info"],
  console: ["--bsm-console", "--monitor-output-background-color"],
  consoleText: ["--bsm-console-text", "--monitor-output-text-color"],
  chart1: ["--bsm-chart-1"],
  chart2: ["--bsm-chart-2"],
  chart3: ["--bsm-chart-3"],
};

function resolveVariables(
  value,
  tokens,
  seen = new Set(),
  budget = { steps: 0 },
) {
  if (seen.size > 20 || value.length > 4096 || ++budget.steps > 100)
    return null;
  const start = value.indexOf("var(");
  if (start < 0) return value;
  let depth = 1;
  let end = start + 4;
  for (; end < value.length && depth; end += 1) {
    if (value[end] === "(") depth += 1;
    else if (value[end] === ")") depth -= 1;
  }
  if (depth) return null;
  const args = value.slice(start + 4, end - 1);
  const comma = args.indexOf(",");
  const name = (comma < 0 ? args : args.slice(0, comma)).trim();
  if (seen.has(name)) return null;
  const replacement =
    tokens.get(name) ?? (comma < 0 ? null : args.slice(comma + 1).trim());
  if (replacement == null) return null;
  const resolved = resolveVariables(
    replacement,
    tokens,
    new Set([...seen, name]),
    budget,
  );
  if (resolved == null) return null;
  const combined = value.slice(0, start) + resolved + value.slice(end);
  if (combined.length > 4096) return null;
  return resolveVariables(combined, tokens, seen, budget);
}

const NAMED_COLORS = {
  black: "#000000",
  white: "#ffffff",
  red: "#ff0000",
  green: "#008000",
  blue: "#0000ff",
  yellow: "#ffff00",
  cyan: "#00ffff",
  magenta: "#ff00ff",
  gray: "#808080",
  grey: "#808080",
  silver: "#c0c0c0",
  orange: "#ffa500",
  purple: "#800080",
  pink: "#ffc0cb",
};

function parseColorToHex(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const directHex = normalizeHex(trimmed);
  if (directHex) return directHex;

  const named = NAMED_COLORS[trimmed.toLowerCase()];
  if (named) return named;

  // Match rgb(r, g, b) or rgb(r g b)
  const rgbMatch = trimmed.match(
    /^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})(?:\s*[,/]\s*[\d.%]+)?\s*\)$/i,
  );
  if (rgbMatch) {
    return rgbToHex({
      r: Number(rgbMatch[1]),
      g: Number(rgbMatch[2]),
      b: Number(rgbMatch[3]),
    });
  }

  // Match hsl(h, s%, l%) or hsl(h s% l%)
  const hslMatch = trimmed.match(
    /^hsla?\(\s*(-?[\d.]+)(?:deg)?\s*[,\s]\s*([\d.]+)%\s*[,\s]\s*([\d.]+)%(?:\s*[,/]\s*[\d.%]+)?\s*\)$/i,
  );
  if (hslMatch) {
    const h = ((Number(hslMatch[1]) % 360) + 360) % 360;
    const s = Math.max(0, Math.min(100, Number(hslMatch[2]))) / 100;
    const l = Math.max(0, Math.min(100, Number(hslMatch[3]))) / 100;
    return hslToHex({ h, s, l });
  }

  return null;
}

function extractColorFromTokens(tokens, names) {
  for (const name of names) {
    const raw = tokens.get(name);
    if (!raw) continue;
    const resolved = resolveVariables(raw, tokens);
    if (!resolved) continue;
    const hex = parseColorToHex(resolved);
    if (hex) return hex;
  }
  return null;
}

function extractModePalette(tokens, fallbackCore) {
  const core = {};
  let foundCoreCount = 0;
  for (const [field, names] of Object.entries(CORE_TOKEN_MAP)) {
    const hex = extractColorFromTokens(tokens, names);
    if (hex) {
      core[field] = hex;
      foundCoreCount += 1;
    } else {
      core[field] = fallbackCore[field];
    }
  }

  const { derived } = deriveTokens(/** @type {any} */ (core), {});
  const overrides = {};
  for (const [key, names] of Object.entries(OVERRIDE_ALIASES)) {
    const hex = extractColorFromTokens(tokens, names);
    if (hex && hex !== derived[key]) {
      overrides[key] = hex;
    }
  }

  return {
    core,
    overrides: Object.keys(overrides).length > 0 ? overrides : undefined,
    foundCoreCount,
  };
}

function detectRadiusPreset(tokens) {
  const md = tokens.get("--bsm-radius-md");
  if (!md) return "balanced";
  const px = parseFloat(md);
  if (!Number.isFinite(px)) return "balanced";
  let bestKey = "balanced";
  let bestDiff = Infinity;
  for (const [key, preset] of Object.entries(RADIUS_PRESETS)) {
    const diff = Math.abs(parseFloat(preset.tokens.md) - px);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestKey = key;
    }
  }
  return bestKey;
}

function detectFontPreset(tokens) {
  const font = (tokens.get("--bsm-font") || "").toLowerCase();
  if (!font) return "system";
  if (
    font.includes("monospace") ||
    font.includes("consolas") ||
    font.includes("menlo")
  ) {
    return "mono";
  }
  if (
    font.includes("avenir") ||
    font.includes("century gothic") ||
    font.includes("trebuchet")
  ) {
    return "geometric";
  }
  if (
    font.includes("candara") ||
    font.includes("optima") ||
    font.includes("dejavu")
  ) {
    return "humanist";
  }
  for (const [key, preset] of Object.entries(FONT_PRESETS)) {
    if (preset.value.toLowerCase() === font) return key;
  }
  return "system";
}

function classifySelector(selectorText, mediaMode) {
  const trimmed = selectorText.trim();
  const isRootOrBody =
    /(?:^|\s)(?::root|html|body)(?=[\s[.:#]|$)/i.test(trimmed) ||
    trimmed.startsWith("[data-theme") ||
    trimmed.startsWith("[data-mode");
  if (!isRootOrBody) {
    return { kind: "non-root", mode: null };
  }
  const hasDarkAttr = /\[data-mode\s*=\s*["']?dark["']?\]/i.test(trimmed);
  const hasLightAttr = /\[data-mode\s*=\s*["']?light["']?\]/i.test(trimmed);
  if (hasDarkAttr && !hasLightAttr) return { kind: "root", mode: "dark" };
  if (hasLightAttr && !hasDarkAttr) return { kind: "root", mode: "light" };
  if (mediaMode === "dark" || mediaMode === "light") {
    return { kind: "root", mode: mediaMode };
  }
  return { kind: "root", mode: "shared" };
}

function parseMetadataComments(cssText) {
  const headerMatch = cssText.match(/^\s*\/\*([\s\S]*?)\*\//);
  if (!headerMatch) return {};
  const block = headerMatch[1];
  const extract = (label) => {
    const match = block.match(
      new RegExp(`^[ \\t*]*${label}:[ \\t]*(.+?)[ \\t]*$`, "im"),
    );
    return match ? match[1].trim() : "";
  };
  return {
    theme: extract("Theme"),
    description: extract("Description"),
    author: extract("Author"),
    version: extract("Version"),
  };
}

/**
 * Safely parse a BSM CSS theme file into a Theme Studio palette object without executing CSS.
 * Returns { palette, warnings }.
 */
export function importThemeCss(cssText, { name = "Imported theme" } = {}) {
  if (typeof cssText !== "string" || !cssText.trim()) {
    throw new Error("Paste or choose a non-empty CSS theme file.");
  }
  if (cssText.length > 512 * 1024) {
    throw new Error("CSS theme file exceeds the 512 KB size limit.");
  }

  const meta = parseMetadataComments(cssText);

  let ast;
  try {
    ast = parse(cssText, { parseCustomProperty: false });
  } catch {
    throw new Error(
      "Could not parse CSS syntax. Check for unclosed braces or invalid rules.",
    );
  }

  const sharedTokens = new Map();
  const darkTokens = new Map();
  const lightTokens = new Map();
  const extraCssBlocks = [];
  let nonTokenRules = 0;
  let customAtRules = 0;

  const normalizeThemeAttr = (cssBlock) =>
    cssBlock.replace(
      /:root\[data-theme(?:=(?:"[^"]*"|'[^']*'|[^\]]+))?\]/g,
      ":root[data-theme]",
    );

  const visit = (nodes, mediaMode = null) => {
    nodes.forEach((node) => {
      if (node.type === "Atrule") {
        if (node.name === "media" && node.block) {
          const prelude = node.prelude ? generate(node.prelude) : "";
          const darkMatch = /\(prefers-color-scheme:\s*dark\)/i.test(prelude);
          const lightMatch = /\(prefers-color-scheme:\s*light\)/i.test(prelude);
          if (!darkMatch && !lightMatch) {
            customAtRules += 1;
            extraCssBlocks.push(normalizeThemeAttr(generate(node)));
            return;
          }
          const nextMode =
            darkMatch && !lightMatch
              ? "dark"
              : lightMatch && !darkMatch
                ? "light"
                : mediaMode;
          visit(node.block.children, nextMode);
        } else if (node.name === "layer" && node.block) {
          visit(node.block.children, mediaMode);
        } else if (node.name === "keyframes") {
          customAtRules += 1;
          extraCssBlocks.push(generate(node));
        } else {
          customAtRules += 1;
        }
        return;
      }

      if (node.type !== "Rule" || node.prelude?.type !== "SelectorList") return;

      let ruleHasCustomProps = false;
      let ruleHasNonCustomProps = false;
      const decls = [];
      node.block?.children.forEach((decl) => {
        if (decl.type !== "Declaration") return;
        if (decl.property.startsWith("--")) {
          ruleHasCustomProps = true;
          decls.push([decl.property, generate(decl.value).trim()]);
        } else {
          ruleHasNonCustomProps = true;
        }
      });

      if (ruleHasNonCustomProps) {
        nonTokenRules += 1;
      }

      let hasNonRootSelector = false;
      node.prelude.children.forEach((sel) => {
        const text = generate(sel);
        const info = classifySelector(text, mediaMode);
        if (info.kind !== "root") {
          hasNonRootSelector = true;
          if (ruleHasCustomProps || ruleHasNonCustomProps) nonTokenRules += 1;
          return;
        }
        const target =
          info.mode === "dark"
            ? darkTokens
            : info.mode === "light"
              ? lightTokens
              : sharedTokens;
        for (const [prop, val] of decls) {
          target.set(prop, val);
        }
      });

      if (hasNonRootSelector || ruleHasNonCustomProps) {
        extraCssBlocks.push(normalizeThemeAttr(generate(node)));
      }
    });
  };

  visit(ast.children);

  const mergedDark = new Map([...sharedTokens, ...darkTokens]);
  const mergedLight = new Map([...sharedTokens, ...lightTokens]);
  const hasExplicitDark = darkTokens.size > 0;
  const hasExplicitLight = lightTokens.size > 0;

  if (
    sharedTokens.size === 0 &&
    darkTokens.size === 0 &&
    lightTokens.size === 0
  ) {
    throw new Error(
      "No BSM theme CSS variables (such as --bsm-accent or --bsm-page) were found in this stylesheet.",
    );
  }

  const darkResult = extractModePalette(mergedDark, DEFAULT_PALETTE);
  const lightResult = extractModePalette(mergedLight, DEFAULT_LIGHT_PALETTE);

  const isDualMode = hasExplicitDark && hasExplicitLight;
  const primaryResult =
    !hasExplicitDark && hasExplicitLight ? lightResult : darkResult;

  if (
    primaryResult.foundCoreCount === 0 &&
    (!isDualMode || lightResult.foundCoreCount === 0)
  ) {
    throw new Error(
      "Could not resolve any hex/RGB colors for BSM theme tokens in this stylesheet.",
    );
  }

  const radius = detectRadiusPreset(mergedDark);
  const font = detectFontPreset(mergedDark);

  const cleanName =
    (
      meta.theme ||
      String(name || "Imported theme")
        .replace(/\.css$/i, "")
        .replace(/[_-]+/g, " ")
    )
      .trim()
      .slice(0, 60) || "Imported theme";

  let preservedCustomCss;
  const warnings = [];
  if (extraCssBlocks.length > 0) {
    const combined = extraCssBlocks.join("\n\n");
    try {
      preservedCustomCss = validateCustomCss(combined);
    } catch (e) {
      warnings.push(
        `Some custom CSS rules could not be preserved (${e.message}).`,
      );
    }
  }

  const candidate = {
    name: cleanName,
    description: (meta.description || "").slice(0, 160),
    ...(meta.author ? { author: meta.author.slice(0, 60) } : {}),
    ...(meta.version ? { version: meta.version.slice(0, 32) } : {}),
    ...primaryResult.core,
    ...(primaryResult.overrides ? { overrides: primaryResult.overrides } : {}),
    ...(radius !== "balanced" ? { radius } : {}),
    ...(font !== "system" ? { font } : {}),
    ...(preservedCustomCss ? { customCss: preservedCustomCss } : {}),
    ...(isDualMode
      ? {
          dualMode: true,
          light: {
            ...lightResult.core,
            ...(lightResult.overrides
              ? { overrides: lightResult.overrides }
              : {}),
          },
        }
      : {}),
  };

  const palette = validatePalette(candidate);
  if (preservedCustomCss) {
    warnings.push(
      "Preserved custom CSS rules and animations in the Advanced CSS tab.",
    );
  } else if (nonTokenRules > 0 || customAtRules > 0) {
    warnings.push(
      "This stylesheet contains custom CSS rules or at-rules outside BSM color tokens. Editing and re-exporting from Theme Studio will only preserve token values.",
    );
  }

  // Check if any known override token used an unsupported color expression (e.g. color-mix or gradient)
  const knownVars = new Set([
    ...Object.values(CORE_TOKEN_MAP).flat(),
    ...Object.values(OVERRIDE_TOKEN_META).map((m) => m.cssVar),
  ]);
  let complexTokenCount = 0;
  for (const [prop, val] of mergedDark.entries()) {
    if (knownVars.has(prop) && /(?:gradient|color-mix)\(/i.test(val)) {
      complexTokenCount += 1;
    }
  }
  if (complexTokenCount > 0) {
    warnings.push(
      `Skipped ${complexTokenCount} CSS expression token(s) (such as color-mix or gradients) and fell back to derived values.`,
    );
  }

  return { palette, warnings };
}
