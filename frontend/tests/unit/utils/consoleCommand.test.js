import { describe, it, expect } from "vitest";
import {
  hasControlCharacters,
  sanitizeConsoleText,
  quoteConsoleArg,
  buildKickCommand,
  buildTransferCommand,
} from "../../../src/utils/consoleCommand";

describe("consoleCommand helpers", () => {
  it("detects and strips control characters", () => {
    expect(hasControlCharacters("hello\nstop")).toBe(true);
    expect(hasControlCharacters("hello\r\n")).toBe(true);
    expect(hasControlCharacters("hello\0")).toBe(true);
    expect(hasControlCharacters("safe_text")).toBe(false);
    expect(sanitizeConsoleText("  Steve\nstop\r\n")).toBe("Steve stop");
  });

  it("escapes quotes and backslashes in console arguments", () => {
    expect(quoteConsoleArg('Steve "Admin" \\ 1')).toBe(
      '"Steve \\"Admin\\" \\\\ 1"',
    );
  });

  it("builds safe kick commands without newline injection", () => {
    expect(buildKickCommand("Steve", "AFK\nop attacker")).toBe(
      'kick "Steve" AFK op attacker',
    );
    expect(buildKickCommand("Steve")).toBe('kick "Steve"');
    expect(buildKickCommand("   ")).toBeNull();
  });

  it("validates host and port when building transfer commands", () => {
    expect(buildTransferCommand("Steve", "play.example.com", "19132")).toBe(
      'transfer "Steve" play.example.com 19132',
    );
    expect(
      buildTransferCommand("Steve", "play.example.com", "19132\nstop"),
    ).toBeNull();
    expect(
      buildTransferCommand("Steve", "play.example.com", "70000"),
    ).toBeNull();
    expect(buildTransferCommand("Steve", "play.example.com", "0")).toBeNull();
    expect(buildTransferCommand("Steve", "bad host/name", "19132")).toBeNull();
  });
});
