import type { CorePaletteColors } from "./themeColors.js";

export { contrast } from "./themeColors.js";

export const PALETTE_JSON_KIND: "theme-palette";
export const PALETTE_FIELDS: Readonly<Record<keyof CorePaletteColors, string>>;
export const DEFAULT_LIGHT_PALETTE: Readonly<CorePaletteColors>;
export const MAX_CUSTOM_CSS_LENGTH: number;

export interface PaletteDefinition extends CorePaletteColors {
  name: string;
  description: string;
  author?: string;
  version?: string;
  overrides?: Record<string, string>;
  radius?: string;
  font?: string;
  dualMode?: boolean;
  light?: CorePaletteColors & {
    overrides?: Record<string, string>;
    customCss?: string;
  };
  customCss?: string;
}

export const DEFAULT_PALETTE: Readonly<PaletteDefinition>;

export function validateCustomCss(raw: unknown): string | undefined;
export function validatePalette(
  value: Partial<PaletteDefinition> | Record<string, unknown>,
): PaletteDefinition;
export function exportPaletteJson(
  value: Partial<PaletteDefinition> | Record<string, unknown>,
): string;
export function importPaletteJson(rawText: string): PaletteDefinition;
export function paletteThemeName(name: string): string;
export function duplicatePaletteName(
  name: string,
  existingNames?: readonly string[],
): string;
export function paletteCss(
  value: Partial<PaletteDefinition> | Record<string, unknown>,
  options?: { themeName?: string; includeHeader?: boolean },
): string;
