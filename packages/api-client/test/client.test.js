import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createApiClient } from "@bedrock-server-manager/api-client";
import {
  createHttpTransport,
  ApiError,
} from "@bedrock-server-manager/api-client/transport";
import { createUrlResolver } from "@bedrock-server-manager/api-client/urls";

test("client authenticates and serializes operations against a real HTTP server without a browser", async () => {
  const requests = [];
  const server = createServer((req, res) => {
    requests.push({ url: req.url, auth: req.headers.authorization });
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ servers: [] }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const baseUrl = `http://127.0.0.1:${server.address().port}/prefix`;
    const one = createApiClient(
      createHttpTransport({ baseUrl, getToken: async () => "one" }),
    );
    const two = createApiClient(
      createHttpTransport({ baseUrl, getToken: () => "two" }),
    );
    assert.deepEqual(await one.callOperation("list_servers"), { servers: [] });
    await two.callOperation("list_servers");
    assert.deepEqual(
      requests.map((r) => r.auth),
      ["Bearer one", "Bearer two"],
    );
    assert.ok(requests.every((r) => r.url.startsWith("/prefix/api/v1/")));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("URL resolution rejects foreign credentials and retains ingress prefixes", () => {
  const resolve = createUrlResolver("https://bsm.example/ingress/test/");
  assert.equal(
    resolve("/api/v1/servers"),
    "https://bsm.example/ingress/test/api/v1/servers",
  );
  for (const target of [
    "https://other.example/api",
    "//other.example/api",
    "https://user@bsm.example/api",
  ])
    assert.throws(() => resolve(target));
});

test("HTTP errors preserve committed operation results", async () => {
  const transport = createHttpTransport({
    baseUrl: "https://bsm.example",
    fetch: async () =>
      Response.json(
        {
          error: {
            code: "operation_incomplete",
            message: "Follow-up failed",
            details: { result: { committed: true } },
          },
        },
        { status: 500 },
      ),
  });
  await assert.rejects(
    transport.request("/api/v1/test"),
    (error) =>
      error instanceof ApiError &&
      error.committed &&
      error.category === "incomplete",
  );
});

test("an expired session cannot send credentials after an asynchronous credential read", async () => {
  const controller = new AbortController();
  let release;
  let sent = false;
  const transport = createHttpTransport({
    baseUrl: "https://bsm.example",
    getToken: () =>
      new Promise((resolve) => {
        release = resolve;
      }),
    captureSession: () => ({ signal: controller.signal }),
    fetch: async () => {
      sent = true;
      return Response.json({});
    },
  });
  const pending = transport.request("/api/v1/test");
  controller.abort();
  release("old-token");
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(sent, false);
});

test("contract metadata and capability inspection use the same schema interpretation as discovery", async () => {
  const { contractMetadata, compareCapabilities } =
    await import("@bedrock-server-manager/api-client/metadata");
  const schema = {
    openapi: "3.1.0",
    info: { version: "4.0.0" },
    paths: {
      "/api/v1/ping": { get: { operationId: "ping", responses: { 200: {} } } },
    },
  };
  assert.match(contractMetadata.schemaHash, /^[a-f0-9]{64}$/);
  assert.ok(contractMetadata.operations.includes("list_servers"));
  assert.deepEqual(compareCapabilities(schema, ["ping", "missing"]), {
    missing: ["missing"],
    backendVersion: "4.0.0",
  });
  const client = createApiClient({ request: async () => schema });
  const result = await client.inspectBackendContract();
  assert.equal(result.schemaHash, contractMetadata.schemaHash);
  assert.ok(result.missing.includes("list_servers"));
});

test("health preserves runtime identity and degraded observations with user authentication", async () => {
  for (const [instance_id, ready] of [
    ["runtime-1", true],
    [null, false],
  ]) {
    const health = {
      pid: 123,
      instance_id,
      version: "4.0.0b8",
      ready,
      lifecycle: ready ? "ready" : "stopping",
      health: ready ? "healthy" : "degraded",
      checks: { lifecycle: { healthy: ready, message: "Lifecycle check" } },
      checked_at: 1,
    };
    const client = createApiClient(
      createHttpTransport({
        baseUrl: "https://bsm.example/prefix",
        getToken: () => "user-token",
        fetch: async (url, options) => {
          assert.equal(url, "https://bsm.example/prefix/api/v1/health");
          const headers = new Headers(options.headers);
          assert.equal(headers.get("Authorization"), "Bearer user-token");
          assert.equal(headers.has("X-BSM-Readiness-Token"), false);
          return Response.json(health);
        },
      }),
    );
    assert.deepEqual(
      await client.callOperation("get_application_health"),
      health,
    );
  }
});

test("global diagnostic activity serializes cross-chain filters", async () => {
  const calls = [];
  const client = createApiClient({
    request: async (...args) => {
      calls.push(args);
      return {
        scope: "application",
        events: null,
        operations: null,
        subscriptions: null,
      };
    },
  });
  await client.callOperation("get_diagnostic_activity", {
    query: {
      server_name: "alpha beta",
      sequence_id: "sequence",
      operation_id: "operation",
      limit: 5,
    },
  });
  assert.match(calls[0][0], /\/api\/v1\/diagnostics\/activity\?/);
  const url = new URL(calls[0][0], "http://backend");
  assert.equal(url.searchParams.get("server_name"), "alpha beta");
  assert.equal(url.searchParams.get("sequence_id"), "sequence");
  assert.equal(url.searchParams.get("operation_id"), "operation");
});

test("lifecycle requests allow long pre-start hooks and retain explicit timeouts", async () => {
  const seen = [];
  const client = createApiClient({
    request: async (url, options) => {
      seen.push({ url, options });
      return {};
    },
  });
  for (const id of ["start_server", "restart_server", "stop_server"]) {
    await client.callOperation(id, { path: { server_name: "alpha" } });
    assert.equal(seen.at(-1).options.timeout, 0);
  }
  await client.callOperation("start_server", {
    path: { server_name: "alpha" },
    timeout: 1000,
  });
  assert.equal(seen.at(-1).options.timeout, 1000);
});

test("scheduler operations serialize server filters and configuration", async () => {
  const seen = [];
  const client = createApiClient({
    request: async (url, options) => {
      seen.push({ url, options });
      return {};
    },
  });
  await client.callOperation("list_schedules", {
    query: { server_name: "alpha" },
  });
  assert.equal(
    seen.at(-1).url,
    "/api/v1/scheduler/schedules?server_name=alpha",
  );
  const body = { task: "verify", server_name: "alpha", enabled: false };
  await client.callOperation("save_schedule", {
    path: { schedule_id: "weekly" },
    body,
  });
  assert.equal(seen.at(-1).options.method, "PUT");
  assert.deepEqual(seen.at(-1).options.body, body);
  await client.callOperation("delete_schedule", {
    path: { schedule_id: "weekly" },
  });
  assert.equal(seen.at(-1).options.method, "DELETE");
});

test("cookie-free uploads use fetch rather than same-origin XHR", async () => {
  const previous = globalThis.XMLHttpRequest;
  globalThis.XMLHttpRequest = class {
    constructor() {
      throw Error("XHR would send same-origin cookies");
    }
  };
  try {
    const transport = createHttpTransport({
      baseUrl: "https://bsm.example",
      fetch: async (_url, config) => {
        assert.equal(config.credentials, "omit");
        return Response.json({ ok: true });
      },
    });
    assert.deepEqual(
      await transport.request("/upload", {
        method: "POST",
        body: new FormData(),
        credentials: "omit",
        onUploadProgress() {},
      }),
      { ok: true },
    );
  } finally {
    globalThis.XMLHttpRequest = previous;
  }
});

test("operation discovery preserves security and access metadata with an unknown fallback", async () => {
  const { buildOperationRegistry } =
    await import("@bedrock-server-manager/api-client/operationRegistry");
  const security = [{ bearer: ["servers:lifecycle"] }, { cookie: [] }];
  const access = {
    version: 1,
    classification: "permission",
    authentication: "required",
    required_permissions: ["servers:lifecycle"],
    allowed_roles: ["moderator", "admin"],
    additional_checks: [],
  };
  const registry = buildOperationRegistry({
    paths: {
      "/one": {
        post: { operationId: "one", security, "x-bsm-access": access },
      },
      "/old": { get: { operationId: "old" } },
    },
  });
  assert.deepEqual(registry.one.security, security);
  assert.deepEqual(registry.one.access, access);
  assert.equal(registry.old.access.classification, "unknown");
});

test("query serialization works without the optional URLSearchParams size property", () => {
  const descriptor = Object.getOwnPropertyDescriptor(
    URLSearchParams.prototype,
    "size",
  );
  try {
    delete URLSearchParams.prototype.size;
    const client = createApiClient({ request: async () => null });
    const dynamic = client.createOperationClient({
      openapi: "3.1.0",
      paths: {
        "/api/v1/example": {
          get: {
            operationId: "example",
            parameters: [
              { name: "name", in: "query", schema: { type: "string" } },
            ],
            responses: { 200: { description: "OK" } },
          },
        },
      },
    });
    assert.equal(
      dynamic.resolveOperationUrl("example", { query: { name: "A B" } }),
      "/api/v1/example?name=A+B",
    );
  } finally {
    if (descriptor)
      Object.defineProperty(URLSearchParams.prototype, "size", descriptor);
  }
});

test("multipart serialization preserves React Native URI files and prebuilt FormData", async () => {
  const original = globalThis.FormData;
  class NativeFormData {
    parts = [];
    append(key, value) {
      this.parts.push([key, value]);
    }
  }
  globalThis.FormData = NativeFormData;
  try {
    let sent;
    const client = createApiClient({
      request: async (_url, options) => {
        sent = options.body;
      },
    });
    const dynamic = client.createOperationClient({
      openapi: "3.1.0",
      paths: {
        "/api/v1/upload": {
          post: {
            operationId: "upload",
            requestBody: {
              content: {
                "multipart/form-data": { schema: { type: "object" } },
              },
            },
            responses: { 200: { description: "OK" } },
          },
        },
      },
    });
    const file = {
      uri: "file:///cache/world.zip",
      name: "world.zip",
      type: "application/zip",
    };
    await dynamic.callOperation("upload", { body: { file, enabled: false } });
    assert.deepEqual(sent.parts, [
      ["file", file],
      ["enabled", "false"],
    ]);
    const form = new NativeFormData();
    form.append("file", file);
    await dynamic.callOperation("upload", { body: form });
    assert.equal(sent, form);
  } finally {
    globalThis.FormData = original;
  }
});

test("URL resolution rejects backslash traversal and malformed percent-encoding", () => {
  const resolve = createUrlResolver("https://bsm.example/ingress/");
  for (const target of [
    "/\\evil.example/api",
    "\\evil.example/api",
    "/api/v1/%E0%A4%A",
    "/api/v1/../../outside",
  ]) {
    assert.throws(() => resolve(target));
  }
});

test("operation registry isolates prototype keys and follows chained $ref pointers", async () => {
  const { buildOperationRegistry } =
    await import("@bedrock-server-manager/api-client/operationRegistry");
  const registry = buildOperationRegistry({
    paths: {
      "/api/v1/demo": {
        post: {
          operationId: "demo",
          requestBody: { $ref: "#/components/requestBodies/AliasBody" },
          responses: { 200: { description: "OK" } },
        },
      },
    },
    components: {
      requestBodies: {
        AliasBody: { $ref: "#/components/requestBodies/RealBody" },
        RealBody: {
          required: true,
          content: {
            "application/json": { schema: { type: "object" } },
          },
        },
      },
    },
  });
  assert.equal(Object.getPrototypeOf(registry), null);
  assert.equal(registry.toString, undefined);
  assert.deepEqual(registry.demo.bodyTypes, ["application/json"]);
  assert.equal(registry.demo.bodyRequired, true);
});

test("negotiateApiVersion evaluates supported, deprecated, unsupported, and 404 backends", async () => {
  const okClient = createApiClient({
    request: async (url) => {
      assert.equal(url, "/api/versions");
      return {
        status: "success",
        latest: "v1",
        supported: ["v1"],
        plugin_api_version: "1.0",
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
      };
    },
  });
  const ok = await okClient.negotiateApiVersion();
  assert.equal(ok.compatible, true);
  assert.equal(ok.deprecated, false);
  assert.equal(ok.pluginApiVersion, "1.0");

  const deprecatedClient = createApiClient({
    request: async () => ({
      status: "success",
      latest: "v2",
      supported: ["v1", "v2"],
      plugin_api_version: "1.0",
      versions: {
        v1: {
          status: "deprecated",
          prefix: "/api/v1",
          openapi: "/api/v1/openapi.json",
          websocket: "/api/v1/ws",
          plugin_ext_prefix: "/api/v1/ext",
          sunset: "Wed, 01 Jul 2027 00:00:00 GMT",
          deprecation_message: "Upgrade to v2",
        },
      },
    }),
  });
  const dep = await deprecatedClient.negotiateApiVersion();
  assert.equal(dep.compatible, true);
  assert.equal(dep.deprecated, true);
  assert.equal(dep.sunset, "Wed, 01 Jul 2027 00:00:00 GMT");
  assert.equal(dep.reason, "Upgrade to v2");

  const missingClient = createApiClient({
    request: async () => {
      const error = new Error("Not Found");
      error.status = 404;
      throw error;
    },
  });
  const legacy = await missingClient.negotiateApiVersion();
  assert.equal(legacy.compatible, false);
  assert.match(legacy.reason, /\/api\/versions/);

  const v2OnlyClient = createApiClient({
    request: async () => ({
      status: "success",
      latest: "v2",
      supported: ["v2"],
      versions: { v2: { status: "current", prefix: "/api/v2" } },
    }),
  });
  const mismatch = await v2OnlyClient.negotiateApiVersion();
  assert.equal(mismatch.compatible, false);
  assert.match(mismatch.reason, /v2/);
});
