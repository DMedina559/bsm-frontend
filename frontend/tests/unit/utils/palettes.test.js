import { readFileSync } from "node:fs";
import { describe, it, expect, beforeEach } from "vitest";
import {
  DEFAULT_PALETTE,
  duplicatePaletteName,
  exportPaletteJson,
  importPaletteJson,
  paletteCss,
  paletteThemeName,
  validatePalette,
  contrast,
} from "../../../src/utils/palettes";
describe("personal palettes", () => {
  beforeEach(() => localStorage.clear());
  it("validates imported palette colors and names", () => {
    expect(
      validatePalette({ ...DEFAULT_PALETTE, name: "  Ocean  " }).name,
    ).toBe("Ocean");
    expect(() =>
      validatePalette({ ...DEFAULT_PALETTE, accent: "red; background:url(x)" }),
    ).toThrow();
    expect(() => validatePalette({ ...DEFAULT_PALETTE, name: " " })).toThrow();
  });
  it("exports semantic CSS and chooses readable button text", () => {
    expect(paletteCss({ ...DEFAULT_PALETTE, accent: "#ffffff" })).toContain(
      "--bsm-on-accent: #000000",
    );
    expect(paletteCss({ ...DEFAULT_PALETTE, accent: "#000000" })).toContain(
      "--bsm-on-accent: #ffffff",
    );
    expect(contrast("#ffffff", "#000000")).toBe(21);
  });
});

it("gives personal colors priority over built-in mode-specific surface rules", () => {
  const personalSelector = paletteCss(DEFAULT_PALETTE).split("{")[0].trim();
  const defaultCss = readFileSync(
    "public/assets/css/themes/default.css",
    "utf8",
  );
  const surfaceSelector = defaultCss.split("}")[1].split("{")[0].trim();
  const root = document.documentElement;
  root.dataset.theme = "default";
  root.dataset.mode = "dark";
  root.dataset.density = "compact";
  expect(root.matches(personalSelector)).toBe(true);
  expect(root.matches(surfaceSelector)).toBe(true);
  const specificity = (selector) => (selector.match(/\[/g) || []).length;
  expect(specificity(personalSelector)).toBeGreaterThan(
    specificity(surfaceSelector),
  );
});

it("preserves optional descriptions across import and validates their length", () => {
  expect(
    validatePalette({ ...DEFAULT_PALETTE, description: "  Purple evening  " })
      .description,
  ).toBe("Purple evening");
  const legacy = { ...DEFAULT_PALETTE };
  delete legacy.description;
  expect(validatePalette(legacy).description).toBe("");
  expect(() =>
    validatePalette({ ...DEFAULT_PALETTE, description: "x".repeat(161) }),
  ).toThrow();
});

it("exports and imports palettes using a versioned BSM JSON envelope", () => {
  const exported = exportPaletteJson({
    ...DEFAULT_PALETTE,
    name: "Sunset",
  });
  const parsed = JSON.parse(exported);
  expect(parsed.version).toBe(1);
  expect(parsed.kind).toBe("theme-palette");
  expect(parsed.palette.name).toBe("Sunset");

  expect(importPaletteJson(exported).name).toBe("Sunset");
  expect(() => importPaletteJson(JSON.stringify(DEFAULT_PALETTE))).toThrow(
    /Unsupported JSON version/,
  );
});

it("derives upload-safe theme names and scopes exported CSS to data-theme", () => {
  expect(paletteThemeName("Midnight Ocean!")).toBe("midnight-ocean");
  expect(paletteThemeName("default")).toBe("default-custom");
  expect(paletteThemeName("Blue")).toBe("blue-custom");
  expect(paletteThemeName("CON")).toBe("con-custom");
  expect(paletteThemeName("   ")).toBe("bedrock-theme");

  const themeName = paletteThemeName("Midnight Ocean!");
  const exported = paletteCss(DEFAULT_PALETTE, { themeName });
  expect(exported).toContain(
    ':root[data-theme="midnight-ocean"][data-mode][data-density] {',
  );
});

it("generates dual-mode CSS blocks, derived tokens, radius, and font presets", () => {
  const dual = {
    ...DEFAULT_PALETTE,
    name: "Dual Studio",
    dualMode: true,
    radius: "pill",
    font: "geometric",
    overrides: {
      console: "#040806",
    },
    light: {
      accent: "#087b57",
      page: "#f3f6f4",
      surface: "#ffffff",
      text: "#16291e",
      muted: "#50685b",
    },
  };
  const css = paletteCss(dual, { themeName: "Dual Studio" });
  expect(css).toContain(
    ':root[data-theme="dual-studio"][data-mode="dark"][data-density]',
  );
  expect(css).toContain(
    ':root[data-theme="dual-studio"][data-mode="light"][data-density]',
  );
  expect(css).toContain("--bsm-console: #040806;");
  expect(css).toContain("--bsm-radius-md: 18px;");
  expect(css).toContain("--bsm-font:");
});

it("creates unique duplicate palette names", () => {
  expect(duplicatePaletteName("Ocean", ["Ocean"])).toBe("Ocean (Copy)");
  expect(duplicatePaletteName("Ocean", ["Ocean", "Ocean (Copy)"])).toBe(
    "Ocean (Copy 2)",
  );
  expect(duplicatePaletteName("Ocean (Copy)", ["Ocean", "Ocean (Copy)"])).toBe(
    "Ocean (Copy 2)",
  );
});
