import { render, screen, fireEvent, waitFor } from "../../support/utils";
import Marketplace from "../../../src/pages/Marketplace";
import { vi, describe, it, expect, beforeEach } from "vitest";
import * as api from "../../support/httpFixtures";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

describe("Marketplace page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("navigates Plugins, Themes, Installed, and Updates tabs, installs/upgrades items, and adds a source", async () => {
    api.get.mockImplementation((url) => {
      if (url === "/api/v1/marketplace/sources") {
        return Promise.resolve({
          status: "success",
          sources: [
            {
              id: "src-1",
              name: "Local Dev",
              source_type: "local",
              mode: "catalog",
              location: "/tmp/bsm-market",
              enabled: true,
              has_credentials: false,
              plugin_count: 3,
            },
          ],
        });
      }
      if (url === "/api/v1/marketplace/catalog") {
        return Promise.resolve({
          status: "success",
          bsm_version: "4.2.0",
          sources: [
            {
              id: "src-1",
              name: "Local Dev",
              source_type: "local",
              mode: "catalog",
              location: "/tmp/bsm-market",
              enabled: true,
              has_credentials: false,
              plugin_count: 3,
            },
          ],
          plugins: [
            {
              source_id: "src-1",
              source_name: "Local Dev",
              source_type: "local",
              kind: "plugin",
              plugin_id: "market_sample",
              name: "Market Sample",
              version: "2.0.0",
              description: "Updated plugin",
              author: "BSM Dev",
              artifact_type: "py",
              compatible: true,
              permissions: [],
              installed: true,
              installed_version: "1.0.0",
              installed_from_this_source: true,
              update_available: true,
              has_settings: true,
              has_credentials: true,
            },
            {
              source_id: "src-1",
              source_name: "Local Dev",
              source_type: "local",
              kind: "plugin",
              plugin_id: "new_plugin",
              name: "New Plugin",
              version: "1.0.0",
              description: "Brand new plugin",
              author: "BSM Dev",
              artifact_type: "zip",
              compatible: true,
              permissions: ["servers:read"],
              installed: false,
              installed_from_this_source: false,
              update_available: false,
            },
            {
              source_id: "src-1",
              source_name: "Local Dev",
              source_type: "local",
              kind: "theme",
              plugin_id: "dark_theme",
              name: "Dark Theme",
              version: "1.0.0",
              description: "A clean dark theme",
              author: "BSM Dev",
              artifact_type: "css",
              compatible: true,
              permissions: [],
              preview_colors: {
                dark: ["#0f0b16", "#181223", "#221a32", "#c28aea"],
                light: ["#f2f0f7", "#fcfcfd", "#e3ddee", "#47136c"],
              },
              installed: false,
              installed_from_this_source: false,
              update_available: false,
            },
          ],
        });
      }
      return Promise.resolve({});
    });

    api.post.mockImplementation((url) => {
      if (url === "/api/v1/marketplace/sources") {
        return Promise.resolve({
          status: "success",
          source: {
            id: "src-2",
            name: "Private Repo",
            source_type: "github",
            mode: "repo",
            location: "acme/private-plugin",
            enabled: true,
            has_credentials: true,
            plugin_count: 1,
          },
          message: "Plugin source 'Private Repo' created.",
        });
      }
      if (url === "/api/v1/marketplace/install") {
        return Promise.resolve({
          status: "success",
          plugin_name: "new_plugin",
          version: "1.0.0",
          enabled: false,
        });
      }
      if (url === "/api/v1/marketplace/market_sample/upgrade") {
        return Promise.resolve({
          status: "success",
          plugin_name: "market_sample",
          version: "2.0.0",
          message: "Upgraded market_sample to v2.0.0",
        });
      }
      return Promise.resolve({ status: "success" });
    });

    render(<Marketplace />);

    // Default tab is Plugins — shows plugins, not themes
    expect(await screen.findByText("Market Sample")).toBeInTheDocument();
    expect(screen.getByText("New Plugin")).toBeInTheDocument();
    expect(screen.queryByText("Dark Theme")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Installed Plugins/i }),
    ).toHaveAttribute("href", "/plugins");
    expect(screen.getByRole("link", { name: /^Settings$/i })).toHaveAttribute(
      "href",
      "/plugin-settings?plugin=market_sample",
    );
    expect(
      screen.getByRole("link", { name: /^Credentials$/i }),
    ).toHaveAttribute("href", "/credentials?tab=plugins&plugin=market_sample");

    // Switch to Themes tab and verify palette preview renders
    fireEvent.click(screen.getByRole("tab", { name: /Themes/i }));
    expect(screen.getByText("Dark Theme")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Dark Theme color palette preview"),
    ).toBeInTheDocument();
    expect(screen.queryByText("New Plugin")).not.toBeInTheDocument();

    // Install theme
    fireEvent.click(screen.getByRole("button", { name: /^Install$/i }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/api/v1/marketplace/install", {
        source_id: "src-1",
        plugin_id: "dark_theme",
        kind: "theme",
        overwrite: false,
        force: false,
        enable: false,
      });
    });

    // Switch to Updates tab — only items with updates
    fireEvent.click(screen.getByRole("tab", { name: /Updates/i }));
    expect(screen.getByText("Market Sample")).toBeInTheDocument();
    expect(screen.queryByText("New Plugin")).not.toBeInTheDocument();

    // Upgrade tracked plugin
    fireEvent.click(screen.getByRole("button", { name: /^Upgrade$/i }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/marketplace/market_sample/upgrade",
        { kind: "plugin", force: false },
      );
    });

    // Switch back to Plugins tab and install new plugin with Enable after install
    fireEvent.click(screen.getByRole("tab", { name: /Plugins/i }));
    fireEvent.click(screen.getByLabelText(/Enable after install/i));
    fireEvent.click(
      screen.getByRole("button", { name: /^Install & Enable$/i }),
    );
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/api/v1/marketplace/install", {
        source_id: "src-1",
        plugin_id: "new_plugin",
        kind: "plugin",
        overwrite: false,
        force: false,
        enable: true,
      });
    });

    // Open Manage Sources modal and add a GitHub source
    fireEvent.click(screen.getByRole("button", { name: /Manage Sources/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Add Source/i }));
    const dialogs = await screen.findAllByRole("dialog");
    const dialog = dialogs[dialogs.length - 1];
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Private Repo" },
    });
    fireEvent.change(screen.getByLabelText("Source Type"), {
      target: { value: "github" },
    });
    fireEvent.change(screen.getByLabelText("Source Mode"), {
      target: { value: "repo" },
    });
    fireEvent.change(screen.getByLabelText("GitHub Repository"), {
      target: { value: "acme/private-plugin" },
    });
    fireEvent.change(screen.getByLabelText(/GitHub Personal Access Token/i), {
      target: { value: "ghp_secret" },
    });
    fireEvent.click(dialog.querySelector('button[type="submit"]'));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/marketplace/sources",
        expect.objectContaining({
          name: "Private Repo",
          source_type: "github",
          mode: "repo",
          location: "acme/private-plugin",
          token: "ghp_secret",
        }),
      );
    });
  });

  it("blocks unsafe license_url schemes and renders valid HTTPS license links", async () => {
    api.get.mockImplementation((url) => {
      if (url === "/api/v1/marketplace/sources") {
        return Promise.resolve({ status: "success", sources: [] });
      }
      if (url === "/api/v1/marketplace/catalog") {
        return Promise.resolve({
          status: "success",
          bsm_version: "4.2.0",
          sources: [],
          plugins: [
            {
              source_id: "src-1",
              source_name: "Demo",
              source_type: "http_catalog",
              kind: "plugin",
              plugin_id: "safe_lic",
              name: "Safe License Plugin",
              version: "1.0.0",
              artifact_type: "py",
              compatible: true,
              license: "MIT",
              license_url: "https://opensource.org/licenses/MIT",
              installed: false,
            },
            {
              source_id: "src-1",
              source_name: "Demo",
              source_type: "http_catalog",
              kind: "plugin",
              plugin_id: "unsafe_lic",
              name: "Unsafe License Plugin",
              version: "1.0.0",
              artifact_type: "py",
              compatible: true,
              license: "Evil",
              license_url: "javascript:alert(1)",
              installed: false,
            },
          ],
        });
      }
      return Promise.resolve({});
    });

    render(<Marketplace />);

    expect(await screen.findByText("Safe License Plugin")).toBeInTheDocument();
    const safeLink = screen.getByRole("link", { name: "MIT" });
    expect(safeLink).toHaveAttribute(
      "href",
      "https://opensource.org/licenses/MIT",
    );
    // javascript: URL must be rendered as plain text, never an anchor link.
    expect(screen.getByText("Evil")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Evil" }),
    ).not.toBeInTheDocument();
  });
});
