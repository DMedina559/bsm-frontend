import { describe, it, expect, afterEach } from "vitest";
import { resolvePluginUrl } from "../../../src/utils/pluginUrl";

describe("resolvePluginUrl", () => {
  const originalLocation = window.location;

  afterEach(() => {
    Object.defineProperty(window, "location", {
      configurable: true,
      value: originalLocation,
    });
  });

  it("blocks mixed-content http URLs on https origins even with leading whitespace", () => {
    Object.defineProperty(window, "location", {
      configurable: true,
      value: new URL("https://bsm.example/app/plugins/demo"),
    });
    expect(resolvePluginUrl("http://insecure.example/asset.png")).toBeNull();
    expect(resolvePluginUrl("   http://insecure.example/asset.png")).toBeNull();
    expect(resolvePluginUrl(" https://secure.example/asset.png")).toBe(
      "https://secure.example/asset.png",
    );
  });

  it("preserves fragment-only navigation links", () => {
    Object.defineProperty(window, "location", {
      configurable: true,
      value: new URL("https://bsm.example/app/plugins/demo?tab=1"),
    });
    expect(resolvePluginUrl("#details", { navigation: true })).toBe(
      "/app/plugins/demo?tab=1#details",
    );
  });
});
