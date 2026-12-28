import { runtimeOperations, operationAccess } from "../../app/permissions";
import {
  readTrustedDevice,
  rememberTrustedDevice,
  forgetTrustedDevice,
} from "../../app/trustedDevices";
import { getPasskeyAssertion } from "../../app/passkeys";
import { authenticateIntegrationToken } from "./tokenAuthentication";
import { connectionFailure } from "./probe";
import { sessionSettings } from "../../app/browserStorage";
import { createSharedSocketManager } from "../../app/sharedSocketManager";
import { validateBackendUrl } from "../../app/backendUrl";
import { QueryClient } from "@tanstack/react-query";
import { createApplicationRuntime } from "@bedrock-server-manager/runtime";
import { createApiClient } from "@bedrock-server-manager/api-client";
import { createHttpTransport } from "@bedrock-server-manager/api-client/transport";
import { createUrlResolver } from "@bedrock-server-manager/api-client/urls";
import { browserPlatform } from "../../app/browserPlatform";
import { coreEventTopics } from "../../app/coreEvents";
import {
  readInstanceToken,
  writeInstanceToken,
} from "../../app/instanceProfiles";
import { randomId } from "../../utils/randomId";

/** A fixed backend, credential, cache, session generation and socket per saved instance. */
export function createInstanceConnection(
  profile,
  {
    onChange = () => {},
    fetch: fetcher,
    platform = browserPlatform,
    readToken = readInstanceToken,
    writeToken = writeInstanceToken,
  } = {},
) {
  const token = readToken(profile.url);
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const resolveUrl = createUrlResolver(profile.url);
  const wsUrl = new URL(resolveUrl("/api/v1/ws"));
  wsUrl.protocol = wsUrl.protocol === "https:" ? "wss:" : "ws:";
  let client;
  const runtime = createApplicationRuntime({
    queryClient: cache,
    getBackendIdentity: () => profile.url,
    callOperation: (...args) => client.callOperation(...args),
    resolveWebSocketUrl: () => wsUrl.href,
    platform: { ...platform, getToken: () => token, connected: () => {} },
  });
  const transport = createHttpTransport({
    resolveApiUrl: resolveUrl,
    getToken: () => token,
    fetch: fetcher,
    captureSession: () => runtime.sessionRuntime.capture(),
  });
  client = createApiClient({
    request: (url, options) =>
      transport.request(url, { ...options, credentials: "omit" }),
  });
  let state = {
    url: profile.url,
    status: profile.paused ? "paused" : token ? "connecting" : "signed-out",
    user: null,
    info: null,
    servers: [],
    socket: "disconnected",
    error: null,
    updatedAt: null,
    pending: null,
    operations: [],
    nextRefreshAt: null,
    retryCount: 0,
  };
  let disposed = false,
    inFlight = null,
    refreshAgain = false,
    pollTimer,
    eventTimer,
    socket,
    stopSocket,
    historyKey = null,
    retryCount = 0,
    sendingId = null;
  const publish = (patch) => {
    if (!disposed) {
      state = { ...state, ...patch };
      onChange(state);
    }
  };
  const queueRefresh = () => {
    if (
      disposed ||
      profile.paused ||
      eventTimer ||
      !platform.isVisible() ||
      !platform.isOnline()
    )
      return;
    eventTimer = setTimeout(() => {
      eventTimer = null;
      void refresh(true);
    }, 250);
  };
  function connectSocket(user) {
    if (socket || disposed || profile.paused) return;
    const callbacks = {
      onState: (value) => {
        publish({ socket: value.connectionState });
        if (state.status === "online") scheduleRefresh();
      },
      onMessage: (message, ticket) => {
        runtime.reconcileSocketMessage(message, ticket);
        if (message.type === "event" || message.type === "task_update")
          queueRefresh();
      },
    };
    socket =
      platform === browserPlatform
        ? createSharedSocketManager({
            createManager: runtime.createWebSocketManager,
            runtime,
            ...callbacks,
          })
        : runtime.createWebSocketManager(callbacks);
    coreEventTopics.forEach(socket.subscribe);
    for (const operation of runtime.operationCoordinator
      .list()
      .filter((value) => !value.terminal && !value.uncertain)) {
      const topic = `task:${operation.id}`;
      socket.subscribe(topic);
      taskTopics.add(topic);
    }
    stopSocket = socket.start(
      JSON.stringify([profile.url, String(user.id ?? user.username)]),
    );
  }
  function teardownConnection() {
    clearTimeout(pollTimer);
    pollTimer = null;
    clearTimeout(eventTimer);
    eventTimer = null;
    taskTopics.clear();
    stopSocket?.();
    stopSocket = null;
    socket = null;
    cache.clear();
  }
  async function load() {
    const previousPolicyRevision = state.user?.policy_revision;
    try {
      validateBackendUrl(profile.url);
      if (!state.apiCompatibility?.compatible) {
        const versionCheck = await client.negotiateApiVersion();
        if (disposed) return;
        publish({ apiCompatibility: versionCheck });
        if (!versionCheck.compatible) {
          teardownConnection();
          publish({
            status: "error",
            socket: "disconnected",
            servers: [],
            nextRefreshAt: null,
            error:
              versionCheck.reason || "Backend API version is incompatible.",
          });
          return;
        }
      }
      const user = await client.callOperation("get_account");
      if (!user?.username && user?.id == null)
        throw new Error("Invalid account response from this instance.");
      if (disposed) return;
      publish({ user });
      if (user.mfa_enrollment_required) {
        teardownConnection();
        publish({
          status: "enrollment-required",
          socket: "disconnected",
          servers: [],
          nextRefreshAt: null,
          error:
            "MFA enrollment is required. Open this instance workspace to set up your authenticator.",
        });
        return;
      }
      if (!historyKey) {
        historyKey = `bsm.instance-tasks.v1:${JSON.stringify([profile.url, String(user.id ?? user.username)])}`;
        try {
          const saved = JSON.parse(sessionSettings.getItem(historyKey) ?? "[]");
          if (Array.isArray(saved))
            for (const operation of saved.slice(-100)) {
              if (
                typeof operation?.id === "string" &&
                typeof operation.kind === "string" &&
                typeof operation.status === "string"
              )
                runtime.operationCoordinator.register(operation);
            }
        } catch {
          /* Invalid history must not block connection. */
        }
      }
      let accessOperations;
      try {
        accessOperations =
          state.accessOperations &&
          user.policy_revision &&
          user.policy_revision === previousPolicyRevision
            ? state.accessOperations
            : runtimeOperations(
                await transport.request("/api/v1/openapi.json", {
                  method: "GET",
                  credentials: "omit",
                }),
              );
      } catch (error) {
        publish({ accessOperations: null });
        throw error;
      }
      const allowed = (id) =>
        ["allowed", "conditional"].includes(
          operationAccess(accessOperations, id, { user }).state,
        );
      const results = await Promise.allSettled([
        allowed("list_servers")
          ? client.callOperation("list_servers")
          : Promise.resolve({ servers: [] }),
        client.callOperation("get_system_info"),
        user.server_access === "assigned" && allowed("list_access_servers")
          ? client.callOperation("list_access_servers")
          : Promise.resolve([]),
        client.callOperation("get_access_policy"),
      ]);
      if (disposed) return;
      const fleet = results[0];
      if (fleet.status === "rejected") throw fleet.reason;
      if (!Array.isArray(fleet.value?.servers))
        throw new Error("Invalid server list from this instance.");
      if (
        !fleet.value.servers.every(
          (server) =>
            typeof server?.name === "string" &&
            server.name &&
            (server.status == null || typeof server.status === "string"),
        )
      )
        throw new Error("Invalid server data from this instance.");
      for (const operation of runtime.operationCoordinator
        .list()
        .filter((value) => !value.terminal)) {
        if (operation.id === sendingId) continue;
        if (operation.uncertain) {
          const server = fleet.value.servers.find(
            (value) => value.name === operation.serverName,
          );
          const expected =
            operation.kind === "start_server"
              ? "running"
              : operation.kind === "stop_server"
                ? "stopped"
                : null;
          if (expected && String(server?.status).toLowerCase() === expected)
            runtime.operationCoordinator.register({
              ...operation,
              status: "completed",
              terminal: true,
              uncertain: false,
              confirmedByState: true,
            });
          continue;
        }
        try {
          const ticket = runtime.stateReconciler.capture();
          const result = await client.callOperation("get_task_status", {
            path: { task_id: operation.id },
          });
          if (disposed) return;
          const task = result.task ?? result;
          if (!task || typeof task.status !== "string")
            throw new Error("Invalid task status response from this instance.");
          runtime.reconcileTaskResponse({ ...task, id: operation.id }, ticket);
        } catch (error) {
          if (error.status === 404 || error.status === 403)
            runtime.operationCoordinator.markUnavailable(operation.id, {
              message:
                error.status === 403
                  ? "Task status is not permitted for this credential."
                  : "Task no longer available. Open the workspace to investigate.",
            });
          else throw error;
        }
      }
      cache.setQueryData(["servers"], fleet.value.servers);
      publish({
        status: "online",
        user,
        accessOperations,
        accessPolicy:
          results[3].status === "fulfilled" ? results[3].value : null,
        serverAccess:
          results[2].status === "fulfilled" && Array.isArray(results[2].value)
            ? results[2].value
            : [],
        servers: fleet.value.servers,
        info: results[1].status === "fulfilled" ? results[1].value : null,
        updatedAt: new Date().toISOString(),
        error: null,
      });
      retryCount = 0;
      connectSocket(user);
      scheduleRefresh();
    } catch (error) {
      if (disposed || error.name === "AbortError") return;
      const unauthorized = error.status === 401;
      const forbidden = error.status === 403;
      if (unauthorized || forbidden) {
        teardownConnection();
      }
      retryCount++;
      publish({
        retryCount,
        nextRefreshAt: null,
        ...(unauthorized || forbidden ? { socket: "disconnected" } : {}),
        status: unauthorized
          ? "signed-out"
          : forbidden
            ? "forbidden"
            : "offline",
        error: connectionError(error),
        ...(unauthorized ? { user: null, servers: [], updatedAt: null } : {}),
      });
      if (!unauthorized && !forbidden) scheduleRefresh();
    }
  }
  function connectionError(error) {
    return connectionFailure(error, profile.url);
  }
  function scheduleRefresh() {
    clearTimeout(pollTimer);
    pollTimer = null;
    if (
      disposed ||
      profile.paused ||
      !token ||
      ["signed-out", "forbidden"].includes(state.status)
    )
      return;
    const delay =
      state.status !== "online"
        ? Math.min(
            120000,
            15000 * 2 ** Math.min(Math.max(0, retryCount - 1), 3),
          )
        : state.pending
          ? 5000
          : state.socket === "connected"
            ? 60000
            : 15000;
    publish({
      nextRefreshAt: new Date(Date.now() + delay).toISOString(),
      retryCount,
    });
    pollTimer = setTimeout(() => {
      pollTimer = null;
      if (platform.isVisible() && platform.isOnline()) void refresh();
      else scheduleRefresh();
    }, delay);
  }
  function refresh(fresh = false) {
    if (disposed || profile.paused || !token) return Promise.resolve();
    if (inFlight) {
      if (fresh) refreshAgain = true;
      return inFlight;
    }
    inFlight = (async () => {
      do {
        refreshAgain = false;
        await load();
      } while (refreshAgain && !disposed);
    })().finally(() => {
      inFlight = null;
    });
    return inFlight;
  }
  const taskTopics = new Set();
  const stopOperations = runtime.operationCoordinator.subscribe(
    (operations) => {
      if (disposed || operations.length === 0) return;
      operations = operations.filter((operation) => !operation.supersededBy);
      const active = operations.filter((operation) => !operation.terminal);
      for (const operation of active.filter((value) => !value.uncertain)) {
        const topic = `task:${operation.id}`;
        if (socket && !taskTopics.has(topic)) {
          socket.subscribe(topic);
          taskTopics.add(topic);
        }
      }
      for (const topic of taskTopics) {
        if (
          !active.some(
            (operation) =>
              !operation.uncertain && `task:${operation.id}` === topic,
          )
        ) {
          socket?.unsubscribe(topic);
          taskTopics.delete(topic);
        }
      }
      if (
        operations.some(
          (operation) =>
            operation.terminal &&
            !state.operations.some(
              (previous) => previous.id === operation.id && previous.terminal,
            ),
        )
      )
        queueRefresh();
      if (historyKey)
        sessionSettings.setItem(
          historyKey,
          JSON.stringify(
            operations
              .slice(-100)
              .map(
                ({
                  id,
                  kind,
                  serverName,
                  status,
                  createdAt,
                  updatedAt,
                  uncertain,
                  acknowledged,
                  confirmedByState,
                }) => ({
                  id,
                  kind,
                  serverName,
                  status: uncertain ? "unknown" : status,
                  createdAt,
                  updatedAt,
                  ...(uncertain ? { uncertain: true } : {}),
                  ...(acknowledged ? { acknowledged: true } : {}),
                  ...(confirmedByState ? { confirmedByState: true } : {}),
                }),
              ),
          ),
        );
      publish({
        operations: operations.slice(-100),
        pending: active[0]?.serverName ?? null,
      });
    },
  );
  const wake = () => {
    if (
      ["signed-out", "forbidden", "enrollment-required"].includes(state.status)
    )
      return;
    if (platform.isVisible() && platform.isOnline()) void refresh(true);
  };
  let started = false;
  const loginClient = createApiClient({
    request: (url, options) => {
      const publicTransport = createHttpTransport({
        resolveApiUrl: resolveUrl,
        fetch: fetcher,
        captureSession: () => runtime.sessionRuntime.capture(),
      });
      let mfaRequired = false;
      let passkeyRequired = false;
      return publicTransport
        .request(url, {
          ...options,
          credentials: "omit",
          onResponseMetadata: (metadata) => {
            mfaRequired = metadata.headers["x-bsm-mfa"] === "required";
            passkeyRequired = metadata.headers["x-bsm-mfa"] === "passkey";
          },
        })
        .catch((error) => {
          if (error.status === 401 && mfaRequired) error.mfaRequired = true;
          if (error.status === 401 && passkeyRequired)
            error.passkeyRequired = true;
          throw error;
        });
    },
  });
  return {
    getSnapshot: () => state,
    async start() {
      if (disposed || started || profile.paused) return;
      started = true;
      platform.addEventListener("visibilitychange", wake);
      platform.addEventListener("online", wake);
      await refresh();
    },
    refresh,
    async login(
      username,
      password,
      remember = false,
      otp = "",
      signal,
      rememberDevice = false,
    ) {
      if (profile.paused || disposed)
        throw new Error("Resume this connection before signing in.");
      const body = new URLSearchParams({
        username,
        password,
        grant_type: "password",
        remember_me: String(remember),
      });
      if (otp) body.set("otp", otp);
      if (rememberDevice) body.set("remember_device", "true");
      const device = readTrustedDevice(username, profile.url);
      if (device) body.set("trusted_device_token", device);
      let result;
      try {
        result = await loginClient.callOperation("login", { body, signal });
      } catch (error) {
        if (error.name === "AbortError") throw error;
        if (error.mfaRequired || error.passkeyRequired) {
          if (device) forgetTrustedDevice(username, profile.url);
          throw error;
        }
        throw new Error(connectionError(error), { cause: error });
      }
      if (disposed)
        throw new DOMException("Instance session changed", "AbortError");
      if (typeof result?.access_token !== "string" || !result.access_token)
        throw new Error("This instance did not return an access token.");
      if (rememberDevice) rememberTrustedDevice(username, result, profile.url);
      writeToken(profile.url, result.access_token, remember);
    },
    async loginWithToken(candidate, remember = false, signal) {
      if (profile.paused || disposed)
        throw new Error("Resume this connection before signing in.");
      const result = await authenticateIntegrationToken(
        profile.url,
        candidate,
        { signal, fetch: fetcher },
      );
      if (disposed || signal?.aborted)
        throw new DOMException("Instance session changed", "AbortError");
      writeToken(profile.url, result.token, remember);
      return result.account;
    },
    async loginWithPasskey(username = "", remember = false, signal) {
      if (profile.paused || disposed)
        throw new Error("Resume this connection before signing in.");
      const trimmedUsername = username.trim() || null;
      let options;
      try {
        options = await loginClient.callOperation("begin_passkey_login", {
          body: { username: trimmedUsername },
          signal,
        });
      } catch (error) {
        if (error.name === "AbortError") throw error;
        throw new Error(connectionError(error), { cause: error });
      }
      if (disposed || signal?.aborted)
        throw new DOMException("Instance session changed", "AbortError");
      const credential = await getPasskeyAssertion(options.public_key, signal);
      if (disposed || signal?.aborted)
        throw new DOMException("Instance session changed", "AbortError");
      let result;
      try {
        result = await loginClient.callOperation("complete_passkey_login", {
          body: {
            challenge_id: options.challenge_id,
            credential,
            remember_me: remember,
          },
          signal,
        });
      } catch (error) {
        if (error.name === "AbortError") throw error;
        throw new Error(connectionError(error), { cause: error });
      }
      if (disposed)
        throw new DOMException("Instance session changed", "AbortError");
      if (typeof result?.access_token !== "string" || !result.access_token)
        throw new Error("This instance did not return an access token.");
      writeToken(profile.url, result.access_token, remember);
    },
    async logout() {
      try {
        if (token && !token.startsWith("bsm_it_"))
          await client.callOperation("logout");
      } finally {
        if (!disposed) writeToken(profile.url, null);
      }
    },
    /** @param {string} serverName @param {"start_server" | "stop_server" | "restart_server"} action */
    async action(serverName, action) {
      if (disposed || state.status !== "online" || !state.user)
        throw new Error("Reconnect to this instance before making changes.");
      if (state.pending)
        throw new Error("Another action is already running on this instance.");
      if (!["start_server", "stop_server", "restart_server"].includes(action))
        throw new Error("Unsupported instance action.");
      if (!state.servers.some((server) => server.name === serverName))
        throw new Error("This server is not in the instance's current fleet.");
      if (
        !["allowed", "conditional"].includes(
          operationAccess(state.accessOperations, action, {
            user: state.user,
            policy: state.accessPolicy,
            resources: state.serverAccess,
            serverName,
          }).state,
        )
      )
        throw new Error(
          "This operation is unavailable for the current instance credential.",
        );
      // Persist before dispatch: disposal can abort the response after the server
      // has accepted the write. A new owner must recover it as unknown.
      sendingId = `request:${randomId()}`;
      const intent = runtime.operationCoordinator.register({
        id: sendingId,
        kind: action,
        serverName,
        status: "pending",
        uncertain: true,
        sending: true,
      });
      try {
        const result = await client.callOperation(action, {
          path: { server_name: serverName },
        });
        if (disposed)
          throw new DOMException("Instance session changed", "AbortError");
        if (result?.task_id != null) {
          if (typeof result.task_id !== "string" || !result.task_id.trim())
            throw new Error("Invalid task ID in action response.");
          runtime.operationCoordinator.register({
            id: result.task_id,
            kind: action,
            serverName,
          });
          runtime.operationCoordinator.register({
            ...intent,
            status: "cancelled",
            terminal: true,
            uncertain: false,
            sending: false,
            supersededBy: result.task_id,
          });
        } else {
          runtime.operationCoordinator.register({
            ...intent,
            terminal: true,
            uncertain: false,
            sending: false,
            kind: action,
            serverName,
            status: ["error", "failed", "partial"].includes(result?.status)
              ? "failed"
              : "completed",
          });
        }
        sendingId = null;
        await refresh(true);
        if (["error", "failed", "partial"].includes(result?.status))
          throw new Error(
            result.message ??
              "The operation did not fully complete. Refresh before retrying.",
          );
        return result;
      } catch (error) {
        if (
          !disposed &&
          (error.status === 0 ||
            error.status >= 500 ||
            error.committed ||
            /Invalid task ID/.test(error.message) ||
            ["TimeoutError", "AbortError"].includes(error.name))
        ) {
          sendingId = null;
          const uncertain = runtime.operationCoordinator.register({
            ...intent,
            status: "unknown",
            uncertain: true,
            sending: false,
          });
          await refresh(true);
          if (runtime.operationCoordinator.get(uncertain.id)?.terminal)
            return {
              status: "success",
              message:
                "The response was lost; a fresh read confirmed the requested server state.",
            };
          throw new Error(
            `The outcome of ${action.replaceAll("_", " ")} on ${serverName} is unknown because the response was lost. Check the server state before retrying. No automatic retry was sent.`,
            { cause: error },
          );
        }
        if (!disposed && !runtime.operationCoordinator.get(intent.id)?.terminal)
          runtime.operationCoordinator.register({
            ...intent,
            status: "failed",
            terminal: true,
            uncertain: false,
            sending: false,
          });
        throw error;
      } finally {
        if (sendingId === intent.id) sendingId = null;
        publish({
          pending:
            runtime.operationCoordinator
              .list()
              .find((operation) => !operation.terminal)?.serverName ?? null,
        });
      }
    },
    acknowledgeUncertain(id) {
      const operation = runtime.operationCoordinator.get(id);
      if (!operation?.uncertain || operation.sending)
        throw new Error(
          "Only an unresolved response can be acknowledged after the request has finished.",
        );
      runtime.operationCoordinator.register({
        ...operation,
        status: "cancelled",
        terminal: true,
        uncertain: false,
        acknowledged: true,
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      clearTimeout(pollTimer);
      clearTimeout(eventTimer);
      platform.removeEventListener("visibilitychange", wake);
      platform.removeEventListener("online", wake);
      stopSocket?.();
      stopOperations();
      runtime.dispose();
      cache.clear();
    },
  };
}
