import { render, screen, waitFor } from "../../support/utils";
import { act, fireEvent } from "@testing-library/react";
import Content from "../../../src/pages/Content";
import { vi, describe, it, expect, beforeEach } from "vitest";
import * as api from "../../support/httpFixtures";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

describe("Content", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem("selectedServer", "TestServer");

    api.request.mockImplementation((url) => {
      if (url === "/api/v1/servers")
        return Promise.resolve({
          status: "success",
          servers: [{ name: "TestServer" }],
        });
      if (url === "/api/v1/account")
        return Promise.resolve({ username: "admin", role: "admin" });
      return Promise.resolve({});
    });

    api.get.mockImplementation((url) => {
      if (url === "/api/v1/plugins") {
        return Promise.resolve({
          status: "success",
          plugins: {
            content_uploader_plugin: { enabled: true },
          },
        });
      }

      if (url.includes("/content/worlds")) {
        return Promise.resolve({
          status: "success",
          files: ["world.zip"],
        });
      }

      if (url.includes("/content/addons")) {
        return Promise.resolve({
          status: "success",
          files: ["addon.mcpack"],
        });
      }

      return Promise.resolve({ status: "success" });
    });

    api.resolveApiUrl.mockImplementation((url) => url);
    api.post.mockResolvedValue({
      status: "accepted",
      task_id: "content-task",
      message: "Queued.",
    });
    api.del.mockResolvedValue({ status: "success" });
  });

  it("renders file list and link to installed addons page", async () => {
    render(<Content />);

    await waitFor(() => {
      expect(screen.getByText(/Content Management/)).toHaveTextContent(
        "TestServer",
      );
    });

    await waitFor(() => {
      expect(screen.getByText("world.zip")).toBeInTheDocument();
    });

    const installedLink = screen.getByRole("link", {
      name: /Manage Installed Addons/,
    });
    expect(installedLink).toHaveAttribute("href", "/installed-addons");
  });

  it("renders addon list when tab changed", async () => {
    render(<Content />);

    await waitFor(() => {
      expect(screen.getByText("world.zip")).toBeInTheDocument();
    });

    const addonsTab = screen.getByText("Addons");
    act(() => {
      addonsTab.click();
    });

    await waitFor(() => {
      expect(screen.getByText("addon.mcpack")).toBeInTheDocument();
    });
  });

  it("filters content library files by filename", async () => {
    const previous = api.get.getMockImplementation();
    api.get.mockImplementation((url, ...args) =>
      url.includes("/content/worlds")
        ? Promise.resolve({
            status: "success",
            files: ["survival.mcworld", "creative.mcworld"],
          })
        : previous(url, ...args),
    );

    render(<Content />);
    await screen.findByText("survival.mcworld");
    expect(screen.getByText("creative.mcworld")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Filter worlds files"), {
      target: { value: "creative" },
    });
    expect(screen.queryByText("survival.mcworld")).not.toBeInTheDocument();
    expect(screen.getByText("creative.mcworld")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear file filter" }));
    expect(screen.getByText("survival.mcworld")).toBeInTheDocument();
  });

  it("uploads a world via the shared drag-and-drop dropzone", async () => {
    const { container } = render(<Content />);
    await screen.findByText("world.zip");

    const file = new File(["world-data"], "dropped.mcworld", {
      type: "application/zip",
    });
    const dropzone = container.querySelector(".file-upload-dropzone");
    fireEvent.drop(dropzone, { dataTransfer: { files: [file] } });

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/content/upload",
        expect.any(FormData),
      ),
    );
  });

  it("installs a single addon using the batch payload with stop_start_server defaulting to false", async () => {
    render(<Content />);
    await screen.findByText("world.zip");

    fireEvent.click(screen.getByRole("button", { name: "Addons" }));
    await screen.findByText("addon.mcpack");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Install addon.mcpack to TestServer",
      }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/addon/install",
        { files: ["addon.mcpack"], stop_start_server: false },
      ),
    );
  });

  it("installs multiple selected addons in one batch request with optional server restart", async () => {
    const previous = api.get.getMockImplementation();
    api.get.mockImplementation((url, ...args) =>
      url.includes("/content/addons")
        ? Promise.resolve({
            status: "success",
            files: ["pack-a.mcpack", "pack-b.mcaddon"],
          })
        : previous(url, ...args),
    );

    render(<Content />);
    await screen.findByText("world.zip");

    fireEvent.click(screen.getByRole("button", { name: "Addons" }));
    await screen.findByText("pack-a.mcpack");

    fireEvent.click(screen.getByLabelText("Select pack-a.mcpack"));
    fireEvent.click(screen.getByLabelText("Select pack-b.mcaddon"));
    fireEvent.click(screen.getByLabelText("Stop and restart server"));

    fireEvent.click(
      screen.getByRole("button", { name: /Install Selected \(2\)/ }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/addon/install",
        {
          files: ["pack-a.mcpack", "pack-b.mcaddon"],
          stop_start_server: true,
        },
      ),
    );
  });
});
