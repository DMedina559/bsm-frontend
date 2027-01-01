import { render, screen, fireEvent, waitFor } from "../../support/utils";
import Plugins from "../../../src/pages/Plugins";
import { vi, describe, it, expect, beforeEach } from "vitest";
import * as api from "../../support/httpFixtures";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

describe("Plugins", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    api.get.mockImplementation((url) => {
      if (url === "/api/v1/plugins") {
        return Promise.resolve({
          status: "success",
          plugins: {
            "Test Plugin": {
              version: "1.0",
              author: "Tester",
              description: "A test plugin",
              enabled: true,
            },
          },
        });
      }
      return Promise.resolve({});
    });

    api.put.mockResolvedValue({ status: "success" });
    api.post.mockResolvedValue({ status: "success" });
  });

  it("renders plugin list", async () => {
    render(<Plugins />);

    await waitFor(() => {
      expect(screen.getByText("Test Plugin")).toBeInTheDocument();
    });
    expect(screen.getByText("v1.0")).toBeInTheDocument();
  });

  it("toggles plugin", async () => {
    render(<Plugins />);

    await waitFor(() => {
      expect(screen.getByText("Test Plugin")).toBeInTheDocument();
    });

    const toggleBtn = screen.getByTitle("Disable");
    fireEvent.click(toggleBtn);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/plugins/Test%20Plugin",
        expect.objectContaining({ enabled: false }),
      );
    });
  });
  it("keeps configured state distinct from runtime and exposes declared capabilities", async () => {
    api.get.mockImplementation((url) =>
      Promise.resolve(
        url === "/api/v1/plugins"
          ? {
              status: "success",
              plugins: {
                broken: {
                  enabled: true,
                  status: "ERROR",
                  permissions: ["path:servers", "custom:future"],
                  has_global_settings: true,
                  has_server_settings: true,
                },
                idle: { enabled: false, status: "DISABLED", permissions: [] },
              },
            }
          : {},
      ),
    );
    render(<Plugins />);
    expect(await screen.findByText("broken")).toBeInTheDocument();
    expect(screen.getByText("ERROR")).toBeInTheDocument();
    expect(
      screen.getByText("Enabled", { selector: "span" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Global")).toBeInTheDocument();
    expect(screen.getByText("Server")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Declared permissions (2)"));
    expect(screen.getByText("path:servers")).toBeVisible();
    expect(screen.getByText("custom:future")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Plugin status"), {
      target: { value: "error" },
    });
    expect(screen.queryByText("idle")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search plugins"), {
      target: { value: "custom:future" },
    });
    expect(screen.getByText("broken")).toBeInTheDocument();
  });

  it("displays origin badges, uploads plugins, and supports delete/revert", async () => {
    api.get.mockImplementation((url) =>
      Promise.resolve(
        url === "/api/v1/plugins"
          ? {
              status: "success",
              plugins: {
                core_builtin: {
                  enabled: true,
                  status: "LOADED",
                  source: "builtin",
                  overrides_builtin: false,
                  version: "1.0.0",
                },
                custom_override: {
                  enabled: true,
                  status: "LOADED",
                  source: "user",
                  overrides_builtin: true,
                  version: "2.0.0",
                },
              },
            }
          : {},
      ),
    );
    api.post.mockResolvedValue({
      status: "success",
      plugin_name: "uploaded_plug",
      plugin_type: "standalone",
      source: "user",
      overrides_builtin: false,
      version: "1.0.0",
      enabled: false,
    });
    api.del.mockResolvedValue({
      status: "success",
      plugin_name: "custom_override",
      reverted_to_builtin: true,
      message: "Reverted to built-in.",
    });

    render(<Plugins />);
    expect(await screen.findByText("core_builtin")).toBeInTheDocument();
    expect(screen.getByText("Built-in")).toBeInTheDocument();
    expect(screen.getByText("Overrides built-in")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Upload Plugin" }));
    const fileInput = screen.getByLabelText("Upload Plugin", {
      selector: "input",
    });
    const file = new File(["# plugin"], "uploaded_plug.py", {
      type: "text/x-python",
    });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/plugins/upload",
        expect.any(FormData),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Revert to Built-in" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      screen.queryByLabelText(
        /Also permanently delete stored credentials for this plugin/i,
      ),
    ).not.toBeInTheDocument();
    fireEvent.click(dialog.querySelector('button[type="submit"]'));
    await waitFor(() => {
      expect(api.del).toHaveBeenCalledWith("/api/v1/plugins/custom_override");
    });
  });

  it("shows credentials badge/link and supports opt-in purge_credentials on custom plugin delete", async () => {
    api.get.mockImplementation((url) =>
      Promise.resolve(
        url === "/api/v1/plugins"
          ? {
              status: "success",
              plugins: {
                creds_only: {
                  enabled: true,
                  status: "LOADED",
                  source: "user",
                  overrides_builtin: false,
                  has_settings: false,
                  has_credentials: true,
                  version: "1.0.0",
                },
              },
            }
          : {},
      ),
    );
    api.del.mockResolvedValue({
      status: "success",
      plugin_name: "creds_only",
      reverted_to_builtin: false,
      credentials_purged: true,
      message: "Deleted plugin 'creds_only' and purged its stored credentials.",
    });

    render(<Plugins />);
    expect(await screen.findByText("creds_only")).toBeInTheDocument();
    const credsLink = screen.getByRole("link", { name: /Credentials/i });
    expect(credsLink).toHaveAttribute(
      "href",
      "/credentials?tab=plugins&plugin=creds_only",
    );

    // 1. Default delete keeps credentials (checkbox unchecked)
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    let dialog = await screen.findByRole("dialog");
    const purgeCheckbox = screen.getByLabelText(
      /Also permanently delete stored credentials for this plugin/i,
    );
    expect(purgeCheckbox).not.toBeChecked();
    fireEvent.click(dialog.querySelector('button[type="submit"]'));
    await waitFor(() => {
      expect(api.del).toHaveBeenCalledWith("/api/v1/plugins/creds_only");
    });

    // 2. Opt-in purge passes ?purge_credentials=true
    api.del.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    dialog = await screen.findByRole("dialog");
    fireEvent.click(
      screen.getByLabelText(
        /Also permanently delete stored credentials for this plugin/i,
      ),
    );
    fireEvent.click(dialog.querySelector('button[type="submit"]'));
    await waitFor(() => {
      expect(api.del).toHaveBeenCalledWith(
        "/api/v1/plugins/creds_only?purge_credentials=true",
      );
    });
  });

  it("displays installed source provenance and links to Marketplace", async () => {
    api.get.mockImplementation((url) => {
      if (url === "/api/v1/plugins") {
        return Promise.resolve({
          status: "success",
          plugins: {
            market_sample: {
              version: "1.0.0",
              author: "BSM Dev",
              description: "Installed from source",
              enabled: false,
              source: "user",
              installed_source_id: "src-1",
              installed_source_name: "Local Dev",
            },
          },
        });
      }
      return Promise.resolve({});
    });

    render(<Plugins />);
    expect(await screen.findByText("Source: Local Dev")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Marketplace/i })).toHaveAttribute(
      "href",
      "/marketplace",
    );
  });

  it("displays incompatible and legacy Plugin API compatibility notices and blocks enabling incompatible plugins", async () => {
    api.get.mockImplementation((url) => {
      if (url === "/api/v1/plugins") {
        return Promise.resolve({
          status: "success",
          plugins: {
            future_plug: {
              version: "2.0.0",
              author: "Author",
              description: "Requires future API",
              enabled: false,
              status: "INCOMPATIBLE",
              plugin_api_version: ">=2.0,<3.0",
              api_compatibility: "incompatible",
              api_compatibility_message:
                "Plugin requires Plugin API '>=2.0,<3.0', but core provides Plugin API '1.0'.",
            },
            legacy_plug: {
              version: "1.0.0",
              author: "Author",
              description: "Legacy plugin",
              enabled: true,
              status: "LOADED",
              plugin_api_version: null,
              api_compatibility: "legacy_deprecated",
              api_compatibility_message:
                "Plugin omits plugin_api_version; defaulting to legacy '>=1.0,<2.0' compatibility.",
            },
          },
        });
      }
      return Promise.resolve({});
    });

    render(<Plugins />);
    expect(await screen.findByText("future_plug")).toBeInTheDocument();
    expect(screen.getByText("INCOMPATIBLE")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Plugin requires Plugin API '>=2\.0,<3\.0'/,
    );
    expect(screen.getByText("API >=2.0,<3.0")).toBeInTheDocument();
    expect(screen.getByText("Legacy Plugin API")).toBeInTheDocument();

    const enableBtn = screen.getByRole("button", { name: /Enable/i });
    expect(enableBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Plugin status"), {
      target: { value: "incompatible" },
    });
    expect(screen.getByText("future_plug")).toBeInTheDocument();
    expect(screen.queryByText("legacy_plug")).not.toBeInTheDocument();
  });
});
