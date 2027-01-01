export const BUILT_IN_THEMES: readonly string[];
export const THEME_LABELS: Readonly<Record<string, string>>;

export interface AppearanceSettings {
  mode: "theme" | "system" | "light" | "dark";
  density: "comfortable" | "compact";
  panorama: boolean;
  panoramaVisibility: number;
  panoramaSize: "cover" | "contain" | "auto" | "custom";
  panoramaScale: number;
  panoramaPosition: "center" | "top" | "bottom" | "left" | "right";
  panoramaRepeat: "no-repeat" | "repeat" | "repeat-x" | "repeat-y";
  panoramaAttachment: "fixed" | "scroll" | "parallax";
  panoramaScrollStrength: number;
  panoramaMotion: "none" | "horizontal" | "diagonal";
  panoramaDuration: number;
  reducedMotion: "system" | "reduce" | "allow";
  sidebarTransparency: number;
  radius: "sharp" | "balanced" | "rounded" | "pill";
  font: "system" | "geometric" | "humanist" | "mono";
}

export const DEFAULT_APPEARANCE: Readonly<AppearanceSettings>;
export function normalizeAppearance(
  value?: Partial<AppearanceSettings> | Record<string, unknown> | null,
): AppearanceSettings;
export function resolveMode(
  theme: string,
  mode: AppearanceSettings["mode"] | string,
  systemDark: boolean,
): "light" | "dark";
export function themeStylesheetUrl(
  theme: string,
  assetBase: string,
  revision?: string,
): string;
export function availableThemeNames(
  installed?: readonly string[],
  selected?: string,
): string[];
