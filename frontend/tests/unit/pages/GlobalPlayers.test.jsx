import { render, screen, waitFor, fireEvent } from "../../support/utils";
import { accessUser } from "../../support/accessFixtures";
import GlobalPlayers from "../../../src/pages/GlobalPlayers";
import { vi, describe, it, expect, beforeEach } from "vitest";
import * as api from "../../support/httpFixtures";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

describe("GlobalPlayers", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    api.request.mockImplementation((url) => {
      if (url === "/api/servers") {
        return Promise.resolve({
          status: "success",
          servers: [
            {
              name: "Survival",
              status: "RUNNING",
              version: "1.21.0",
              player_count: 1,
              players: [{ xuid: "222", name: "OnlinePlayer" }],
            },
          ],
        });
      }
      if (url === "/api/account") {
        return Promise.resolve(accessUser("admin", { username: "admin" }));
      }
      return Promise.resolve({});
    });

    api.get.mockImplementation((url) => {
      if (url === "/api/players/get") {
        return Promise.resolve({
          status: "success",
          players: [
            { xuid: "111", name: "GlobalPlayer1" },
            { xuid: "222", name: "OnlinePlayer" },
          ],
        });
      }
      return Promise.resolve({});
    });
  });

  it("renders player list with online badges and filters by search", async () => {
    render(<GlobalPlayers />);

    await waitFor(() => {
      expect(screen.getByText("Global Player Database")).toBeInTheDocument();
      expect(screen.getByText("GlobalPlayer1")).toBeInTheDocument();
      expect(screen.getByText("OnlinePlayer")).toBeInTheDocument();
    });

    expect(screen.getByText("Online")).toBeInTheDocument();
    expect(screen.getByText("Showing 2 of 2")).toBeInTheDocument();

    const searchInput = screen.getByLabelText("Filter global players");
    fireEvent.change(searchInput, { target: { value: "111" } });

    expect(screen.getByText("GlobalPlayer1")).toBeInTheDocument();
    expect(screen.queryByText("OnlinePlayer")).not.toBeInTheDocument();
    expect(screen.getByText("Showing 1 of 2")).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "nobody" } });
    expect(screen.getByText(/No players match "nobody"/)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Clear player search" }),
    );
    expect(screen.getByText("Showing 2 of 2")).toBeInTheDocument();
  });

  it("stages multiple players from the form and saves as structured PlayerPayload objects", async () => {
    api.post.mockResolvedValue({
      status: "success",
      message: "Saved/updated 2 player(s).",
      applied: ["333", "444"],
      skipped: [],
      failed: {},
    });

    render(<GlobalPlayers />);

    await waitFor(() =>
      expect(screen.getByText("GlobalPlayer1")).toBeInTheDocument(),
    );

    const nameInput = screen.getByLabelText("Player Name (Gamertag)");
    const xuidInput = screen.getByLabelText("XUID");
    const addButton = screen.getByRole("button", { name: "Add" });

    fireEvent.change(nameInput, { target: { value: "Steve" } });
    fireEvent.change(xuidInput, { target: { value: "333" } });
    fireEvent.click(addButton);

    fireEvent.change(nameInput, { target: { value: "Alex" } });
    fireEvent.change(xuidInput, { target: { value: "444" } });
    fireEvent.click(addButton);

    expect(screen.getByText("2 staged")).toBeInTheDocument();
    expect(screen.getByText("Steve")).toBeInTheDocument();
    expect(screen.getByText("Alex")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Save \(2\)/ }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/api/players/add", {
        players: [
          { name: "Steve", xuid: "333" },
          { name: "Alex", xuid: "444" },
        ],
      });
    });

    await waitFor(() => {
      expect(screen.queryByText("2 staged")).not.toBeInTheDocument();
    });
  });

  it("flags unchanged existing players when re-staged and handles partial batch responses", async () => {
    api.post.mockResolvedValue({
      status: "partial",
      message: "Saved/updated 1 player(s); 1 unchanged.",
      applied: ["555"],
      skipped: ["111"],
      failed: {},
    });

    render(<GlobalPlayers />);

    await waitFor(() =>
      expect(screen.getByText("GlobalPlayer1")).toBeInTheDocument(),
    );

    const nameInput = screen.getByLabelText("Player Name (Gamertag)");
    const xuidInput = screen.getByLabelText("XUID");
    const addButton = screen.getByRole("button", { name: "Add" });

    fireEvent.change(nameInput, { target: { value: "Builder" } });
    fireEvent.change(xuidInput, { target: { value: "555" } });
    fireEvent.click(addButton);

    fireEvent.change(nameInput, { target: { value: "GlobalPlayer1" } });
    fireEvent.change(xuidInput, { target: { value: "111" } });
    fireEvent.click(addButton);

    expect(screen.getByText("2 staged")).toBeInTheDocument();
    expect(screen.getByText("Unchanged")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Save \(2\)/ }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/api/players/add", {
        players: [
          { name: "Builder", xuid: "555" },
          { name: "GlobalPlayer1", xuid: "111" },
        ],
      });
    });
  });

  it("rejects non-uint64 XUIDs on the add form", async () => {
    render(<GlobalPlayers />);

    await waitFor(() =>
      expect(screen.getByText("GlobalPlayer1")).toBeInTheDocument(),
    );

    const nameInput = screen.getByLabelText("Player Name (Gamertag)");
    const xuidInput = screen.getByLabelText("XUID");
    const addButton = screen.getByRole("button", { name: "Add" });

    fireEvent.change(nameInput, { target: { value: "Steve" } });
    fireEvent.change(xuidInput, { target: { value: "not-a-number" } });
    fireEvent.click(addButton);

    expect(screen.queryByText("1 staged")).not.toBeInTheDocument();

    fireEvent.change(xuidInput, { target: { value: "18446744073709551616" } });
    fireEvent.click(addButton);

    expect(screen.queryByText("1 staged")).not.toBeInTheDocument();
  });

  it("opens the Edit Player modal, validates XUID, and updates via PUT /api/players/{xuid}", async () => {
    api.put.mockResolvedValue({
      status: "success",
      message: "Updated player 'RenamedPlayer1' (2535412345678901).",
      player: { name: "RenamedPlayer1", xuid: "2535412345678901" },
    });

    render(<GlobalPlayers />);

    await waitFor(() =>
      expect(screen.getByText("GlobalPlayer1")).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit GlobalPlayer1" }));

    const dialog = screen.getByRole("dialog", { name: "Edit Player" });
    expect(dialog).toBeInTheDocument();

    const modalNameInput = screen.getByDisplayValue("GlobalPlayer1");
    const modalXuidInput = screen.getByDisplayValue("111");

    // Reject invalid XUID in modal
    fireEvent.change(modalXuidInput, { target: { value: "bad-xuid" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      /unsigned 64-bit integer/,
    );
    expect(api.put).not.toHaveBeenCalled();

    // Submit valid updated gamertag + XUID
    fireEvent.change(modalNameInput, { target: { value: "RenamedPlayer1" } });
    fireEvent.change(modalXuidInput, {
      target: { value: "2535412345678901" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith("/api/players/111", {
        name: "RenamedPlayer1",
        xuid: "2535412345678901",
      });
    });

    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Edit Player" }),
      ).not.toBeInTheDocument();
    });
  });

  it("removes a single player and supports multi-select bulk removal via DELETE /api/players/remove", async () => {
    api.del.mockResolvedValue({
      status: "success",
      message: "Removed player(s).",
      applied: ["111"],
      skipped: [],
      failed: {},
    });

    render(<GlobalPlayers />);

    await waitFor(() =>
      expect(screen.getByText("GlobalPlayer1")).toBeInTheDocument(),
    );

    // Single-row remove
    fireEvent.click(
      screen.getByRole("button", { name: "Remove GlobalPlayer1" }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Remove player" }),
    );

    await waitFor(() => {
      expect(api.del).toHaveBeenCalledWith("/api/players/remove", {
        body: { players: ["111"] },
      });
    });

    // Multi-select bulk remove
    api.del.mockResolvedValue({
      status: "success",
      message: "Removed 2 player(s).",
      applied: ["222", "111"],
      skipped: [],
      failed: {},
    });

    fireEvent.click(screen.getByLabelText("Select all players"));
    expect(screen.getByText("2 selected")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Remove Selected \(2\)/ }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Remove 2" }));

    await waitFor(() => {
      expect(api.del).toHaveBeenCalledWith("/api/players/remove", {
        body: { players: ["222", "111"] },
      });
    });
  });

  it("merges imported versioned JSON into staging without replacing existing staged entries", async () => {
    render(<GlobalPlayers />);

    await waitFor(() =>
      expect(screen.getByText("GlobalPlayer1")).toBeInTheDocument(),
    );

    // Stage one player manually first
    fireEvent.change(screen.getByLabelText("Player Name (Gamertag)"), {
      target: { value: "ManualPlayer" },
    });
    fireEvent.change(screen.getByLabelText("XUID"), {
      target: { value: "700" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText("1 staged")).toBeInTheDocument();

    // Import a versioned BSM JSON file — should merge, not replace
    const importInput = screen.getByLabelText(
      "Import global players JSON file",
    );
    const jsonText = JSON.stringify({
      version: 1,
      kind: "global-players",
      players: [
        { name: "ImportedOne", xuid: "800" },
        { name: "ImportedTwo", xuid: "900" },
      ],
    });
    const file = new File([jsonText], "players.json", {
      type: "application/json",
    });
    Object.defineProperty(file, "text", {
      value: () => Promise.resolve(jsonText),
    });

    fireEvent.change(importInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText("3 staged")).toBeInTheDocument();
    });
    expect(screen.getByText("ManualPlayer")).toBeInTheDocument();
    expect(screen.getByText("ImportedOne")).toBeInTheDocument();
    expect(screen.getByText("ImportedTwo")).toBeInTheDocument();
  });

  it("hides management controls when user lacks player manage permissions", async () => {
    api.request.mockImplementation((url) => {
      if (url === "/api/account") {
        return Promise.resolve(accessUser("user", { username: "viewer" }));
      }
      if (url === "/api/servers") {
        return Promise.resolve({ status: "success", servers: [] });
      }
      return Promise.resolve({});
    });
    api.get.mockImplementation((url) => {
      if (url === "/api/players/get") {
        return Promise.resolve({
          status: "success",
          players: [{ xuid: "111", name: "GlobalPlayer1" }],
        });
      }
      return Promise.resolve({});
    });

    render(<GlobalPlayers />);

    await waitFor(() => {
      expect(screen.getByText("GlobalPlayer1")).toBeInTheDocument();
      expect(
        screen.queryByLabelText("Player Name (Gamertag)"),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.queryByRole("button", { name: "Scan server logs for players" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Edit GlobalPlayer1" }),
    ).not.toBeInTheDocument();
  });

  it("shows partial scan results and per-server failures", async () => {
    api.get.mockImplementation((url) => {
      if (url === "/api/players/get") {
        return Promise.resolve({ status: "success", players: [] });
      }
      if (url === "/api/account") {
        return Promise.resolve(accessUser("admin", { username: "admin" }));
      }
      return Promise.resolve({ status: "success", servers: [] });
    });
    api.put.mockResolvedValue({
      status: "partial",
      message: "One server could not be scanned.",
      details: {
        scan_errors: [
          {
            server: "Survival",
            error: { code: "file_error", message: "Log unavailable" },
          },
        ],
      },
    });
    render(<GlobalPlayers />);
    await waitFor(() =>
      expect(
        api.get.mock.calls.some(([url]) => url === "/api/players/get"),
      ).toBe(true),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Scan server logs for players" }),
    );
    await waitFor(() =>
      expect(
        screen.getByText(/Operation partially completed/),
      ).toBeInTheDocument(),
    );
    expect(screen.getByText("Log unavailable")).toBeInTheDocument();
    expect(screen.getByText("Survival")).toBeInTheDocument();
  });
});
