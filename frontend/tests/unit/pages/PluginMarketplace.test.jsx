import { render, screen, fireEvent, waitFor } from "../../support/utils";
import PluginMarketplace from "../../../src/pages/PluginMarketplace";
import { vi, describe, it, expect, beforeEach } from "vitest";
import * as api from "../../support/httpFixtures";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

describe("PluginMarketplace page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("browses marketplace, adds a source, and installs or upgrades plugins", async () => {
    api.get.mockImplementation((url) => {
      if (url === "/api/plugins/sources") {
        return Promise.resolve({
          status: "success",
          sources: [
            {
              id: "src-1",
              name: "Local Dev",
              source_type: "local",
              mode: "catalog",
              location: "/tmp/plugins",
              enabled: true,
              has_credentials: false,
              plugin_count: 2,
            },
          ],
        });
      }
      if (url === "/api/plugins/marketplace") {
        return Promise.resolve({
          status: "success",
          bsm_version: "4.2.0",
          sources: [
            {
              id: "src-1",
              name: "Local Dev",
              source_type: "local",
              mode: "catalog",
              location: "/tmp/plugins",
              enabled: true,
              has_credentials: false,
              plugin_count: 2,
            },
          ],
          plugins: [
            {
              source_id: "src-1",
              source_name: "Local Dev",
              source_type: "local",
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
          ],
        });
      }
      return Promise.resolve({});
    });

    api.post.mockImplementation((url) => {
      if (url === "/api/plugins/sources") {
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
      if (url === "/api/plugins/marketplace/install") {
        return Promise.resolve({
          status: "success",
          plugin_name: "new_plugin",
          version: "1.0.0",
          enabled: false,
        });
      }
      if (url === "/api/plugins/market_sample/upgrade") {
        return Promise.resolve({
          status: "success",
          plugin_name: "market_sample",
          version: "2.0.0",
          message: "Upgraded market_sample to v2.0.0",
        });
      }
      return Promise.resolve({ status: "success" });
    });

    render(<PluginMarketplace />);
    expect(await screen.findByText("Market Sample")).toBeInTheDocument();
    expect(screen.getByText("New Plugin")).toBeInTheDocument();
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

    // Upgrade tracked plugin
    fireEvent.click(screen.getByRole("button", { name: /^Upgrade$/i }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/plugins/market_sample/upgrade",
        { kind: "plugin", force: false },
      );
    });

    // Install new plugin with Enable after install checked
    fireEvent.click(screen.getByLabelText(/Enable after install/i));
    fireEvent.click(
      screen.getByRole("button", { name: /^Install & Enable$/i }),
    );
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/plugins/marketplace/install",
        {
          source_id: "src-1",
          plugin_id: "new_plugin",
          kind: "plugin",
          overwrite: false,
          force: false,
          enable: true,
        },
      );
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
        "/api/plugins/sources",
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
});
