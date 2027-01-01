import { accessSchema, accessUser } from "../../support/accessFixtures";
vi.mock("../../../src/api/access", () => ({
  loadAccessSchema: vi.fn(async () => accessSchema),
}));
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RuntimeControlPanel from "../../../src/components/RuntimeControlPanel";
import { DialogProvider } from "../../../src/contexts/DialogContext";
import { ToastProvider } from "../../../src/contexts/ToastContext";

const state = vi.hoisted(() => ({
  user: null,
  runtimeResponse: null,
  runtimeError: null,
  restartResponse: null,
  restartError: null,
  shutdownResponse: null,
  healthSequence: [],
  reconnect: vi.fn(),
  calls: [],
}));

vi.mock("../../../src/contexts/AuthContext", () => ({
  useAuth: () => ({ user: state.user, sessionGeneration: 0 }),
}));

vi.mock("../../../src/contexts/WebSocketContext", () => ({
  useWebSocket: () => ({
    isConnected: true,
    isFallback: false,
    connectionState: "connected",
    subscribe: vi.fn(),
    unsubscribe: vi.fn(),
    reconnect: state.reconnect,
  }),
}));

vi.mock("../../../src/api/operations", () => ({
  callOperation: vi.fn(async (id, options) => {
    state.calls.push([id, options]);
    if (id === "get_access_policy") return { server_permissions: [] };
    if (id === "get_web_runtime") {
      if (state.runtimeError) throw state.runtimeError;
      return state.runtimeResponse;
    }
    if (id === "restart_web_runtime") {
      if (state.restartError) throw state.restartError;
      return state.restartResponse;
    }
    if (id === "shutdown_web_runtime") {
      return state.shutdownResponse;
    }
    if (id === "get_application_health") {
      const next = state.healthSequence.shift();
      if (next instanceof Error) throw next;
      return next;
    }
    return {};
  }),
}));

function makeRuntime(overrides = {}) {
  return {
    instance_id: "gen-1",
    pid: 12345,
    phase: "ready",
    hosting_mode: "detached",
    debug: false,
    reload_enabled: false,
    restart_supported: true,
    shutdown_requested: false,
    shutdown_reason: null,
    restart_requested: false,
    restart_reason: null,
    ...overrides,
  };
}

function mountPanel(props = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(client, "invalidateQueries");
  const view = render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <DialogProvider>
          <RuntimeControlPanel
            pollIntervalMs={10}
            pollTimeoutMs={500}
            {...props}
          />
        </DialogProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { ...view, client, invalidateSpy };
}

describe("RuntimeControlPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.user = accessUser("admin", { username: "admin" });
    state.runtimeResponse = makeRuntime();
    state.runtimeError = null;
    state.restartResponse = makeRuntime({
      phase: "stopping",
      restart_requested: true,
      restart_reason: "administrator",
    });
    state.restartError = null;
    state.shutdownResponse = makeRuntime({
      phase: "stopping",
      shutdown_requested: true,
      shutdown_reason: "administrator",
    });
    state.healthSequence = [];
    state.calls = [];
  });

  it("displays hosting configuration and lifecycle controls for administrators", async () => {
    state.runtimeResponse = makeRuntime({
      hosting_mode: "windows_service",
      debug: true,
      reload_enabled: false,
      restart_supported: true,
    });
    mountPanel();

    expect(await screen.findByText("Windows service")).toBeInTheDocument();
    expect(screen.getByText("Enabled")).toBeInTheDocument();
    expect(screen.getByText("Disabled")).toBeInTheDocument();
    expect(screen.getByText("Supported")).toBeInTheDocument();
    expect(screen.getByText("12345")).toBeInTheDocument();
    expect(screen.getByText("gen-1")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Restart web runtime" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Shut down web runtime" }),
    ).toBeEnabled();
  });

  it("hides completely when the user lacks runtime:read", async () => {
    state.user = accessUser("user", { username: "viewer" });
    mountPanel();
    await waitFor(() => {
      expect(
        screen.queryByRole("heading", { name: "Application runtime" }),
      ).not.toBeInTheDocument();
    });
    expect(state.calls.some(([id]) => id === "get_web_runtime")).toBe(false);
  });

  it("gates restart button by runtime:restart permission and restart_supported", async () => {
    state.runtimeResponse = makeRuntime({
      hosting_mode: "direct",
      reload_enabled: true,
      restart_supported: false,
    });
    mountPanel();

    const restartBtn = await screen.findByRole("button", {
      name: "Restart web runtime",
    });
    expect(restartBtn).toBeDisabled();
    expect(
      screen.getByText(
        /In-process restart is disabled while auto-reload mode is active/i,
      ),
    ).toBeInTheDocument();
  });

  it("omits restart button when user lacks runtime:restart", async () => {
    state.user = {
      role: "admin",
      username: "limited",
      permissions: ["runtime:read", "runtime:shutdown"],
      server_access: "all",
    };
    mountPanel();

    expect(await screen.findByText("Detached")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Restart web runtime" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Shut down web runtime" }),
    ).toBeEnabled();
  });

  it("shows unavailable notice on HTTP 503 unmanaged ASGI host", async () => {
    const error = new Error("Service unavailable");
    error.status = 503;
    state.runtimeError = error;
    mountPanel();

    expect(
      await screen.findByText(
        "Runtime lifecycle control is unavailable for this ASGI host.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Restart web runtime" }),
    ).not.toBeInTheDocument();
  });

  it("restarts, polls health until a new healthy instance_id arrives, reconnects websockets, and refreshes data", async () => {
    state.healthSequence = [
      new Error("Network error"),
      {
        instance_id: "gen-1",
        ready: false,
        lifecycle: "stopping",
        health: "degraded",
      },
      {
        instance_id: "gen-2",
        ready: true,
        lifecycle: "ready",
        health: "healthy",
      },
    ];

    const { invalidateSpy } = mountPanel();
    const restartBtn = await screen.findByRole("button", {
      name: "Restart web runtime",
    });
    fireEvent.click(restartBtn);

    const confirmBtn = await screen.findByRole("button", {
      name: "Restart runtime",
    });
    state.runtimeResponse = makeRuntime({ instance_id: "gen-2" });
    fireEvent.click(confirmBtn);

    const panel = screen.getByRole("region", { name: "Application runtime" });
    await waitFor(() => {
      expect(
        within(panel).getByText("Web runtime restarted and reconnected."),
      ).toBeInTheDocument();
    });

    expect(state.calls.some(([id]) => id === "restart_web_runtime")).toBe(true);
    expect(
      state.calls.filter(([id]) => id === "get_application_health").length,
    ).toBe(3);
    expect(state.reconnect).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalled();
    expect(await screen.findByText("gen-2")).toBeInTheDocument();
  });

  it("reports restart rejection errors cleanly", async () => {
    state.restartError = new Error(
      "Web runtime restart limit reached; retry after 45s",
    );
    mountPanel();

    fireEvent.click(
      await screen.findByRole("button", { name: "Restart web runtime" }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Restart runtime" }),
    );

    const panel = screen.getByRole("region", { name: "Application runtime" });
    expect(
      await within(panel).findByText(
        "Web runtime restart limit reached; retry after 45s",
      ),
    ).toBeInTheDocument();
    expect(state.reconnect).not.toHaveBeenCalled();
  });

  it("reports shutdown acceptance after danger confirmation", async () => {
    mountPanel();

    fireEvent.click(
      await screen.findByRole("button", { name: "Shut down web runtime" }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Shut down" }));

    expect(
      await screen.findByText(
        "Shutdown accepted. The web runtime is draining requests and stopping.",
      ),
    ).toBeInTheDocument();
    expect(state.calls.some(([id]) => id === "shutdown_web_runtime")).toBe(
      true,
    );
  });
});
