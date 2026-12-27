import { describe, it, expect } from "vitest";
import {
  THEME_PRESETS,
  autoFixAllContrast,
  autoFixContrastPair,
  checkPaletteContrast,
  contrast,
  deriveTokens,
  generatePaletteFromAccent,
  normalizeHex,
} from "../../../src/utils/themeColors";
import { validatePalette } from "../../../src/utils/palettes";

describe("themeColors", () => {
  it("normalizes 3-digit and 6-digit hex inputs and rejects invalid strings", () => {
    expect(normalizeHex("#0f8")).toBe("#00ff88");
    expect(normalizeHex("1A2b3C")).toBe("#1a2b3c");
    expect(normalizeHex(" #AABBCC ")).toBe("#aabbcc");
    expect(normalizeHex("rgb(0,0,0)")).toBeNull();
    expect(normalizeHex("#12345")).toBeNull();
    expect(normalizeHex("")).toBeNull();
  });

  it("derives distinct surface, input, border, and accent tokens and honors overrides", () => {
    const core = {
      accent: "#00ed95",
      page: "#0b1411",
      surface: "#111f19",
      text: "#edf6f0",
      muted: "#a6bdb0",
    };
    const { derived, resolved, onAccent, dark } = deriveTokens(core, {
      success: "#22c55e",
      border: "#445566",
    });
    expect(dark).toBe(true);
    expect(derived.surfaceRaised).not.toBe(core.surface);
    expect(derived.input).not.toBe(core.surface);
    expect(derived.accentHover).not.toBe(derived.accentStrong);
    expect(resolved.success).toBe("#22c55e");
    expect(resolved.border).toBe("#445566");
    expect(["#ffffff", "#000000"]).toContain(onAccent);
    expect(contrast(onAccent, resolved.accentStrong)).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it("auto-fixes failing contrast pairs to at least 4.5:1 without altering backgrounds", () => {
    const badCore = {
      accent: "#888888",
      page: "#101a16",
      surface: "#192820",
      text: "#25352c",
      muted: "#2c3c33",
    };
    const before = checkPaletteContrast(badCore);
    expect(before.some((c) => !c.passes)).toBe(true);

    const fixedText = autoFixContrastPair("textOnSurface", badCore);
    expect(fixedText.core.surface).toBe(badCore.surface);
    expect(fixedText.core.page).toBe(badCore.page);
    expect(
      contrast(fixedText.core.text, fixedText.core.surface),
    ).toBeGreaterThanOrEqual(4.5);

    const fixedAll = autoFixAllContrast(badCore);
    const after = checkPaletteContrast(fixedAll.core, fixedAll.overrides);
    expect(after.every((c) => c.passes)).toBe(true);
  });

  it("generates WCAG AA compliant palettes from any accent across modes and tints", () => {
    for (const mode of ["dark", "light"]) {
      for (const tint of ["neutral", "tinted", "vibrant"]) {
        for (const accent of ["#00ed95", "#f43f5e", "#facc15", "#3b82f6"]) {
          const generated = generatePaletteFromAccent(accent, { mode, tint });
          const checks = checkPaletteContrast(generated);
          expect(checks.every((c) => c.passes)).toBe(true);
        }
      }
    }
  });

  it("ships valid starter presets", () => {
    expect(THEME_PRESETS.length).toBeGreaterThanOrEqual(8);
    for (const preset of THEME_PRESETS) {
      const validated = validatePalette(preset);
      expect(validated.name).toBe(preset.name);
    }
  });
});
