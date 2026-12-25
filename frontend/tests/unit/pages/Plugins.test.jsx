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
      if (url === "/api/plugins") {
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
        "/api/plugins/Test%20Plugin",
        expect.objectContaining({ enabled: false }),
      );
    });
  });
  it("keeps configured state distinct from runtime and exposes declared capabilities", async () => {
    api.get.mockImplementation((url) =>
      Promise.resolve(
        url === "/api/plugins"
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
        url === "/api/plugins"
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
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);

    render(<Plugins />);
    expect(await screen.findByText("core_builtin")).toBeInTheDocument();
    expect(screen.getByText("Built-in")).toBeInTheDocument();
    expect(screen.getByText("Overrides built-in")).toBeInTheDocument();

    const fileInput = screen.getByLabelText("Upload Plugin");
    const file = new File(["# plugin"], "uploaded_plug.py", {
      type: "text/x-python",
    });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/plugins/upload",
        expect.any(FormData),
      );
    });

    fireEvent.click(screen.getByText("Revert to Built-in"));
    await waitFor(() => {
      expect(api.del).toHaveBeenCalledWith("/api/plugins/custom_override");
    });

    confirmSpy.mockRestore();
  });
});
