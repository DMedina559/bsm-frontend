export const HEX_COLOR_RE: RegExp;
export const SHORT_HEX_RE: RegExp;

export interface RadiusPreset {
  label: string;
  description: string;
  tokens: { sm: string; md: string; lg: string; xl: string };
}

export interface FontPreset {
  label: string;
  description: string;
  value: string;
}

export interface OverrideTokenMeta {
  label: string;
  cssVar: string;
  section: string;
  description: string;
}

export interface CorePaletteColors {
  accent: string;
  page: string;
  surface: string;
  text: string;
  muted: string;
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export interface DerivedTokensResult {
  derived: Record<string, string>;
  resolved: Record<string, string>;
  onAccent: string;
  isDark: boolean;
}

export interface ContrastCheckItem {
  id: string;
  label: string;
  fg: string;
  bg: string;
  ratio: number;
  rating: string;
  minRatio: number;
  passes: boolean;
  fgKey: string;
  bgKey: string;
}

export interface ThemePreset extends CorePaletteColors {
  id: string;
  name: string;
  description: string;
  radius?: string;
  font?: string;
  overrides?: Record<string, string>;
  dualMode?: boolean;
  light?: CorePaletteColors & { overrides?: Record<string, string> };
}

export interface CustomCssSnippet {
  id: string;
  label: string;
  description: string;
  css: string;
}

export const RADIUS_PRESETS: Record<string, RadiusPreset>;
export const FONT_PRESETS: Record<string, FontPreset>;
export const OVERRIDE_TOKEN_META: Record<string, OverrideTokenMeta>;
export const OVERRIDE_KEYS: string[];

export function normalizeHex(input: unknown): string | null;
export function hexToRgb(hex: string): RgbColor;
export function rgbToHex(rgb: RgbColor): string;
export function rgbToHsl(rgb: RgbColor): HslColor;
export function hslToRgb(hsl: HslColor): RgbColor;
export function hexToHsl(hex: string): HslColor;
export function hslToHex(hsl: HslColor): string;
export function mixHex(hexA: string, hexB: string, weightA?: number): string;
export function luminance(hex: string): number;
export function contrast(a: string, b: string): number;
export function isDarkHex(hex: string): boolean;
export function contrastRating(ratio: number): string;
export function pickOnColor(bgHex: string): string;
export function deriveTokens(
  core: CorePaletteColors,
  overrides?: Record<string, string>,
): DerivedTokensResult;
export function checkPaletteContrast(
  core: CorePaletteColors,
  overrides?: Record<string, string>,
): ContrastCheckItem[];
export function autoFixContrastPair(
  pairId: string,
  core: CorePaletteColors,
  overrides?: Record<string, string>,
): { core: CorePaletteColors; overrides: Record<string, string> };
export function autoFixAllContrast(
  core: CorePaletteColors,
  overrides?: Record<string, string>,
): { core: CorePaletteColors; overrides: Record<string, string> };
export function generatePaletteFromAccent(
  accentHex: string,
  options?: { mode?: "dark" | "light" },
): CorePaletteColors;

export const THEME_PRESETS: readonly ThemePreset[];
export const CUSTOM_CSS_SNIPPETS: readonly CustomCssSnippet[];
