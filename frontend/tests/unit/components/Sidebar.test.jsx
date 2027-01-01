import * as accessApi from "../../../src/api/access";
import { accessSchema } from "../../support/accessFixtures";
import { accessUser } from "../../support/accessFixtures";
import { render, screen, waitFor, fireEvent, act } from "../../support/utils";
import Sidebar from "../../../src/components/Sidebar";
import { vi, describe, it, expect, beforeEach } from "vitest";
import * as api from "../../support/httpFixtures";
import { within } from "@testing-library/react";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

describe("Sidebar", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Mock global fetch for setup status and auth
    globalThis.fetch.mockImplementation((url) => {
      if (url === "/api/v1/setup/status") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ needs_setup: false }),
        });
      }
      if (url === "/api/v1/auth/logout") {
        return Promise.resolve({
          ok: true,
        });
      }
      // WebSocket token refresh or other calls
      return Promise.resolve({
        ok: false,
        status: 404,
        json: async () => ({}),
      });
    });

    // Default mocks
    api.request.mockImplementation((url) => {
      if (url === "/api/v1/account")
        return Promise.resolve(accessUser("admin", { username: "testuser" }));
      if (url === "/api/v1/servers")
        return Promise.resolve({
          status: "success",
          servers: [{ name: "TestServer", status: "stopped" }],
        });
      return Promise.resolve({});
    });

    api.get.mockImplementation((url) => {
      if (url === "/api/v1/plugins/pages")
        return Promise.resolve({ status: "success", pages: [] });
      if (url === "/api/v1/info")
        return Promise.resolve({
          status: "success",
          os_type: "Linux",
          splash_text: "Splash!",
          app_version: "4.0.0b2.dev4",
        });
      // Fallback for context calls if they use get
      if (url === "/api/v1/account")
        return Promise.resolve(accessUser("admin", { username: "testuser" }));
      if (url === "/api/v1/servers")
        return Promise.resolve({
          status: "success",
          servers: [{ name: "TestServer", status: "stopped" }],
        });
      return Promise.resolve({});
    });
  });

  it("renders navigation items", async () => {
    await act(async () => {
      render(<Sidebar />);
    });

    // Wait for user and servers to load (splash text is a good indicator or overview link)
    await waitFor(() => {
      expect(screen.getByText("Overview")).toBeInTheDocument();
    });

    expect(screen.getByText("Monitor")).toBeInTheDocument();
    const group = (name) =>
      within(screen.getByRole("heading", { name }).closest(".nav-group"));
    expect(
      group("Selected Server").getByRole("link", { name: "Settings" }),
    ).toBeInTheDocument();
    expect(
      group("Global").getByRole("link", { name: "Settings" }),
    ).toHaveAttribute("href", "/bsm-settings");
    expect(
      group("Global").getByRole("link", { name: "Players" }),
    ).toHaveAttribute("href", "/global-players");
    expect(
      group("Plugins").getByRole("link", { name: "Settings" }),
    ).toHaveAttribute("href", "/plugin-settings");
    expect(
      group("Plugins").getByRole("link", { name: "Manage" }),
    ).toHaveAttribute("href", "/plugins");
    // Admin item
    expect(screen.getByText("Install Server")).toBeInTheDocument();
  });

  it("uses distinct icons for built-in navigation pages", async () => {
    await act(async () => {
      render(<Sidebar />);
    });
    await screen.findByText("Install Server");
    const links = within(
      screen.getByRole("navigation", { name: "Application pages" }),
    ).getAllByRole("link");
    const icons = links.map((link) =>
      link.querySelector("svg")?.getAttribute("class"),
    );
    expect(icons.every(Boolean)).toBe(true);
    expect(new Set(icons).size).toBe(icons.length);
  });

  it("keeps Frontend settings and Account navigation states separate", async () => {
    window.history.replaceState({}, "", "/frontend-settings");
    await act(async () => {
      render(<Sidebar />);
    });
    const appearance = screen.getByRole("link", { name: "Frontend Settings" });
    const account = screen.getByRole("link", { name: "Account" });
    expect(appearance).toHaveAttribute("href", "/frontend-settings");
    expect(appearance).toHaveAttribute("aria-current", "page");
    expect(account).not.toHaveAttribute("aria-current");
    fireEvent.click(account);
    await waitFor(() =>
      expect(account).toHaveAttribute("aria-current", "page"),
    );
    expect(appearance).not.toHaveAttribute("aria-current");
    window.history.replaceState({}, "", "/");
  });

  it("shows the API backend version in the heading without duplicating it in the footer", async () => {
    render(<Sidebar />);
    await waitFor(() =>
      expect(screen.getByText("Version 4.0.0b2.dev4")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Version 4.0")).not.toBeInTheDocument();
    expect(screen.queryByText("Backend 4.0.0b2.dev4")).not.toBeInTheDocument();
    expect(
      screen.getByText(/Frontend/, { selector: ".sidebar-version span" }),
    ).toBeInTheDocument();
  });
  it("displays splash text", async () => {
    await act(async () => {
      render(<Sidebar />);
    });
    await waitFor(() => {
      expect(screen.getByText("Splash!")).toBeInTheDocument();
    });
  });

  it("handles server selection", async () => {
    await act(async () => {
      render(<Sidebar />);
    });

    await waitFor(() => {
      // Find select
      const select = screen.getByRole("combobox");
      expect(select).toBeInTheDocument();
      // Wait for options
      expect(screen.getByText("TestServer")).toBeInTheDocument();
    });

    const select = screen.getByRole("combobox");
    await act(async () => {
      fireEvent.change(select, { target: { value: "TestServer" } });
    });

    await waitFor(() => {
      expect(select.value).toBe("TestServer");
    });
  });

  it("toggles collapse state", async () => {
    await act(async () => {
      render(<Sidebar />);
    });

    await waitFor(() =>
      expect(screen.getByText("Overview")).toBeInTheDocument(),
    );

    const collapseBtn = screen.getByRole("button", {
      name: "Collapse Sidebar",
    });
    await act(async () => {
      fireEvent.click(collapseBtn);
    });

    await waitFor(() => {
      expect(screen.getByLabelText("Main navigation")).toHaveClass("collapsed");
    });

    expect(
      screen.getByRole("link", { name: "Frontend Settings" }),
    ).toHaveAttribute("title", "Frontend Settings");
    expect(screen.getByRole("link", { name: "Account" })).toHaveAttribute(
      "title",
      "Account",
    );
    expect(screen.getByRole("button", { name: "Logout" })).toHaveAttribute(
      "title",
      "Logout",
    );

    const expandBtn = screen.getByRole("button", { name: "Expand Sidebar" });
    await act(async () => {
      fireEvent.click(expandBtn);
    });

    await waitFor(() => {
      expect(screen.getByText("Overview")).toBeInTheDocument();
    });
  });

  it("calls logout on click", async () => {
    await act(async () => {
      render(<Sidebar />);
    });

    await waitFor(() => expect(screen.getByText("Logout")).toBeInTheDocument());

    const logoutBtn = screen.getByText("Logout").closest("button");
    await act(async () => {
      fireEvent.click(logoutBtn);
    });

    const api = await import("../../../src/api/transport");
    expect(api.request).toHaveBeenCalledWith(
      "/api/v1/auth/logout",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("highlights the active plugin page based on URL", async () => {
    // Override mock for this test
    api.get.mockImplementation((url) => {
      if (url === "/api/v1/plugins/pages")
        return Promise.resolve({
          status: "success",
          pages: [
            { name: "Plugin A", path: "/plugin/a", type: "native" },
            { name: "Plugin B", path: "/plugin/b", type: "native" },
          ],
        });
      // Existing fallback
      if (url === "/api/v1/info")
        return Promise.resolve({
          status: "success",
          os_type: "Linux",
          splash_text: "Splash!",
          app_version: "4.0.0b2.dev4",
        });
      if (url === "/api/v1/account")
        return Promise.resolve(accessUser("admin", { username: "testuser" }));
      if (url === "/api/v1/servers")
        return Promise.resolve({
          status: "success",
          servers: [{ name: "TestServer", status: "stopped" }],
        });
      return Promise.resolve({});
    });

    // Simulate navigation to Plugin A
    window.history.pushState({}, "", "/plugin-native-view?url=%2Fplugin%2Fa");

    await act(async () => {
      render(<Sidebar />);
    });

    await waitFor(() => {
      expect(screen.getByText("Plugin A")).toBeInTheDocument();
      expect(screen.getByText("Plugin B")).toBeInTheDocument();
    });

    // Plugin A link should be active
    const linkA = screen.getByText("Plugin A").closest("a");
    expect(linkA).toHaveClass("active");

    // Plugin B link should NOT be active
    const linkB = screen.getByText("Plugin B").closest("a");
    expect(linkB).not.toHaveClass("active");
  });
});

it("uses the settings operation's runtime scope rather than the process-read scope for navigation", async () => {
  const schema = structuredClone(accessSchema);
  for (const item of Object.values(schema.paths)) {
    for (const operation of Object.values(item)) {
      if (operation?.operationId === "get_server_settings")
        operation["x-bsm-access"].required_permissions = ["future:settings"];
    }
  }
  const discovery = vi
    .spyOn(accessApi, "loadAccessSchema")
    .mockResolvedValue(schema);
  api.request.mockImplementation(async (url) =>
    url === "/api/v1/account"
      ? accessUser("admin", {
          username: "testuser",
          permissions: ["account:read", "future:settings"],
        })
      : url === "/api/v1/servers"
        ? {
            status: "success",
            servers: [{ name: "TestServer", status: "stopped" }],
          }
        : {},
  );
  try {
    render(<Sidebar />);
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute(
        "href",
        "/server-config",
      ),
    );
    expect(screen.queryByRole("link", { name: "Monitor" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Install Server" })).toBeNull();
  } finally {
    discovery.mockRestore();
  }
});
