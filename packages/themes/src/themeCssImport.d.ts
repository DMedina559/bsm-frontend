import type { PaletteDefinition } from "./palettes.js";

export interface ImportedThemeResult {
  palette: PaletteDefinition;
  warnings: string[];
  importedTokenCount: number;
  hasCustomCss: boolean;
}

export function importThemeCss(
  cssText: string,
  options?: { name?: string },
): ImportedThemeResult;
