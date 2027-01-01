export const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
export const SHORT_HEX_RE = /^#[0-9a-f]{3}$/i;

export const RADIUS_PRESETS = {
  sharp: {
    label: "Sharp",
    description: "Crisp edges with minimal rounding",
    tokens: {
      sm: "2px",
      md: "4px",
      lg: "6px",
      xl: "8px",
    },
  },
  balanced: {
    label: "Balanced",
    description: "Default BSM corner roundness",
    tokens: {
      sm: "6px",
      md: "10px",
      lg: "16px",
      xl: "20px",
    },
  },
  rounded: {
    label: "Rounded",
    description: "Softer cards and controls",
    tokens: {
      sm: "10px",
      md: "14px",
      lg: "20px",
      xl: "26px",
    },
  },
  pill: {
    label: "Pill",
    description: "Generous rounded panels and buttons",
    tokens: {
      sm: "14px",
      md: "18px",
      lg: "24px",
      xl: "30px",
    },
  },
};

export const FONT_PRESETS = {
  system: {
    label: "System Sans",
    description: "Default BSM UI font stack",
    value:
      'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  geometric: {
    label: "Geometric",
    description: "Clean modern geometric sans-serif",
    value:
      '"Avenir Next", Avenir, "Century Gothic", "Trebuchet MS", ui-sans-serif, system-ui, sans-serif',
  },
  humanist: {
    label: "Humanist",
    description: "Warm, highly legible humanist sans",
    value:
      '"Segoe UI", Candara, "Bitstream Vera Sans", "DejaVu Sans", Optima, ui-sans-serif, sans-serif',
  },
  mono: {
    label: "Monospace",
    description: "Technical terminal-inspired UI font",
    value:
      'ui-monospace, "SFMono-Regular", Menlo, Monaco, Consolas, "Liberation Mono", monospace',
  },
};

export const OVERRIDE_TOKEN_META = {
  surfaceRaised: {
    label: "Raised surface",
    cssVar: "--bsm-surface-raised",
    section: "surfaces",
    description: "Buttons, table headers, and elevated cards",
  },
  input: {
    label: "Input background",
    cssVar: "--bsm-input",
    section: "surfaces",
    description: "Text fields, selects, and textareas",
  },
  border: {
    label: "Border",
    cssVar: "--bsm-border",
    section: "surfaces",
    description: "Card outlines, dividers, and input borders",
  },
  accentStrong: {
    label: "Accent strong",
    cssVar: "--bsm-accent-strong",
    section: "surfaces",
    description: "Primary button fill and active toggles",
  },
  accentHover: {
    label: "Accent hover",
    cssVar: "--bsm-accent-hover",
    section: "surfaces",
    description: "Primary button hover fill",
  },
  accentSoft: {
    label: "Accent soft",
    cssVar: "--bsm-accent-soft",
    section: "surfaces",
    description: "Subtle hover and selected-row tint",
  },
  sidebarBg: {
    label: "Sidebar background",
    cssVar: "--sidebar-bg-custom",
    section: "surfaces",
    description: "Navigation sidebar surface color",
  },
  success: {
    label: "Success",
    cssVar: "--bsm-success",
    section: "status",
    description: "Running servers and positive indicators",
  },
  warning: {
    label: "Warning",
    cssVar: "--bsm-warning",
    section: "status",
    description: "Warnings, cautions, and splash text",
  },
  danger: {
    label: "Danger",
    cssVar: "--bsm-danger",
    section: "status",
    description: "Error messages and validation alerts",
  },
  dangerSolid: {
    label: "Danger button",
    cssVar: "--bsm-danger-solid",
    section: "status",
    description: "Destructive action button fill",
  },
  info: {
    label: "Info",
    cssVar: "--bsm-info",
    section: "status",
    description: "Informational badges and notices",
  },
  console: {
    label: "Console background",
    cssVar: "--bsm-console",
    section: "console",
    description: "Live server monitor terminal background",
  },
  consoleText: {
    label: "Console text",
    cssVar: "--bsm-console-text",
    section: "console",
    description: "Live server monitor output text",
  },
  chart1: {
    label: "Chart series 1",
    cssVar: "--bsm-chart-1",
    section: "console",
    description: "Primary telemetry chart series",
  },
  chart2: {
    label: "Chart series 2",
    cssVar: "--bsm-chart-2",
    section: "console",
    description: "Secondary telemetry chart series",
  },
  chart3: {
    label: "Chart series 3",
    cssVar: "--bsm-chart-3",
    section: "console",
    description: "Tertiary telemetry chart series",
  },
};

export const OVERRIDE_KEYS = Object.keys(OVERRIDE_TOKEN_META);

export function normalizeHex(input) {
  if (typeof input !== "string") return null;
  let trimmed = input.trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith("#")) trimmed = `#${trimmed}`;
  if (HEX_COLOR_RE.test(trimmed)) return trimmed.toLowerCase();
  if (SHORT_HEX_RE.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

export function hexToRgb(hex) {
  const normalized = normalizeHex(hex);
  if (!normalized) return { r: 0, g: 0, b: 0 };
  const n = parseInt(normalized.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex({ r, g, b }) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
  );
}

export function rgbToHsl({ r, g, b }) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case rn:
        h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
        break;
      case gn:
        h = ((bn - rn) / d + 2) * 60;
        break;
      default:
        h = ((rn - gn) / d + 4) * 60;
        break;
    }
  }
  return { h, s: s * 100, l: l * 100 };
}

export function hslToRgb({ h, s, l }) {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let r;
  let g;
  let b;
  if (hn < 60) [r, g, b] = [c, x, 0];
  else if (hn < 120) [r, g, b] = [x, c, 0];
  else if (hn < 180) [r, g, b] = [0, c, x];
  else if (hn < 240) [r, g, b] = [0, x, c];
  else if (hn < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

export function hexToHsl(hex) {
  return rgbToHsl(hexToRgb(hex));
}

export function hslToHex(hsl) {
  return rgbToHex(hslToRgb(hsl));
}

export function mixHex(hexA, hexB, weightA = 0.5) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightA));
  return rgbToHex({
    r: a.r * w + b.r * (1 - w),
    g: a.g * w + b.g * (1 - w),
    b: a.b * w + b.b * (1 - w),
  });
}

export function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const c = [r, g, b]
    .map((v) => v / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

export function contrast(a, b) {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function isDarkHex(hex) {
  return luminance(hex) < 0.179;
}

export function contrastRating(ratio) {
  if (ratio >= 7) return "AAA";
  if (ratio >= 4.5) return "AA";
  return "Fail";
}

export function pickOnColor(bgHex) {
  return contrast(bgHex, "#ffffff") >= contrast(bgHex, "#000000")
    ? "#ffffff"
    : "#000000";
}

function adjustLightness(hex, deltaL) {
  const hsl = hexToHsl(hex);
  return hslToHex({
    h: hsl.h,
    s: hsl.s,
    l: Math.max(0, Math.min(100, hsl.l + deltaL)),
  });
}

/**
 * Compute smart derived tokens from the 5 core palette colors, then merge optional overrides.
 * Returns { derived, resolved, onAccent, dark }.
 */
export function deriveTokens(core, overrides = {}) {
  const dark = isDarkHex(core.surface || core.page);
  const accentHsl = hexToHsl(core.accent);

  const surfaceRaised = dark
    ? mixHex("#ffffff", core.surface, 0.08)
    : mixHex("#000000", core.surface, 0.05);

  const input = dark
    ? mixHex(core.page, core.surface, 0.65)
    : mixHex("#ffffff", core.page, 0.55);

  const border = mixHex(core.muted, core.surface, dark ? 0.34 : 0.38);

  // Derive a button-ready accentStrong that preserves the user's accent hue
  // while ensuring comfortable contrast with white or black text.
  let accentStrong = core.accent;
  const bestRawContrast = Math.max(
    contrast(core.accent, "#ffffff"),
    contrast(core.accent, "#000000"),
  );
  if (bestRawContrast < 4.5) {
    accentStrong = hslToHex({
      h: accentHsl.h,
      s: Math.min(92, accentHsl.s),
      l: dark ? 34 : 32,
    });
  }

  const accentHover = adjustLightness(accentStrong, dark ? -6 : -7);
  const accentSoft = mixHex(core.accent, core.surface, dark ? 0.14 : 0.12);
  const sidebarBg = dark ? mixHex(core.page, core.surface, 0.45) : core.surface;

  const derived = {
    surfaceRaised,
    input,
    border,
    accentStrong,
    accentHover,
    accentSoft,
    sidebarBg,
    success: dark ? "#5de4a4" : "#08764e",
    warning: dark ? "#efcb72" : "#835907",
    danger: dark ? "#ff9a9f" : "#ad1733",
    dangerSolid: "#b62239",
    info: dark ? "#91c3ff" : "#2259a3",
    console: dark ? mixHex("#000000", core.page, 0.42) : "#111b17",
    consoleText: dark ? mixHex(core.accent, "#d9ffe9", 0.45) : "#83e6b5",
    chart1: dark ? "#a6a2f3" : "#615cbd",
    chart2: dark ? "#50c99e" : "#087d57",
    chart3: dark ? "#e69e62" : "#a35512",
  };

  const resolved = { ...derived };
  if (overrides && typeof overrides === "object") {
    for (const key of OVERRIDE_KEYS) {
      const normalized = normalizeHex(overrides[key]);
      if (normalized) {
        resolved[key] = normalized;
      }
    }
  }

  const onAccent = pickOnColor(resolved.accentStrong);

  return { derived, resolved, onAccent, dark };
}

/**
 * Evaluate WCAG contrast across the 5 primary UI color pairs.
 */
export function checkPaletteContrast(core, overrides = {}) {
  const { resolved, onAccent } = deriveTokens(core, overrides);
  const pairs = [
    {
      id: "textOnSurface",
      label: "Text on panel",
      fg: core.text,
      bg: core.surface,
      fgField: "text",
      isOverride: false,
    },
    {
      id: "textOnPage",
      label: "Text on page",
      fg: core.text,
      bg: core.page,
      fgField: "text",
      isOverride: false,
    },
    {
      id: "mutedOnSurface",
      label: "Secondary on panel",
      fg: core.muted,
      bg: core.surface,
      fgField: "muted",
      isOverride: false,
    },
    {
      id: "mutedOnPage",
      label: "Secondary on page",
      fg: core.muted,
      bg: core.page,
      fgField: "muted",
      isOverride: false,
    },
    {
      id: "onAccent",
      label: "Button text on accent",
      fg: onAccent,
      bg: resolved.accentStrong,
      fgField: "accentStrong",
      isOverride: true,
    },
  ];

  return pairs.map((pair) => {
    const ratio = contrast(pair.fg, pair.bg);
    const rating = contrastRating(ratio);
    return {
      ...pair,
      ratio,
      rating,
      passes: ratio >= 4.5,
    };
  });
}

/**
 * Find the closest lightness to `fgHex` (keeping hue & saturation) that hits `minRatio`
 * against every background in `backgrounds`.
 */
function nudgeForegroundForContrast(fgHex, backgrounds, minRatio = 4.6) {
  const hsl = hexToHsl(fgHex);
  const passesAll = (candidate) =>
    backgrounds.every((bg) => contrast(candidate, bg) >= minRatio);

  if (passesAll(fgHex)) return fgHex;

  // Try both lighter and darker directions and pick the valid color closest to original lightness.
  const searchDirection = (targetL) => {
    const endCandidate = hslToHex({ h: hsl.h, s: hsl.s, l: targetL });
    if (!passesAll(endCandidate)) return null;
    let lo = 0;
    let hi = 1;
    let best = endCandidate;
    for (let i = 0; i < 16; i += 1) {
      const mid = (lo + hi) / 2;
      const l = hsl.l + (targetL - hsl.l) * mid;
      const candidate = hslToHex({ h: hsl.h, s: hsl.s, l });
      if (passesAll(candidate)) {
        best = candidate;
        hi = mid;
      } else {
        lo = mid;
      }
    }
    return { hex: best, dist: Math.abs(hexToHsl(best).l - hsl.l) };
  };

  const lighter = searchDirection(98);
  const darker = searchDirection(4);

  if (lighter && darker) {
    return lighter.dist <= darker.dist ? lighter.hex : darker.hex;
  }
  if (lighter) return lighter.hex;
  if (darker) return darker.hex;

  // Fallback to pure white or pure black (whichever has highest minimum contrast).
  const whiteMin = Math.min(
    ...backgrounds.map((bg) => contrast("#ffffff", bg)),
  );
  const blackMin = Math.min(
    ...backgrounds.map((bg) => contrast("#000000", bg)),
  );
  return whiteMin >= blackMin ? "#ffffff" : "#000000";
}

function nudgeAccentStrongForContrast(accentHex, minRatio = 4.6) {
  const hsl = hexToHsl(accentHex);
  const passes = (candidate) =>
    Math.max(contrast(candidate, "#ffffff"), contrast(candidate, "#000000")) >=
    minRatio;
  if (passes(accentHex)) return accentHex;

  // Darken toward deep button fill (for white text) or lighten (for black text), choosing closest.
  const tryRange = (targetL) => {
    const end = hslToHex({ h: hsl.h, s: hsl.s, l: targetL });
    if (!passes(end)) return null;
    let lo = 0;
    let hi = 1;
    let best = end;
    for (let i = 0; i < 16; i += 1) {
      const mid = (lo + hi) / 2;
      const l = hsl.l + (targetL - hsl.l) * mid;
      const candidate = hslToHex({ h: hsl.h, s: hsl.s, l });
      if (passes(candidate)) {
        best = candidate;
        hi = mid;
      } else {
        lo = mid;
      }
    }
    return { hex: best, dist: Math.abs(hexToHsl(best).l - hsl.l) };
  };

  const darker = tryRange(15);
  const lighter = tryRange(82);
  if (darker && lighter) {
    return darker.dist <= lighter.dist ? darker.hex : lighter.hex;
  }
  return (darker || lighter)?.hex || "#087b57";
}

/**
 * Auto-fix a single failing contrast pair, returning updated { core, overrides }.
 */
export function autoFixContrastPair(pairId, core, overrides = {}) {
  const nextCore = { ...core };
  /** @type {Record<string, string>} */
  const nextOverrides = { ...(overrides || {}) };
  const { resolved } = deriveTokens(nextCore, nextOverrides);

  if (pairId === "textOnSurface" || pairId === "textOnPage") {
    nextCore.text = nudgeForegroundForContrast(
      nextCore.text,
      [nextCore.surface, nextCore.page],
      4.6,
    );
  } else if (pairId === "mutedOnSurface" || pairId === "mutedOnPage") {
    nextCore.muted = nudgeForegroundForContrast(
      nextCore.muted,
      [nextCore.surface, nextCore.page],
      4.6,
    );
  } else if (pairId === "onAccent") {
    nextOverrides.accentStrong = nudgeAccentStrongForContrast(
      resolved.accentStrong,
      4.6,
    );
  }

  return { core: nextCore, overrides: nextOverrides };
}

/**
 * Auto-fix all failing contrast pairs at once.
 */
export function autoFixAllContrast(core, overrides = {}) {
  let state = { core: { ...core }, overrides: { ...(overrides || {}) } };
  const checks = checkPaletteContrast(state.core, state.overrides);
  for (const check of checks) {
    if (!check.passes) {
      state = autoFixContrastPair(check.id, state.core, state.overrides);
    }
  }
  return state;
}

/**
 * Generate a cohesive, WCAG AA compliant 5-color palette from a single accent hex.
 * @param {string} accentHex
 * @param {{ mode?: "dark" | "light", tint?: "neutral" | "tinted" | "vibrant" }} [options]
 */
export function generatePaletteFromAccent(
  accentHex,
  { mode = "dark", tint = "tinted" } = {},
) {
  const normalized = normalizeHex(accentHex) || "#00ed95";
  const { h, s } = hexToHsl(normalized);

  const satScale = tint === "neutral" ? 0.1 : tint === "vibrant" ? 0.45 : 0.24;
  const bgSat = Math.min(48, Math.max(4, s * satScale));
  const textSat = Math.min(28, Math.max(4, s * (satScale * 0.6)));

  let page;
  let surface;
  let text;
  let muted;
  let accent = normalized;

  if (mode === "light") {
    page = hslToHex({ h, s: bgSat, l: 95 });
    surface = hslToHex({ h, s: Math.min(18, bgSat * 0.5), l: 99 });
    text = hslToHex({ h, s: textSat, l: 13 });
    muted = hslToHex({ h, s: textSat, l: 36 });
    // Ensure accent is legible on light mode too
    const aHsl = hexToHsl(normalized);
    if (aHsl.l > 58) {
      accent = hslToHex({ h: aHsl.h, s: Math.min(88, aHsl.s), l: 36 });
    }
  } else {
    page = hslToHex({ h, s: bgSat, l: 7 });
    surface = hslToHex({ h, s: bgSat, l: 12 });
    text = hslToHex({ h, s: textSat, l: 95 });
    muted = hslToHex({ h, s: textSat, l: 71 });
    const aHsl = hexToHsl(normalized);
    if (aHsl.l < 35) {
      accent = hslToHex({
        h: aHsl.h,
        s: Math.min(92, Math.max(45, aHsl.s)),
        l: 55,
      });
    }
  }

  const fixed = autoFixAllContrast({ accent, page, surface, text, muted }, {});
  return fixed.core;
}

export const THEME_PRESETS = [
  {
    id: "bedrock-emerald",
    group: "BSM Built-in",
    name: "Bedrock Emerald",
    description: "Deep emerald dark theme with bright mint accent",
    accent: "#00ed95",
    page: "#030b0d",
    surface: "#082223",
    text: "#edfff8",
    muted: "#a8c3bc",
    dualMode: true,
    light: {
      accent: "#087b57",
      page: "#f3f6f4",
      surface: "#ffffff",
      text: "#16291e",
      muted: "#50685b",
    },
  },
  {
    id: "daylight",
    group: "BSM Built-in",
    name: "Daylight",
    description: "Clean bright workspace with emerald accents",
    accent: "#087b57",
    page: "#f7f8fc",
    surface: "#ffffff",
    text: "#202b40",
    muted: "#53627b",
  },
  {
    id: "midnight",
    group: "BSM Built-in",
    name: "Midnight",
    description: "True dark charcoal with crisp contrast",
    accent: "#38bdf8",
    page: "#07090d",
    surface: "#11161f",
    text: "#f1f5f9",
    muted: "#94a3b8",
  },
  {
    id: "ocean",
    group: "BSM Built-in",
    name: "Ocean",
    description: "Deep maritime slate with cobalt highlights",
    accent: "#3b82f6",
    page: "#06101f",
    surface: "#0d1d34",
    text: "#edf5ff",
    muted: "#9cb4d6",
  },
  {
    id: "ember",
    group: "BSM Built-in",
    name: "Ember",
    description: "Warm volcanic dark with crimson glow",
    accent: "#f43f5e",
    page: "#14090c",
    surface: "#231116",
    text: "#fff1f2",
    muted: "#d4a4ad",
  },
  {
    id: "high-contrast-dark",
    group: "Accessibility",
    name: "High Contrast Dark",
    description: "Maximum legibility WCAG AAA dark palette",
    accent: "#5ce1e6",
    page: "#000000",
    surface: "#121212",
    text: "#ffffff",
    muted: "#d4d4d4",
    overrides: {
      border: "#737373",
      accentStrong: "#0b7285",
    },
  },
  {
    id: "high-contrast-light",
    group: "Accessibility",
    name: "High Contrast Light",
    description: "Maximum legibility WCAG AAA light palette",
    accent: "#005a9c",
    page: "#f2f2f2",
    surface: "#ffffff",
    text: "#000000",
    muted: "#333333",
    overrides: {
      border: "#595959",
      accentStrong: "#004b87",
    },
  },
];

export const CUSTOM_CSS_SNIPPETS = [
  {
    id: "pride-trim",
    label: "Rainbow trim & animated border",
    description:
      "6-stripe spectrum top accent on cards and animated rainbow borders (respects reduced motion)",
    css: `/* Rainbow top trim & animated card border */
:root[data-theme] {
  --bsm-spectrum: linear-gradient(90deg,
    #e40303 0% 16.66%, #ff8c00 16.66% 33.33%,
    #ffed00 33.33% 50%, #008026 50% 66.66%,
    #004dff 66.66% 83.33%, #750787 83.33% 100%);
}
:root[data-theme] :is(.sidebar-nav, .server-card, .settings-panel, .workspace-hero, .summary-card, .content-section, .monitor-output) {
  background-image: var(--bsm-spectrum);
  background-size: 100% 4px;
  background-position: top left;
  background-repeat: no-repeat;
}
:root[data-theme] :is(.server-card, .settings-panel, .workspace-hero) {
  animation: bsm-studio-rainbow-border 18s linear infinite;
}
@keyframes bsm-studio-rainbow-border {
  0%, 100% { border-color: #e40303; }
  16.66% { border-color: #ff8c00; }
  33.33% { border-color: #ffed00; }
  50% { border-color: #008026; }
  66.66% { border-color: #004dff; }
  83.33% { border-color: #750787; }
}
@media (prefers-reduced-motion: reduce) {
  :root[data-theme] :is(.server-card, .settings-panel, .workspace-hero) {
    animation: none;
  }
}`,
  },
  {
    id: "gradient-backdrop",
    label: "Subtle accent gradient backdrop",
    description: "Soft radial glow behind the page when panorama is disabled",
    css: `:root[data-theme]:not([data-panorama="true"]) body {
  background-image:
    radial-gradient(circle at 12% 10%, color-mix(in srgb, var(--bsm-accent) 18%, transparent), transparent 45%),
    radial-gradient(circle at 88% 85%, color-mix(in srgb, var(--bsm-chart-1) 14%, transparent), transparent 48%);
  background-attachment: fixed;
}`,
  },
  {
    id: "glass-panels",
    label: "Frosted glass panels",
    description: "Translucent blurred cards and settings panels",
    css: `:root[data-theme] :is(.server-card, .settings-panel, .summary-card) {
  background: color-mix(in srgb, var(--bsm-surface) 84%, transparent);
  backdrop-filter: blur(10px);
}`,
  },
  {
    id: "neon-glow",
    label: "Accent hover glow",
    description: "Soft accent halo on interactive cards and primary buttons",
    css: `:root[data-theme] .server-card:hover,
:root[data-theme] .primary-button:hover {
  box-shadow: 0 0 0 1px var(--bsm-accent), 0 8px 24px color-mix(in srgb, var(--bsm-accent) 26%, transparent);
}`,
  },
];
