import { describe, it, expect } from "vitest";
import { importThemeCss } from "../../../src/utils/themeCssImport";
import { DEFAULT_PALETTE, paletteCss } from "../../../src/utils/palettes";

describe("themeCssImport", () => {
  it("round-trips a dual-mode Theme Studio CSS export including overrides, radius, and font", () => {
    const original = {
      ...DEFAULT_PALETTE,
      name: "Aurora Studio",
      description: "Dual-mode test theme",
      author: "DMedina559",
      version: "1.2.0",
      overrides: {
        success: "#34d399",
        console: "#050907",
      },
      radius: "rounded",
      font: "mono",
      dualMode: true,
      light: {
        accent: "#087b57",
        page: "#f3f6f4",
        surface: "#ffffff",
        text: "#16291e",
        muted: "#50685b",
        overrides: {
          info: "#1d4ed8",
        },
      },
    };
    const css = paletteCss(original, { themeName: "aurora-studio" });
    expect(css).toContain("* Theme: Aurora Studio");
    expect(css).toContain("* Description: Dual-mode test theme");
    expect(css).toContain("* Author: DMedina559");
    expect(css).toContain("* Version: 1.2.0");

    const { palette, warnings } = importThemeCss(css, {
      name: "aurora-studio.css",
    });

    expect(warnings).toEqual([]);
    expect(palette.name).toBe("Aurora Studio");
    expect(palette.description).toBe("Dual-mode test theme");
    expect(palette.author).toBe("DMedina559");
    expect(palette.version).toBe("1.2.0");
    expect(palette.dualMode).toBe(true);
    expect(palette.accent).toBe(original.accent);
    expect(palette.overrides?.success).toBe("#34d399");
    expect(palette.light?.page).toBe("#f3f6f4");
    expect(palette.light?.overrides?.info).toBe("#1d4ed8");
    expect(palette.radius).toBe("rounded");
    expect(palette.font).toBe("mono");
  });

  it("extracts legacy CSS variables and preserves custom rules and keyframes", () => {
    const legacyCss = `
      :root {
        --primary-color: #2266bb;
        --bg-color: #0b1020;
        --container-background-color: #141d33;
        --text-color: #eef4ff;
        --text-color-secondary: #9fb2d4;
      }
      :root[data-theme="pride"] .server-card {
        animation: bsm-pride 10s linear infinite;
      }
      @keyframes bsm-pride {
        0%, 100% { border-color: #e40303; }
        50% { border-color: #004dff; }
      }
    `;
    const { palette, warnings } = importThemeCss(legacyCss, {
      name: "legacy_blue",
    });
    expect(palette.name).toBe("legacy blue");
    expect(palette.accent).toBe("#2266bb");
    expect(palette.page).toBe("#0b1020");
    expect(palette.surface).toBe("#141d33");
    expect(palette.customCss).toContain("@keyframes bsm-pride");
    expect(palette.customCss).toContain(":root[data-theme] .server-card");
    expect(warnings.some((w) => /Advanced CSS/i.test(w))).toBe(true);

    const exported = paletteCss(palette, { themeName: "my-pride" });
    expect(exported).toContain(':root[data-theme="my-pride"] .server-card');
  });

  it("rejects empty stylesheets or stylesheets without BSM tokens", () => {
    expect(() => importThemeCss("")).toThrow(/non-empty/);
    expect(() => importThemeCss(".foo { color: red; }")).toThrow(
      /No BSM theme CSS variables/,
    );
  });
});
