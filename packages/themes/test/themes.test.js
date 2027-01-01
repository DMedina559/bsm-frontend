import test from "node:test";
import assert from "node:assert/strict";
import {
  BUILT_IN_THEMES,
  DEFAULT_APPEARANCE,
  DEFAULT_PALETTE,
  availableThemeNames,
  checkPaletteContrast,
  deriveTokens,
  exportPaletteJson,
  importPaletteJson,
  importThemeCss,
  normalizeAppearance,
  paletteCss,
  paletteThemeName,
  resolveMode,
} from "@bedrock-server-manager/themes";

test("normalizes appearance settings and resolves dark/light mode", () => {
  const normalized = normalizeAppearance({
    mode: "system",
    density: "compact",
    radius: "pill",
    font: "mono",
    panoramaScale: 999,
  });
  assert.equal(normalized.mode, "system");
  assert.equal(normalized.density, "compact");
  assert.equal(normalized.radius, "pill");
  assert.equal(normalized.font, "mono");
  assert.equal(normalized.panoramaScale, 300);
  assert.equal(resolveMode("default", "system", true), "dark");
  assert.equal(resolveMode("light", "theme", true), "light");
  assert.equal(DEFAULT_APPEARANCE.radius, "balanced");
});

test("lists built-in and sorted custom themes without duplicates", () => {
  const names = availableThemeNames(["zeta", "default", "alpha"], "beta");
  assert.deepEqual(names.slice(0, BUILT_IN_THEMES.length), BUILT_IN_THEMES);
  assert.deepEqual(names.slice(BUILT_IN_THEMES.length), [
    "alpha",
    "beta",
    "zeta",
  ]);
});

test("derives tokens, checks contrast, and round-trips palette JSON & CSS", () => {
  const derived = deriveTokens(DEFAULT_PALETTE);
  assert.ok(derived.resolved.surfaceRaised.startsWith("#"));
  const checks = checkPaletteContrast(DEFAULT_PALETTE);
  assert.ok(checks.length > 0);

  const json = exportPaletteJson(DEFAULT_PALETTE);
  const parsed = importPaletteJson(json);
  assert.equal(parsed.name, DEFAULT_PALETTE.name);
  assert.equal(paletteThemeName("My Custom Theme!"), "my-custom-theme");

  const css = paletteCss(DEFAULT_PALETTE, { themeName: "ocean-custom" });
  assert.match(css, /--bsm-accent:/);
  const imported = importThemeCss(css, { name: "Imported Ocean" });
  assert.equal(imported.palette.accent, DEFAULT_PALETTE.accent);
});
