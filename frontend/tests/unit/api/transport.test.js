import { setCredentials } from "../../../src/app/connection";
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  request,
  ApiError,
  getApiBaseUrl,
  setApiBaseUrl,
} from "../../../src/api/transport";

describe("api", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("getApiBaseUrl returns empty string if not set", () => {
    expect(getApiBaseUrl()).toBe("");
  });

  it("setApiBaseUrl sets the base URL correctly", () => {
    setApiBaseUrl("http://test.com/");
    expect(getApiBaseUrl()).toBe("http://test.com");
  });

  it("setApiBaseUrl removes the base URL if falsy", () => {
    setApiBaseUrl("http://test.com");
    setApiBaseUrl("");
    expect(getApiBaseUrl()).toBe("");
  });
});

describe("authenticated API URL routing", () => {
  it("blocks credential transmission to foreign origins", async () => {
    localStorage.clear();
    setCredentials("sensitive-token", true);
    globalThis.fetch = vi.fn();
    await expect(
      request("https://untrusted.example/api/v1/action"),
    ).rejects.toThrow("configured backend");
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
it("binary downloads reject stale sessions after reading the response body", async () => {
  const { getBlob } = await import("../../../src/api/transport");
  const { sessionRuntime } = await import("../../../src/app/sessionRuntime");
  let finish;
  globalThis.fetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    headers: new Headers(),
    blob: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  const promise = getBlob("/api/v1/download/test");
  const assertion = expect(promise).rejects.toMatchObject({
    name: "AbortError",
  });
  await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
  sessionRuntime.reset();
  finish(new Blob(["old account"]));
  await assertion;
});
it("binary requests normalize backend validation failures", async () => {
  const { getBlob } = await import("../../../src/api/transport");
  globalThis.fetch = vi.fn().mockResolvedValue({
    ok: false,
    status: 422,
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => ({
      detail: [{ loc: ["query", "file"], msg: "Required" }],
    }),
  });
  await expect(getBlob("/api/v1/download/test")).rejects.toMatchObject({
    category: "validation",
    message: "query.file: Required",
  });
});

it("downloads revoke object URLs even if clicking the link fails", async () => {
  const { downloadFile } = await import("../../../src/api/transport");
  globalThis.fetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    headers: new Headers(),
    blob: async () => new Blob(["data"]),
  });
  URL.createObjectURL = vi.fn(() => "blob:test");
  URL.revokeObjectURL = vi.fn();
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {
      throw new Error("click failed");
    });
  await expect(downloadFile("/api/v1/download/test")).rejects.toThrow(
    "click failed",
  );
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test");
  expect(document.querySelector('a[href="blob:test"]')).toBeNull();
  click.mockRestore();
});
it("bound session transport refuses later requests after logout before fetch", async () => {
  const { sessionRuntime } = await import("../../../src/app/sessionRuntime");
  const session = sessionRuntime.capture();
  sessionRuntime.reset();
  globalThis.fetch = vi.fn();
  await expect(
    request("/api/v1/settings/set", {
      method: "POST",
      body: { key: "name", value: "second step" },
      session,
    }),
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(fetch).not.toHaveBeenCalled();
});
it("serializes explicit JSON objects and scalar zero without losing the request body", async () => {
  globalThis.fetch = vi
    .fn()
    .mockResolvedValue(new Response(null, { status: 204 }));
  await request("/api/v1/example", {
    method: "POST",
    body: { value: 1 },
    headers: { "Content-Type": "application/json" },
  });
  expect(fetch.mock.calls[0][1].body).toBe('{"value":1}');
  await request("/api/v1/example", { method: "POST", body: 0 });
  expect(fetch.mock.calls[1][1].body).toBe("0");
});

it.each([400, 403, 404, 409, 422, 500])(
  "preserves the backend error envelope for HTTP %s",
  async (status) => {
    const error = {
      code: "validation_error",
      message: "Invalid request.",
      details: {
        errors: [{ location: ["body", "subpack_name"], code: "missing" }],
      },
    };
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({ error }),
    });
    await expect(
      request("/api/v1/server/Survival/addon/subpack"),
    ).rejects.toMatchObject({
      message: error.message,
      code: error.code,
      details: error.details,
      data: { error },
      status,
    });
  },
);

it("keeps embedded login and reauthentication cookie-only", async () => {
  const { callOperation } = await import("../../../src/api/operations");
  globalThis.fetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => ({ access_token: "renewed", token_type: "bearer" }),
  });
  await callOperation("login", {
    body: { username: "alice", password: "a&b", remember_me: true },
  });
  const [loginUrl, loginRequest] = fetch.mock.calls[0];
  expect(loginUrl).toBe("/api/v1/auth/token");
  expect(loginRequest.method).toBe("POST");
  expect(loginRequest.body.get("password")).toBe("a&b");
  expect(loginRequest.headers["Content-Type"]).toBe(
    "application/x-www-form-urlencoded",
  );
  setCredentials("current-token");
  await callOperation("reauthenticate", { query: { remember_me: false } });
  const [reauthUrl, reauthRequest] = fetch.mock.calls[1];
  expect(reauthUrl).toBe("/api/v1/auth/reauth?remember_me=false");
  expect(reauthRequest.body).toBeUndefined();
  expect(reauthRequest.headers.Authorization).toBeUndefined();
  expect(new Headers(reauthRequest.headers).get("X-BSM-Auth-Mode")).toBe(
    "cookie",
  );
});

it("encodes server parameters and preserves task tracking for generated backup calls", async () => {
  const { callOperation } = await import("../../../src/api/operations");
  const { operationCoordinator } =
    await import("../../../src/app/operationCoordinator");
  operationCoordinator.clear();
  globalThis.fetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 202,
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => ({ status: "accepted", task_id: "backup-123" }),
  });
  const body = { mode: "world" };
  await callOperation("create_server_snapshot", {
    path: { server_name: "my server/one" },
    body,
  });
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe("/api/v1/server/my%20server%2Fone/backups");
  expect(options.method).toBe("POST");
  expect(JSON.parse(options.body)).toEqual(body);
  expect(operationCoordinator.get("backup-123")).toMatchObject({
    serverName: "my server/one",
    kind: "create_server_snapshot",
    status: "pending",
  });
  operationCoordinator.clear();
});
it("does not register an old mutation task after the backend restarts", async () => {
  const { stateReconciler } = await import("../../../src/app/stateReconciler");
  const { operationCoordinator } =
    await import("../../../src/app/operationCoordinator");
  stateReconciler.clear();
  operationCoordinator.clear();
  stateReconciler.accept(["monitor"], { epoch: "first", revision: 100 });
  let finish;
  globalThis.fetch = vi.fn(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const { callOperation } = await import("../../../src/api/operations");
  const pending = callOperation("create_server_snapshot", {
    path: { server_name: "alpha" },
    body: { mode: "world" },
  });
  stateReconciler.accept(
    ["monitor"],
    { epoch: "next", revision: 1 },
    { ticket: stateReconciler.capture() },
  );
  finish({
    status: 200,
    ok: true,
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => ({ status: "accepted", task_id: "old-task" }),
  });
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  expect(operationCoordinator.get("old-task")).toBeNull();
  stateReconciler.clear();
});

it("retains committed operation details and warns before retrying", () => {
  const result = {
    committed: true,
    action: "change_password",
    resource: "account",
  };
  const error = new ApiError("Operation incomplete.", 500, {
    error: { code: "operation_incomplete", details: { result } },
  });
  expect(error.category).toBe("incomplete");
  expect(error.committed).toBe(true);
  expect(error.operationResult).toEqual(result);
  expect(error.message).toContain("change was saved");
});

it("classifies service outages separately from network failures", () => {
  const error = new ApiError("Service unavailable.", 503, {
    error: { code: "unavailable", details: {} },
  });
  expect(error.category).toBe("unavailable");
  expect(error.code).toBe("unavailable");
});

it("omits cookies on configured connections even on the same origin", async () => {
  localStorage.clear();
  sessionStorage.clear();
  setApiBaseUrl(window.location.origin);
  globalThis.fetch = vi.fn().mockResolvedValue(Response.json({}));
  await request("/api/v1/account", { credentials: "include" });
  expect(fetch.mock.calls[0][1].credentials).toBe("omit");
  setApiBaseUrl("");
});

it("accepts caller-captured sessions while retaining authentication mode checks", async () => {
  const { sessionRuntime } = await import("../../../src/app/sessionRuntime");
  globalThis.fetch = vi.fn().mockResolvedValue(Response.json({}));
  await request("/api/v1/account", { session: sessionRuntime.capture() });
  expect(fetch).toHaveBeenCalledOnce();
});

it("publishes policy revision changes after the response has been delivered", async () => {
  const { sessionRuntime } = await import("../../../src/app/sessionRuntime");
  sessionRuntime.reset();
  let received;
  const changed = vi.fn(() => expect(received).toEqual({ value: 2 }));
  window.addEventListener("bsm:access-changed", changed);
  try {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json(
          { value: 1 },
          { headers: { "X-BSM-Policy-Revision": "first" } },
        ),
      )
      .mockResolvedValueOnce(
        Response.json(
          { value: 2 },
          { headers: { "X-BSM-Policy-Revision": "second" } },
        ),
      );
    await request("/api/v1/example");
    received = await request("/api/v1/example");
    await vi.waitFor(() => expect(changed).toHaveBeenCalledOnce());
  } finally {
    window.removeEventListener("bsm:access-changed", changed);
  }
});

it("adds a session-bound CSRF header only to embedded cookie requests", async () => {
  localStorage.clear();
  sessionStorage.clear();
  globalThis.fetch = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ id: 1 }), {
        status: 200,
        headers: {
          "content-type": "application/json",
          "X-BSM-CSRF-Token": "proof-for-cookie-session",
        },
      }),
    )
    .mockImplementation(
      async () =>
        new Response(JSON.stringify({ status: "success" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
  await request("/api/v1/account");
  await request("/api/v1/account/theme", {
    method: "POST",
    body: { theme: "default" },
  });
  expect(new Headers(fetch.mock.calls[1][1].headers).get("X-CSRF-Token")).toBe(
    "proof-for-cookie-session",
  );
  expect(fetch.mock.calls[1][1].headers.Authorization).toBeUndefined();
  setApiBaseUrl("https://remote.example");
  setCredentials("explicit-bearer");
  await request("/api/v1/account/theme", {
    method: "POST",
    body: { theme: "default" },
  });
  expect(fetch.mock.calls[2][1].headers.Authorization).toBe(
    "Bearer explicit-bearer",
  );
  expect(
    new Headers(fetch.mock.calls[2][1].headers).get("X-CSRF-Token"),
  ).toBeNull();
});

it.each([true, false])(
  "only requests step-up for an explicit recent-auth challenge (%s)",
  async (required) => {
    setApiBaseUrl("");
    setCredentials("test-session-token", false);
    const prompt = vi.fn();
    window.addEventListener("bsm:security-verification-required", prompt);
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          detail: required
            ? "Verify your password and second factor to continue"
            : "Permission denied",
        }),
        {
          status: 403,
          headers: {
            "Content-Type": "application/json",
            ...(required ? { "X-BSM-Recent-Auth": "required" } : {}),
          },
        },
      ),
    );
    try {
      await expect(
        request("/api/v1/account/security/mfa/enroll", { method: "POST" }),
      ).rejects.toMatchObject({ status: 403 });
      expect(prompt).toHaveBeenCalledTimes(required ? 1 : 0);
    } finally {
      window.removeEventListener("bsm:security-verification-required", prompt);
    }
  },
);

it("continues the original sensitive action once after verification with refreshed CSRF headers", async () => {
  setApiBaseUrl("");
  setCredentials("session", false);
  const challenge = new Response(
    JSON.stringify({ detail: "Verify identity" }),
    {
      status: 403,
      headers: {
        "Content-Type": "application/json",
        "X-BSM-Recent-Auth": "required",
      },
    },
  );
  globalThis.fetch = vi
    .fn()
    .mockResolvedValueOnce(challenge)
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ verified_until: 999 }), {
        headers: {
          "Content-Type": "application/json",
          "X-BSM-CSRF-Token": "fresh-proof",
        },
      }),
    )
    .mockResolvedValueOnce(Response.json({ recovery_codes: ["new-code"] }));
  let pending;
  const prompt = (event) => {
    event.preventDefault();
    pending = event.detail;
  };
  window.addEventListener("bsm:security-verification-required", prompt);
  try {
    const body = { otp: "123456" };
    const result = request("/api/v1/account/security/recovery-codes", {
      method: "POST",
      body,
    });
    await vi.waitFor(() => expect(pending).toBeDefined());
    expect(fetch).toHaveBeenCalledTimes(1);
    await request("/api/v1/account/security/verify", {
      method: "POST",
      body: { password: "proof" },
    });
    pending.resume();
    await expect(result).resolves.toEqual({ recovery_codes: ["new-code"] });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch.mock.calls[2][0]).toBe(fetch.mock.calls[0][0]);
    expect(fetch.mock.calls[2][1].body).toBe(fetch.mock.calls[0][1].body);
    expect(
      new Headers(fetch.mock.calls[2][1].headers).get("X-CSRF-Token"),
    ).toBe("fresh-proof");
  } finally {
    window.removeEventListener("bsm:security-verification-required", prompt);
  }
});

it.each(["dismiss", "abort", "logout", "backend"])(
  "does not continue a challenged action after %s",
  async (reason) => {
    const { sessionRuntime } = await import("../../../src/app/sessionRuntime");
    setApiBaseUrl("");
    setCredentials("session", false);
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: "Verify" }), {
        status: 403,
        headers: {
          "Content-Type": "application/json",
          "X-BSM-Recent-Auth": "required",
        },
      }),
    );
    let pending;
    const prompt = (event) => {
      event.preventDefault();
      pending = event.detail;
    };
    const controller = new AbortController();
    window.addEventListener("bsm:security-verification-required", prompt);
    try {
      const result = request("/api/v1/sensitive", {
        method: "DELETE",
        signal: controller.signal,
      });
      const rejected = expect(result).rejects.toMatchObject({
        name: "AbortError",
      });
      await vi.waitFor(() => expect(pending).toBeDefined());
      if (reason === "dismiss") pending.cancel();
      if (reason === "abort") controller.abort();
      if (reason === "logout") sessionRuntime.reset();
      if (reason === "backend") setApiBaseUrl("https://other.example");
      pending.resume();
      await rejected;
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener("bsm:security-verification-required", prompt);
      setApiBaseUrl("");
    }
  },
);

it("does not loop verification when the retried action is challenged again", async () => {
  setApiBaseUrl("");
  setCredentials("session", false);
  globalThis.fetch = vi.fn().mockImplementation(
    async () =>
      new Response(JSON.stringify({ detail: "Verify" }), {
        status: 403,
        headers: {
          "Content-Type": "application/json",
          "X-BSM-Recent-Auth": "required",
        },
      }),
  );
  const prompt = vi.fn((event) => {
    event.preventDefault();
    event.detail.resume();
  });
  window.addEventListener("bsm:security-verification-required", prompt);
  try {
    await expect(
      request("/api/v1/sensitive", { method: "POST" }),
    ).rejects.toMatchObject({ status: 403 });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(prompt).toHaveBeenCalledTimes(1);
  } finally {
    window.removeEventListener("bsm:security-verification-required", prompt);
  }
});

it("clears cached CSRF tokens when the session runtime resets", async () => {
  const { sessionRuntime } = await import("../../../src/app/sessionRuntime");
  setApiBaseUrl("");
  localStorage.clear();
  sessionStorage.clear();
  globalThis.fetch = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ id: 1 }), {
        status: 200,
        headers: {
          "content-type": "application/json",
          "X-BSM-CSRF-Token": "session-one-csrf",
        },
      }),
    )
    .mockImplementation(
      async () =>
        new Response(JSON.stringify({ status: "success" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
  await request("/api/v1/account");
  sessionRuntime.reset();
  await request("/api/v1/account/theme", {
    method: "POST",
    body: { theme: "default" },
  });
  expect(
    new Headers(fetch.mock.calls[1][1].headers).get("X-CSRF-Token"),
  ).toBeNull();
});
