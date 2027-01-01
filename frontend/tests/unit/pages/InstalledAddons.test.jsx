import { render, screen, waitFor } from "../../support/utils";
import { act, fireEvent } from "@testing-library/react";
import { reconcileSocketMessage } from "../../../src/app/applicationState";
import InstalledAddons from "../../../src/pages/InstalledAddons";
import { vi, describe, it, expect, beforeEach } from "vitest";
import * as api from "../../support/httpFixtures";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

describe("InstalledAddons", () => {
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
      if (url.endsWith("/addons"))
        return Promise.resolve({
          status: "success",
          addons: {
            behavior_packs: [
              {
                uuid: "pack-1",
                name: "Example Pack",
                version: [1, 0, 0],
                status: "ACTIVE",
                subpacks: [
                  { folder_name: "low", name: "Low" },
                  { folder_name: "high", name: "High" },
                ],
                active_subpack: "low",
              },
            ],
            resource_packs: [],
          },
        });
      return Promise.resolve({ status: "success" });
    });

    api.resolveApiUrl.mockImplementation((url) => url);
    api.post.mockResolvedValue({
      status: "accepted",
      task_id: "addon-task",
      message: "Queued.",
    });
    api.del.mockResolvedValue({ status: "success" });
  });

  it("renders installed addons page with link back to content library", async () => {
    render(<InstalledAddons />);

    expect(await screen.findByText("Example Pack")).toBeInTheDocument();
    expect(screen.getByText(/Installed Addons/)).toHaveTextContent(
      "TestServer",
    );
    expect(
      screen.getByRole("link", { name: /Content Library/ }),
    ).toHaveAttribute("href", "/content");
  });

  it("sends the typed subpack request", async () => {
    render(<InstalledAddons />);
    const select = await screen.findByTitle("Active Subpack");
    fireEvent.change(select, { target: { value: "high" } });
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/addon/subpack",
        { pack_uuid: "pack-1", pack_type: "behavior", subpack_name: "high" },
      ),
    );
  });

  it.each([
    "import",
    "enable",
    "disable",
    "subpack_update",
    "uninstall",
    "reorder",
  ])(
    "refreshes after addon %s events, including after a local subpack change",
    async (action) => {
      render(<InstalledAddons />);
      const select = await screen.findByTitle("Active Subpack");
      fireEvent.change(select, { target: { value: "high" } });
      await waitFor(() => expect(api.post).toHaveBeenCalled());
      await waitFor(() =>
        expect(
          screen.queryByRole("button", { name: "Save Order" }),
        ).not.toBeInTheDocument(),
      );

      const previous = api.get.getMockImplementation();
      api.get.mockImplementation((url, ...args) =>
        url.endsWith("/addons")
          ? Promise.resolve({
              status: "success",
              addons: {
                behavior_packs: [
                  {
                    uuid: "pack-1",
                    name: "Changed Elsewhere",
                    version: [1, 0, 0],
                    status: "ACTIVE",
                    subpacks: [
                      { folder_name: "low", name: "Low" },
                      { folder_name: "high", name: "High" },
                    ],
                    active_subpack: "high",
                  },
                ],
                resource_packs: [],
              },
            })
          : previous(url, ...args),
      );

      await act(async () => {
        reconcileSocketMessage({
          type: "event",
          topic: `event:after_addon_${action}`,
          data: { server_name: "TestServer", result: { status: "success" } },
        });
      });

      expect(await screen.findByText("Changed Elsewhere")).toBeInTheDocument();
      await waitFor(() =>
        expect(screen.getByTitle("Active Subpack")).toHaveValue("high"),
      );
      expect(
        screen.queryByRole("button", { name: "Save Order" }),
      ).not.toBeInTheDocument();
    },
  );

  it("reorders active addons with arrow buttons, supports discard, and saves active load order", async () => {
    const previous = api.get.getMockImplementation();
    api.get.mockImplementation((url, ...args) =>
      url.endsWith("/addons")
        ? Promise.resolve({
            status: "success",
            addons: {
              behavior_packs: [
                {
                  uuid: "pack-a",
                  name: "Alpha Pack",
                  version: [1, 0, 0],
                  status: "ACTIVE",
                  subpacks: [],
                },
                {
                  uuid: "pack-b",
                  name: "Beta Pack",
                  version: [2, 1, 0],
                  status: "ACTIVE",
                  subpacks: [],
                },
                {
                  uuid: "pack-c",
                  name: "Gamma Pack",
                  version: [1, 2, 0],
                  status: "ACTIVE",
                  subpacks: [],
                },
                {
                  uuid: "pack-inactive",
                  name: "Dormant Pack",
                  version: [0, 9, 0],
                  status: "INACTIVE",
                  subpacks: [],
                },
              ],
              resource_packs: [],
            },
          })
        : previous(url, ...args),
    );

    render(<InstalledAddons />);

    expect(await screen.findByText("Alpha Pack")).toBeInTheDocument();
    expect(screen.getByText("Dormant Pack")).toBeInTheDocument();

    // Inactive packs must not have reorder arrow buttons
    expect(
      screen.queryByRole("button", { name: "Move Dormant Pack up" }),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: "Save Order" }),
    ).not.toBeInTheDocument();

    // Boundary arrow buttons are disabled
    expect(
      screen.getByRole("button", { name: "Move Alpha Pack up" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Move Gamma Pack down" }),
    ).toBeDisabled();

    // Move Alpha Pack down -> order becomes [pack-b, pack-a, pack-c]
    fireEvent.click(
      screen.getByRole("button", { name: "Move Alpha Pack down" }),
    );
    expect(screen.getByRole("button", { name: "Save Order" })).toBeEnabled();

    // Discard reverts unsaved order
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(
      screen.queryByRole("button", { name: "Save Order" }),
    ).not.toBeInTheDocument();

    // Move Gamma Pack straight to top -> order becomes [pack-c, pack-a, pack-b]
    fireEvent.click(
      screen.getByRole("button", { name: "Move Gamma Pack to top" }),
    );
    const saveButton = screen.getByRole("button", { name: "Save Order" });
    expect(saveButton).toBeEnabled();

    fireEvent.click(saveButton);
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/addon/reorder",
        {
          pack_type: "behavior",
          uuids: ["pack-c", "pack-a", "pack-b"],
        },
      ),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Save Order" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("filters installed addons by search and status and pauses reordering while searching", async () => {
    const previous = api.get.getMockImplementation();
    api.get.mockImplementation((url, ...args) =>
      url.endsWith("/addons")
        ? Promise.resolve({
            status: "success",
            addons: {
              behavior_packs: [
                {
                  uuid: "pack-a",
                  name: "Alpha Pack",
                  version: [1, 0, 0],
                  status: "ACTIVE",
                  subpacks: [],
                },
                {
                  uuid: "pack-b",
                  name: "Beta Pack",
                  version: [1, 0, 0],
                  status: "ACTIVE",
                  subpacks: [],
                },
                {
                  uuid: "pack-orphan",
                  name: "Missing Files Pack",
                  version: [1, 0, 0],
                  status: "ORPHANED",
                  subpacks: [],
                },
              ],
              resource_packs: [
                {
                  uuid: "res-1",
                  name: "HD Textures",
                  version: [3, 0, 0],
                  status: "ACTIVE",
                  subpacks: [],
                },
              ],
            },
          })
        : previous(url, ...args),
    );

    render(<InstalledAddons />);

    await screen.findByText("Alpha Pack");
    expect(screen.getByText("Orphaned")).toBeInTheDocument();

    // Filter to Inactive only
    fireEvent.click(screen.getByRole("button", { name: /Inactive \(1\)/ }));
    expect(screen.queryByText("Alpha Pack")).not.toBeInTheDocument();
    expect(screen.getByText("Missing Files Pack")).toBeInTheDocument();

    // Back to All, search for Alpha -> disables reorder arrows while filtered
    fireEvent.click(screen.getByRole("button", { name: /All \(3\)/ }));
    fireEvent.change(screen.getByLabelText("Filter installed addons"), {
      target: { value: "Alpha" },
    });
    expect(screen.getByText("Alpha Pack")).toBeInTheDocument();
    expect(screen.queryByText("Beta Pack")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Move Alpha Pack down" }),
    ).toBeDisabled();

    // Clear search and switch to Resource Packs tab
    fireEvent.click(screen.getByRole("button", { name: "Clear addon search" }));
    fireEvent.click(screen.getByRole("tab", { name: /Resource Packs/ }));
    expect(screen.getByText("HD Textures")).toBeInTheDocument();
  });

  it("sends batch payload for single addon disable with stop_start_server defaulting to false", async () => {
    render(<InstalledAddons />);
    await screen.findByText("Example Pack");

    fireEvent.click(screen.getByRole("button", { name: "Disable" }));

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/addon/disable",
        {
          addons: [{ pack_uuid: "pack-1", pack_type: "behavior" }],
          stop_start_server: false,
        },
      ),
    );
  });

  it("supports batch enable and uninstall for multiple selected addons with optional server restart", async () => {
    const previous = api.get.getMockImplementation();
    api.get.mockImplementation((url, ...args) =>
      url.endsWith("/addons")
        ? Promise.resolve({
            status: "success",
            addons: {
              behavior_packs: [
                {
                  uuid: "pack-1",
                  name: "Pack One",
                  version: [1, 0, 0],
                  status: "INACTIVE",
                  subpacks: [],
                },
                {
                  uuid: "pack-2",
                  name: "Pack Two",
                  version: [1, 0, 0],
                  status: "INACTIVE",
                  subpacks: [],
                },
              ],
              resource_packs: [],
            },
          })
        : previous(url, ...args),
    );

    render(<InstalledAddons />);
    await screen.findByText("Pack One");

    fireEvent.click(screen.getByLabelText("Select all visible addons"));
    fireEvent.click(screen.getByLabelText("Stop and restart server"));
    fireEvent.click(screen.getByRole("button", { name: /Enable Selected/ }));

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/addon/enable",
        {
          addons: [
            { pack_uuid: "pack-1", pack_type: "behavior" },
            { pack_uuid: "pack-2", pack_type: "behavior" },
          ],
          stop_start_server: true,
        },
      ),
    );

    fireEvent.click(screen.getByLabelText("Select Pack One"));
    fireEvent.click(screen.getByLabelText("Select Pack Two"));
    fireEvent.click(screen.getByRole("button", { name: /Uninstall Selected/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Uninstall 2" }));

    await waitFor(() =>
      expect(api.del).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/addon/uninstall",
        {
          body: {
            addons: [
              { pack_uuid: "pack-1", pack_type: "behavior" },
              { pack_uuid: "pack-2", pack_type: "behavior" },
            ],
            stop_start_server: true,
          },
        },
      ),
    );
  });
});
