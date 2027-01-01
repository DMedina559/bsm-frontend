import { application } from "../../../src/app/application";
import { callOperation } from "../../../src/api/operations";
import { operationCoordinator } from "../../../src/app/operationCoordinator";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "../../../src/app/queryClient";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from "@testing-library/react";
import ServerInstall from "../../../src/pages/ServerInstall";
import { vi, describe, it, expect, beforeEach } from "vitest";
import * as api from "../../support/httpFixtures";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  refreshServers: vi.fn(),
  setSelectedServer: vi.fn(),
  addToast: vi.fn(),
  confirmAction: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  listeners: new Set(),
  addMessageListener: vi.fn(),
  authUser: { username: "admin" },
}));
vi.mock("../../../src/contexts/AuthContext", () => ({
  useAuth: () => ({ user: mocks.authUser }),
}));
vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});
vi.mock("../../../src/contexts/DialogContext", () => ({
  useDialog: () => ({ confirmAction: mocks.confirmAction }),
}));
vi.mock("react-router-dom", () => ({ useNavigate: () => mocks.navigate }));
vi.mock("../../../src/contexts/ToastContext", () => ({
  useToast: () => mocks,
}));
vi.mock("../../../src/contexts/ServerContext", () => ({
  useServer: () => mocks,
}));
vi.mock("../../../src/contexts/WebSocketContext", () => ({
  useWebSocket: () => mocks,
}));

describe("ServerInstall", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
    operationCoordinator.clear();
    mocks.listeners.clear();
    mocks.authUser = { username: "admin" };
    mocks.confirmAction.mockResolvedValue(true);
    mocks.addMessageListener.mockImplementation((listener) => {
      mocks.listeners.add(listener);
      return () => mocks.listeners.delete(listener);
    });
    mocks.refreshServers.mockResolvedValue();
    api.get.mockImplementation((url) =>
      Promise.resolve(
        url === "/api/v1/downloads/list"
          ? { status: "success", custom_zips: ["custom.zip"] }
          : { id: "install-task", status: "running" },
      ),
    );
    api.post.mockResolvedValue({ status: "accepted", task_id: "install-task" });
  });

  async function submit() {
    fireEvent.change(screen.getByLabelText("Server Name"), {
      target: { value: "NewServer" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Install Server/i }));
    await waitFor(() =>
      expect(operationCoordinator.get("install-task")).not.toBeNull(),
    );
  }
  function emit(status, result) {
    act(() => {
      operationCoordinator.reconcileTask({
        type: "task_update",
        data: {
          task_id: "install-task",
          status,
          result,
          message: "Task finished",
        },
      });
    });
  }

  it("renders installation form", () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ServerInstall />
      </QueryClientProvider>,
    );
    expect(screen.getByText("Install New Server")).toBeInTheDocument();
  });
  it("restores active installation progress after revisiting the page", async () => {
    operationCoordinator.register({
      id: "install-task",
      kind: "install",
      serverName: "NewServer",
    });
    render(
      <QueryClientProvider client={queryClient}>
        <ServerInstall />
      </QueryClientProvider>,
    );
    expect(screen.getByLabelText("Server Name")).toHaveValue("NewServer");
    expect(screen.getByRole("button", { name: /Installing/i })).toBeDisabled();
    emit("completed", { status: "success" });
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledTimes(1));
    expect(mocks.setSelectedServer).toHaveBeenCalledWith("NewServer");
  });

  it("handles installation submission", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ServerInstall />
      </QueryClientProvider>,
    );
    await submit();
    expect(api.post).toHaveBeenCalledWith(
      "/api/v1/server/install",
      expect.objectContaining({ server_name: "NewServer" }),
    );
  });
  it.each(["completed", "success"])(
    "advances after a %s socket update",
    async (status) => {
      render(
        <QueryClientProvider client={queryClient}>
          <ServerInstall />
        </QueryClientProvider>,
      );
      await submit();
      emit(status, { status: "success" });
      await waitFor(() =>
        expect(mocks.navigate).toHaveBeenCalledWith("/server-properties", {
          state: { setupFlow: true },
        }),
      );
      expect(mocks.setSelectedServer).toHaveBeenCalledWith("NewServer");
      expect(mocks.refreshServers).toHaveBeenCalledTimes(1);
    },
  );
  it.each(["failed", "cancelled", "error"])(
    "stops monitoring after a %s task",
    async (status) => {
      render(
        <QueryClientProvider client={queryClient}>
          <ServerInstall />
        </QueryClientProvider>,
      );
      await submit();
      emit(status);
      expect(mocks.navigate).not.toHaveBeenCalled();
      expect(
        screen.getByRole("button", { name: /Install Server/i }),
      ).toBeEnabled();
      expect(operationCoordinator.get("install-task").terminal).toBe(true);
    },
  );
  it("does not advance when the completed operation was skipped", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ServerInstall />
      </QueryClientProvider>,
    );
    await submit();
    emit("completed", {
      status: "skipped",
      message: "Operation already in progress",
    });
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(mocks.addToast).toHaveBeenCalledWith(
      "Installation failed: Operation already in progress",
      "error",
    );
  });
  it("reconciles completion via HTTP even with an active socket", async () => {
    api.get.mockImplementation((url) =>
      Promise.resolve(
        url === "/api/v1/downloads/list"
          ? { status: "success", custom_zips: [] }
          : { status: "completed", result: { status: "success" } },
      ),
    );
    render(
      <QueryClientProvider client={queryClient}>
        <ServerInstall />
      </QueryClientProvider>,
    );
    await submit();
    const { stop } = application.start({ identity: "admin", callOperation });
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledTimes(1));
    stop();
    expect(mocks.refreshServers).toHaveBeenCalledTimes(1);
  });
  it("resumes completion after a temporary unavailable task snapshot", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ServerInstall />
      </QueryClientProvider>,
    );
    await submit();
    act(() =>
      operationCoordinator.markUnavailable("install-task", {
        message: "Unavailable",
      }),
    );
    expect(mocks.navigate).not.toHaveBeenCalled();
    emit("completed", { status: "success" });
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledTimes(1));
  });
  it("handles duplicate completion frames once", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ServerInstall />
      </QueryClientProvider>,
    );
    await submit();
    emit("completed");
    emit("completed");
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledTimes(1));
    expect(mocks.refreshServers).toHaveBeenCalledTimes(1);
  });

  it("uploads a custom install ZIP and auto-selects it", async () => {
    let zips = [];
    api.get.mockImplementation((url) =>
      Promise.resolve(
        url === "/api/v1/downloads/list"
          ? {
              status: "success",
              custom_zips: zips.map((z) => z.filename),
              items: zips,
            }
          : { id: "install-task", status: "running" },
      ),
    );
    api.post.mockImplementation((url) => {
      if (url === "/api/v1/downloads/custom/upload") {
        zips = [
          {
            filename: "bedrock-server-1.26.45.1.zip",
            size_bytes: 2048,
            modified_at: "2026-12-21T12:00:00Z",
            detected_version: "1.26.45.1",
          },
        ];
        return Promise.resolve({
          status: "success",
          filename: "bedrock-server-1.26.45.1.zip",
          size_bytes: 2048,
          detected_version: "1.26.45.1",
          message:
            "Uploaded custom install ZIP 'bedrock-server-1.26.45.1.zip'.",
        });
      }
      return Promise.resolve({ status: "accepted", task_id: "install-task" });
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ServerInstall />
      </QueryClientProvider>,
    );

    fireEvent.change(screen.getByLabelText("Server Version"), {
      target: { value: "CUSTOM" },
    });

    const fileInput = screen.getByLabelText("Upload custom install ZIP");
    const zipFile = new File(["zip-data"], "bedrock-server-1.26.45.1.zip", {
      type: "application/zip",
    });
    fireEvent.change(fileInput, { target: { files: [zipFile] } });

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/downloads/custom/upload",
        expect.any(FormData),
      ),
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Select Custom ZIP")).toHaveValue(
        "bedrock-server-1.26.45.1.zip",
      ),
    );
    expect(screen.getByText("v1.26.45.1")).toBeInTheDocument();
    expect(screen.getByText("2.0 KiB")).toBeInTheDocument();
  });

  it("prompts to overwrite on 409 conflict and retries with overwrite=true", async () => {
    const conflictError = Object.assign(new Error("Already exists"), {
      status: 409,
    });
    api.post.mockRejectedValueOnce(conflictError).mockResolvedValueOnce({
      status: "success",
      filename: "custom.zip",
      size_bytes: 1024,
      detected_version: "custom",
      message: "Uploaded custom install ZIP 'custom.zip'.",
    });
    mocks.confirmAction.mockResolvedValueOnce(true);

    render(
      <QueryClientProvider client={queryClient}>
        <ServerInstall />
      </QueryClientProvider>,
    );

    fireEvent.change(screen.getByLabelText("Server Version"), {
      target: { value: "CUSTOM" },
    });
    const zipFile = new File(["zip-data"], "custom.zip", {
      type: "application/zip",
    });
    fireEvent.change(screen.getByLabelText("Upload custom install ZIP"), {
      target: { files: [zipFile] },
    });

    await waitFor(() =>
      expect(mocks.confirmAction).toHaveBeenCalledWith(
        'A custom install ZIP named "custom.zip" already exists. Overwrite it?',
      ),
    );
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/downloads/custom/upload?overwrite=true",
        expect.any(FormData),
      ),
    );
  });

  it("deletes a custom install ZIP and clears selection when active", async () => {
    let zips = [
      {
        filename: "custom.zip",
        size_bytes: 1024,
        modified_at: "2026-12-21T12:00:00Z",
        detected_version: "1.26.45.1",
      },
    ];
    api.get.mockImplementation((url) =>
      Promise.resolve(
        url === "/api/v1/downloads/list"
          ? {
              status: "success",
              custom_zips: zips.map((z) => z.filename),
              items: zips,
            }
          : { id: "install-task", status: "running" },
      ),
    );
    api.del.mockImplementation(() => {
      zips = [];
      return Promise.resolve({ status: "success", message: "Deleted." });
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ServerInstall />
      </QueryClientProvider>,
    );

    fireEvent.change(screen.getByLabelText("Server Version"), {
      target: { value: "CUSTOM" },
    });
    await waitFor(() =>
      expect(screen.getByLabelText("Select Custom ZIP")).toBeInTheDocument(),
    );
    fireEvent.change(screen.getByLabelText("Select Custom ZIP"), {
      target: { value: "custom.zip" },
    });
    expect(screen.getByLabelText("Select Custom ZIP")).toHaveValue(
      "custom.zip",
    );

    fireEvent.click(screen.getByRole("button", { name: "Delete custom.zip" }));
    await waitFor(() =>
      expect(api.del).toHaveBeenCalledWith(
        "/api/v1/downloads/custom/custom.zip",
      ),
    );
    await waitFor(() =>
      expect(screen.getByText(/No custom ZIP files found/)).toBeInTheDocument(),
    );
  });

  it("hides custom ZIP upload and delete controls without downloads:manage permission", async () => {
    mocks.authUser = {
      username: "mod",
      role: "moderator",
      permissions: ["servers:install", "downloads:read"],
      server_access: "all",
    };

    render(
      <QueryClientProvider client={queryClient}>
        <ServerInstall />
      </QueryClientProvider>,
    );

    fireEvent.change(screen.getByLabelText("Server Version"), {
      target: { value: "CUSTOM" },
    });

    await waitFor(() =>
      expect(
        screen.queryByLabelText("Upload custom install ZIP"),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("button", { name: "Delete custom.zip" }),
    ).not.toBeInTheDocument();
  });
});
