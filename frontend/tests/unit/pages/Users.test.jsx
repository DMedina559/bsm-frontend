import { accessUser } from "../../support/accessFixtures";
import { render, screen, fireEvent, waitFor } from "../../support/utils";
import Users from "../../../src/pages/Users";
import { vi, describe, it, expect, beforeEach } from "vitest";
import * as api from "../../support/httpFixtures";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

describe("Users", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.request.mockResolvedValue(
      accessUser("admin", { username: "admin", id: 1 }),
    );

    api.get.mockImplementation((url) => {
      if (url === "/api/v1/users/list") {
        return Promise.resolve([
          { id: 1, username: "admin", role: "admin", is_active: true },
          { id: 2, username: "user1", role: "user", is_active: true },
        ]);
      }
      return Promise.resolve({});
    });

    api.post.mockResolvedValue({ status: "success" });
  });

  it("renders user list", async () => {
    render(<Users />);

    // Wait for header to appear to ensure component mounted
    await waitFor(() => {
      expect(screen.getByText("User Management")).toBeInTheDocument();
    });

    // Check for users
    await waitFor(() => {
      // Use getAll because admin appears as text and maybe in table
      expect(screen.getAllByText("admin")[0]).toBeInTheDocument();
    });
    expect(screen.getByText("user1")).toBeInTheDocument();
  });

  it("handles invite user", async () => {
    render(<Users />);

    await waitFor(() => {
      expect(screen.getAllByText("admin")[0]).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Invite User"));

    await waitFor(() => {
      expect(screen.getByText("Generate Link")).toBeInTheDocument();
    });

    // Mock invite response
    api.post.mockResolvedValueOnce({
      redirect_url: "http://test/api/v1/register/123",
    });

    fireEvent.click(screen.getByText("Generate Link"));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/register/generate-token",
        expect.anything(),
      );
    });
  });

  it("auto-switches invite permissions to custom when toggling a permission", async () => {
    const previousGet = api.get.getMockImplementation();
    api.get.mockImplementation((url, ...args) => {
      if (url === "/api/v1/access/policy") {
        return Promise.resolve({
          revision: "rev-1",
          permissions: {
            "account:read": "Read account",
            "account:manage": "Manage account",
            "servers:read": "Read servers",
            "servers:lifecycle": "Control servers",
          },
          server_permissions: ["servers:read", "servers:lifecycle"],
          token_permissions: ["servers:read", "servers:lifecycle"],
          role_permissions: {
            user: ["account:read", "account:manage", "servers:read"],
            moderator: [
              "account:read",
              "account:manage",
              "servers:read",
              "servers:lifecycle",
            ],
            admin: [
              "account:read",
              "account:manage",
              "servers:read",
              "servers:lifecycle",
            ],
          },
        });
      }
      return previousGet(url, ...args);
    });

    render(<Users />);
    await screen.findByText("user1");

    fireEvent.click(screen.getByRole("button", { name: /Invite User/ }));
    const checkbox = await screen.findByLabelText("servers:lifecycle");
    expect(checkbox).not.toBeChecked();

    fireEvent.click(checkbox);
    expect(screen.getByLabelText("Permissions")).toHaveValue("custom");

    api.post.mockResolvedValueOnce({
      status: "success",
      registration_url: "http://test/app/register/abc",
    });

    fireEvent.click(screen.getByRole("button", { name: "Generate Link" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/api/v1/register/generate-token", {
        role: "user",
        permission_mode: "custom",
        permissions: [
          "account:manage",
          "account:read",
          "servers:lifecycle",
          "servers:read",
        ],
      });
    });
  });

  it("edits account permissions for another user and auto-switches to custom", async () => {
    const previousGet = api.get.getMockImplementation();
    api.get.mockImplementation((url, ...args) => {
      if (url === "/api/v1/access/policy") {
        return Promise.resolve({
          revision: "rev-1",
          permissions: {
            "account:read": "Read account",
            "account:manage": "Manage account",
            "servers:read": "Read servers",
            "servers:lifecycle": "Control servers",
          },
          server_permissions: ["servers:read", "servers:lifecycle"],
          token_permissions: ["servers:read", "servers:lifecycle"],
          role_permissions: {
            user: ["account:read", "account:manage", "servers:read"],
            moderator: [
              "account:read",
              "account:manage",
              "servers:read",
              "servers:lifecycle",
            ],
            admin: [
              "account:read",
              "account:manage",
              "servers:read",
              "servers:lifecycle",
            ],
          },
        });
      }
      if (url === "/api/v1/access/users/2/permissions") {
        return Promise.resolve({
          user_id: 2,
          role: "user",
          mode: "role",
          permissions: ["account:manage", "account:read", "servers:read"],
          effective_permissions: [
            "account:manage",
            "account:read",
            "servers:read",
          ],
          policy_revision: "rev-1",
        });
      }
      if (url === "/api/v1/access/users/2/servers") {
        return Promise.resolve({
          user_id: 2,
          mode: "all",
          grants: [],
          policy_revision: "rev-1",
        });
      }
      if (url === "/api/v1/access/servers") {
        return Promise.resolve([]);
      }
      if (
        url.includes("/sessions") ||
        url.includes("/tokens") ||
        url.includes("/passkeys")
      ) {
        return Promise.resolve([]);
      }
      return previousGet(url, ...args);
    });
    api.put.mockResolvedValue({
      user_id: 2,
      role: "user",
      mode: "custom",
      permissions: [
        "account:manage",
        "account:read",
        "servers:lifecycle",
        "servers:read",
      ],
      effective_permissions: [
        "account:manage",
        "account:read",
        "servers:lifecycle",
        "servers:read",
      ],
      policy_revision: "rev-2",
    });

    render(<Users />);
    await screen.findByText("user1");

    fireEvent.click(screen.getByRole("button", { name: "Edit user1" }));
    const permCheckbox = await screen.findByLabelText("servers:lifecycle");
    fireEvent.click(permCheckbox);
    expect(screen.getByLabelText("Permission mode")).toHaveValue("custom");

    fireEvent.click(screen.getByRole("button", { name: "Save permissions" }));

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith(
        "/api/v1/access/users/2/permissions",
        {
          mode: "custom",
          permissions: [
            "account:manage",
            "account:read",
            "servers:lifecycle",
            "servers:read",
          ],
        },
      );
    });
  });

  it("displays linked players and lets admins link/unlink players in Edit User modal", async () => {
    const previousGet = api.get.getMockImplementation();
    api.get.mockImplementation((url, ...args) => {
      if (url === "/api/v1/players/get") {
        return Promise.resolve({
          status: "success",
          players: [
            {
              id: 10,
              name: "BuilderOne",
              xuid: "111",
              alias: "Jordan",
              user_id: 2,
              linked_username: "user1",
            },
            {
              id: 11,
              name: "UnlinkedTwo",
              xuid: "222",
              alias: "Taylor",
              user_id: null,
              linked_username: null,
            },
          ],
        });
      }
      if (url === "/api/v1/access/policy") {
        return Promise.resolve({
          revision: "rev-1",
          permissions: {},
          server_permissions: [],
          token_permissions: [],
          role_permissions: { user: [], moderator: [], admin: [] },
        });
      }
      if (url === "/api/v1/access/users/2/permissions") {
        return Promise.resolve({
          user_id: 2,
          role: "user",
          mode: "role",
          permissions: [],
          effective_permissions: [],
          policy_revision: "rev-1",
        });
      }
      if (url === "/api/v1/access/users/2/servers") {
        return Promise.resolve({
          user_id: 2,
          assigned_only: false,
          grants: [],
          servers: [],
        });
      }
      if (url.includes("/sessions") || url.includes("/passkeys")) {
        return Promise.resolve([]);
      }
      return previousGet(url, ...args);
    });
    api.put.mockResolvedValue({
      status: "success",
      message: "Linked player",
      player: { id: 11, name: "UnlinkedTwo", user_id: 2 },
    });

    render(<Users />);
    expect(
      await screen.findByText(/BuilderOne \(Jordan\)/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Edit user1" }));
    const select = await screen.findByLabelText("Linked Minecraft Players");
    fireEvent.change(select, { target: { value: "11" } });
    fireEvent.click(screen.getByRole("button", { name: "Link" }));

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith("/api/v1/players/11/user", {
        user_id: 2,
      });
    });

    fireEvent.click(screen.getByRole("button", { name: "Unlink BuilderOne" }));
    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith("/api/v1/players/10/user", {
        user_id: null,
      });
    });
  });
});
