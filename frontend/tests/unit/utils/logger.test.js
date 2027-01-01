import { describe, it, expect, vi, beforeEach } from "vitest";

describe("logger", () => {
  let consoleSpy;

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it("logs debug message when environment is development", async () => {
    vi.stubEnv("MODE", "development");
    const { default: createLogger } = await import("../../../src/utils/logger");
    const logger = createLogger("test");
    consoleSpy = vi.spyOn(console, "debug").mockImplementation(() => {});
    logger.debug("test debug");
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("logs info message when environment is development", async () => {
    vi.stubEnv("MODE", "development");
    const { default: createLogger } = await import("../../../src/utils/logger");
    const logger = createLogger("test");
    consoleSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    logger.info("test info");
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("logs warn message when environment is production", async () => {
    vi.stubEnv("MODE", "production");
    const { default: createLogger } = await import("../../../src/utils/logger");
    const logger = createLogger("test");
    consoleSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    logger.warn("test warn");
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("logs error message when environment is production", async () => {
    vi.stubEnv("MODE", "production");
    const { default: createLogger } = await import("../../../src/utils/logger");
    const logger = createLogger("test");
    consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    logger.error("test error");
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("does not log debug in production", async () => {
    vi.stubEnv("MODE", "production");
    const { default: createLogger } = await import("../../../src/utils/logger");
    const logger = createLogger("test");
    consoleSpy = vi.spyOn(console, "debug").mockImplementation(() => {});
    logger.debug("test debug");
    expect(consoleSpy).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("respects VITE_LOG_LEVEL", async () => {
    vi.stubEnv("VITE_LOG_LEVEL", "info");
    const { default: createLogger } = await import("../../../src/utils/logger");
    const logger = createLogger("test");

    consoleSpy = vi.spyOn(console, "debug").mockImplementation(() => {});
    logger.debug("test debug");
    expect(consoleSpy).not.toHaveBeenCalled();
    consoleSpy.mockRestore();

    consoleSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    logger.info("test info");
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});

describe("credential redaction", () => {
  it("redacts secrets recursively without mutating the input", async () => {
    const { redactLogValue } = await import("../../../src/utils/logger");
    const value = {
      headers: { Authorization: "Bearer secret" },
      password: "hidden",
      data: { access_token: "token", count: 2 },
    };
    expect(redactLogValue(value)).toEqual({
      headers: { Authorization: "[REDACTED]" },
      password: "[REDACTED]",
      data: { access_token: "[REDACTED]", count: 2 },
    });
    expect(value.password).toBe("hidden");
  });
});

it("redacts second-factor setup and recovery material", async () => {
  const { redactLogValue } = await import("../../../src/utils/logger");
  const value = redactLogValue({
    otp: "123456",
    recovery_codes: ["private-one", "private-two"],
    provisioning_uri: "otpauth://private",
    qr_svg: "data:private",
  });
  expect(JSON.stringify(value)).not.toContain("123456");
  expect(JSON.stringify(value)).not.toContain("private");
});
