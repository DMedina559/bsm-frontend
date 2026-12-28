import { expect, it, vi } from "vitest";
import { probeInstance } from "../../../../src/features/instances/probe";

const v1Discovery = {
  status: "success",
  latest: "v1",
  supported: ["v1"],
  versions: {
    v1: {
      status: "current",
      prefix: "/api/v1",
      openapi: "/api/v1/openapi.json",
      websocket: "/api/v1/ws",
      plugin_ext_prefix: "/api/v1/ext",
      sunset: null,
      deprecation_message: null,
    },
  },
  plugin_api_version: "1.0",
  app_version: "4.0.0",
};

it("tests BSM compatibility without credentials and identifies sign-in requirements", async () => {
  const fetch = vi.fn(async (url, options) => {
    expect(options.credentials).toBe("omit");
    expect(new Headers(options.headers).has("Authorization")).toBe(false);
    if (url.endsWith("/api/versions")) return Response.json(v1Discovery);
    if (url.endsWith("/api/v1/setup/status"))
      return Response.json({ needs_setup: false });
    return Response.json({ detail: "Sign in" }, { status: 401 });
  });
  expect(
    await probeInstance("https://bsm.test/prefix", { fetch }),
  ).toMatchObject({
    url: "https://bsm.test/prefix",
    authenticationRequired: true,
    apiCompatibility: { compatible: true, deprecated: false },
  });
  expect(fetch.mock.calls[0][0]).toBe("https://bsm.test/prefix/api/versions");
  expect(fetch.mock.calls[1][0]).toBe(
    "https://bsm.test/prefix/api/v1/setup/status",
  );
});

it("rejects incompatible servers and reports certificate/CORS troubleshooting honestly", async () => {
  await expect(
    probeInstance("https://wrong.test", {
      fetch: async () => Response.json({ hello: "world" }),
    }),
  ).rejects.toThrow(/HTTP API v1/);
  await expect(
    probeInstance("https://legacy.test", {
      fetch: async () =>
        Response.json({ detail: "Not Found" }, { status: 404 }),
    }),
  ).rejects.toThrow(/\/api\/versions/);
  await expect(
    probeInstance("https://unreachable.test", {
      fetch: async () => {
        throw new TypeError("Failed to fetch");
      },
    }),
  ).rejects.toThrow(/cannot reliably distinguish/);
});

it("recognizes an instance needing setup without probing protected routes", async () => {
  const fetch = vi.fn(async (url) => {
    if (url.endsWith("/api/versions")) return Response.json(v1Discovery);
    return Response.json({ needs_setup: true });
  });
  expect(await probeInstance("https://new.test", { fetch })).toMatchObject({
    needsSetup: true,
  });
  expect(fetch).toHaveBeenCalledTimes(2);
});
