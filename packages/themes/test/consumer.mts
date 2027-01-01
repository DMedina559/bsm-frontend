import {
  BUILT_IN_THEMES,
  DEFAULT_PALETTE,
  deriveTokens,
  importThemeCss,
  normalizeAppearance,
  paletteCss,
  resolveMode,
  type AppearanceSettings,
  type PaletteDefinition,
} from "@bedrock-server-manager/themes";

const appearance: AppearanceSettings = normalizeAppearance({
  radius: "rounded",
  font: "geometric",
});
const mode: "light" | "dark" = resolveMode(
  BUILT_IN_THEMES[0],
  appearance.mode,
  true,
);
const derived = deriveTokens(DEFAULT_PALETTE);
const css: string = paletteCss(DEFAULT_PALETTE, { themeName: "demo" });
const imported: PaletteDefinition = importThemeCss(css).palette;

void mode;
void derived.onAccent;
void imported.name;
