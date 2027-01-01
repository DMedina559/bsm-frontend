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
      if (url === "/api/v1/servers") {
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
      if (url === "/api/v1/account") {
        return Promise.resolve(accessUser("admin", { username: "admin" }));
      }
      return Promise.resolve({});
    });

    api.get.mockImplementation((url) => {
      if (url === "/api/v1/players/get") {
        return Promise.resolve({
          status: "success",
          players: [
            {
              id: 1,
              xuid: "111",
              name: "GlobalPlayer1",
              alias: "Jordan",
              notes: "Founding builder",
              user_id: null,
              linked_username: null,
              is_online: false,
              online_servers: [],
              last_server: "Survival",
              last_seen_at: "2026-12-27T12:00:00+00:00",
              custom: {},
            },
            {
              id: 2,
              xuid: "222",
              name: "OnlinePlayer",
              alias: "Casey",
              notes: null,
              user_id: 2,
              linked_username: "casey_user",
              is_online: true,
              online_servers: ["Survival"],
              last_server: "Survival",
              last_seen_at: "2026-12-27T15:00:00+00:00",
              custom: {},
            },
          ],
        });
      }
      if (url === "/api/v1/users/list") {
        return Promise.resolve([
          { id: 1, username: "admin", role: "admin", is_active: true },
          { id: 2, username: "casey_user", role: "user", is_active: true },
        ]);
      }
      if (url.startsWith("/api/v1/players/1/history")) {
        return Promise.resolve({
          status: "success",
          player_id: 1,
          total_sessions: 2,
          total_playtime_seconds: 5400,
          per_server: [
            {
              server_name: "Survival",
              session_count: 1,
              total_playtime_seconds: 3600,
              last_seen_at: "2026-12-27T12:00:00+00:00",
            },
            {
              server_name: "Creative",
              session_count: 1,
              total_playtime_seconds: 1800,
              last_seen_at: "2026-12-26T10:30:00+00:00",
            },
          ],
          name_history: [
            {
              name: "OldGlobalTag",
              replaced_by: "GlobalPlayer1",
              changed_at: "2026-12-20T09:00:00+00:00",
            },
          ],
          sessions: [
            {
              id: 10,
              server_name: "Survival",
              connected_at: "2026-12-27T11:00:00+00:00",
              disconnected_at: "2026-12-27T12:00:00+00:00",
              duration_seconds: 3600,
              is_active: false,
              disconnect_reason: "server_exit",
            },
            {
              id: 9,
              server_name: "Creative",
              connected_at: "2026-12-26T10:00:00+00:00",
              disconnected_at: "2026-12-26T10:30:00+00:00",
              duration_seconds: 1800,
              is_active: false,
              disconnect_reason: "observed",
            },
          ],
        });
      }
      return Promise.resolve({});
    });
  });

  it("renders player list with aliases, online badges, linked users, and filters by alias/XUID", async () => {
    render(<GlobalPlayers />);

    await waitFor(() => {
      expect(screen.getByText("Global Player Database")).toBeInTheDocument();
      expect(screen.getByText("GlobalPlayer1")).toBeInTheDocument();
      expect(screen.getByText("OnlinePlayer")).toBeInTheDocument();
    });

    expect(screen.getByText("Jordan")).toBeInTheDocument();
    expect(screen.getByText("Casey")).toBeInTheDocument();
    expect(screen.getByText("@casey_user")).toBeInTheDocument();
    expect(screen.getByText(/Online · Survival/)).toBeInTheDocument();
    expect(screen.getByText("Showing 2 of 2")).toBeInTheDocument();

    const searchInput = screen.getByLabelText("Filter global players");
    fireEvent.change(searchInput, { target: { value: "Jordan" } });

    expect(screen.getByText("GlobalPlayer1")).toBeInTheDocument();
    expect(screen.queryByText("OnlinePlayer")).not.toBeInTheDocument();
    expect(screen.getByText("Showing 1 of 2")).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "nobody" } });
    expect(screen.getByText(/No players match "nobody"/)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Clear player search" }),
    );
    expect(screen.getByText("Showing 2 of 2")).toBeInTheDocument();

    // Quick status filter pills
    fireEvent.click(screen.getByRole("button", { name: /Online\s*1/i }));
    expect(screen.getByText("OnlinePlayer")).toBeInTheDocument();
    expect(screen.queryByText("GlobalPlayer1")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /All\s*2/i }));
    expect(screen.getByText("Showing 2 of 2")).toBeInTheDocument();
  });

  it("opens the Player Session History modal and shows playtime and sessions", async () => {
    render(<GlobalPlayers />);

    await waitFor(() =>
      expect(screen.getByText("GlobalPlayer1")).toBeInTheDocument(),
    );

    fireEvent.click(
      screen.getByRole("button", { name: "History for GlobalPlayer1" }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /Session History · GlobalPlayer1/,
    });
    expect(dialog).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("1h 30m")).toBeInTheDocument();
    });
    expect(screen.getByText("Playtime by Server")).toBeInTheDocument();
    expect(screen.getByText("Previous Gamertags")).toBeInTheDocument();
    expect(screen.getByText("OldGlobalTag")).toBeInTheDocument();
    expect(screen.getByText("1h · 1 session")).toBeInTheDocument();
    expect(screen.getByText("30m · 1 session")).toBeInTheDocument();
    expect(screen.getByText("Server stopped")).toBeInTheDocument();
    expect(
      api.get.mock.calls.some(([url]) =>
        url.startsWith("/api/v1/players/1/history"),
      ),
    ).toBe(true);
  });

  it("stages verified and pending players with alias/notes and saves via POST /api/v1/players/add", async () => {
    api.post.mockResolvedValue({
      status: "success",
      message: "Saved/updated 2 player(s).",
      applied: ["333", "PendingAlex"],
      skipped: [],
      failed: {},
    });

    render(<GlobalPlayers />);

    await waitFor(() =>
      expect(screen.getByText("GlobalPlayer1")).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Add Player" }));

    const nameInput = screen.getByLabelText("Player Name (Gamertag)");
    const xuidInput = screen.getByLabelText("XUID (Optional)");
    const aliasInput = screen.getByLabelText("Alias (Optional)");
    const notesInput = screen.getByLabelText("Admin Notes (Optional)");
    const addButton = screen.getByRole("button", { name: "Add" });

    fireEvent.change(nameInput, { target: { value: "Steve" } });
    fireEvent.change(xuidInput, { target: { value: "333" } });
    fireEvent.change(aliasInput, { target: { value: "Stevie" } });
    fireEvent.change(notesInput, { target: { value: "Trusted friend" } });
    fireEvent.click(addButton);

    // Pending player with no XUID
    fireEvent.change(nameInput, { target: { value: "PendingAlex" } });
    fireEvent.change(aliasInput, { target: { value: "Alexia" } });
    fireEvent.click(addButton);

    expect(screen.getByText("2 staged")).toBeInTheDocument();
    expect(screen.getByText("Steve")).toBeInTheDocument();
    expect(screen.getByText("PendingAlex")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Save \(2\)/ }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/api/v1/players/add", {
        players: [
          {
            name: "Steve",
            xuid: "333",
            alias: "Stevie",
            notes: "Trusted friend",
          },
          { name: "PendingAlex", alias: "Alexia" },
        ],
      });
    });

    await waitFor(() => {
      expect(screen.queryByText("2 staged")).not.toBeInTheDocument();
    });
  });

  it("rejects non-uint64 XUIDs on the add form", async () => {
    render(<GlobalPlayers />);

    await waitFor(() =>
      expect(screen.getByText("GlobalPlayer1")).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Add Player" }));

    const nameInput = screen.getByLabelText("Player Name (Gamertag)");
    const xuidInput = screen.getByLabelText("XUID (Optional)");
    const addButton = screen.getByRole("button", { name: "Add" });

    fireEvent.change(nameInput, { target: { value: "Steve" } });
    fireEvent.change(xuidInput, { target: { value: "not-a-number" } });
    fireEvent.click(addButton);

    expect(screen.queryByText("1 staged")).not.toBeInTheDocument();

    fireEvent.change(xuidInput, { target: { value: "18446744073709551616" } });
    fireEvent.click(addButton);

    expect(screen.queryByText("1 staged")).not.toBeInTheDocument();
  });

  it("opens the Edit Player modal, updates metadata by ID, and links BSM user", async () => {
    api.put.mockResolvedValue({
      status: "success",
      message: "Updated player 'RenamedPlayer1' (2535412345678901).",
      player: {
        id: 1,
        name: "RenamedPlayer1",
        xuid: "2535412345678901",
        alias: "Jordy",
        notes: "Updated note",
      },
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
    const modalAliasInput = screen.getByDisplayValue("Jordan");
    const modalNotesInput = screen.getByDisplayValue("Founding builder");

    // Reject invalid XUID in modal
    fireEvent.change(modalXuidInput, { target: { value: "bad-xuid" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      /unsigned 64-bit integer/,
    );
    expect(api.put).not.toHaveBeenCalled();

    // Submit valid updated fields + linked BSM user
    fireEvent.change(modalNameInput, { target: { value: "RenamedPlayer1" } });
    fireEvent.change(modalXuidInput, {
      target: { value: "2535412345678901" },
    });
    fireEvent.change(modalAliasInput, { target: { value: "Jordy" } });
    fireEvent.change(modalNotesInput, { target: { value: "Updated note" } });
    fireEvent.change(screen.getByLabelText("Linked BSM User Account"), {
      target: { value: "2" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith("/api/v1/players/1", {
        name: "RenamedPlayer1",
        xuid: "2535412345678901",
        alias: "Jordy",
        notes: "Updated note",
      });
      expect(api.put).toHaveBeenCalledWith("/api/v1/players/1/user", {
        user_id: 2,
      });
    });

    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Edit Player" }),
      ).not.toBeInTheDocument();
    });

    // Plain success writes use toasts rather than rendering a raw TaskOutcome panel
    expect(screen.queryByText("ONLINE SERVERS")).not.toBeInTheDocument();
  });

  it("removes single and multiple players by ID via DELETE /api/v1/players/remove", async () => {
    api.del.mockResolvedValue({
      status: "success",
      message: "Removed player(s).",
      applied: ["1"],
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
      expect(api.del).toHaveBeenCalledWith("/api/v1/players/remove", {
        body: { player_ids: [1] },
      });
    });

    // Multi-select bulk remove
    api.del.mockResolvedValue({
      status: "success",
      message: "Removed 2 player(s).",
      applied: ["2", "1"],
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
      expect(api.del).toHaveBeenCalledWith("/api/v1/players/remove", {
        body: { player_ids: [2, 1] },
      });
    });
  });

  it("merges imported versioned JSON (including pending and aliases) into staging", async () => {
    render(<GlobalPlayers />);

    await waitFor(() =>
      expect(screen.getByText("GlobalPlayer1")).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Add Player" }));

    fireEvent.change(screen.getByLabelText("Player Name (Gamertag)"), {
      target: { value: "ManualPlayer" },
    });
    fireEvent.change(screen.getByLabelText("XUID (Optional)"), {
      target: { value: "700" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText("1 staged")).toBeInTheDocument();

    const importInput = screen.getByLabelText(
      "Import global players JSON file",
    );
    const jsonText = JSON.stringify({
      version: 1,
      kind: "global-players",
      players: [
        { name: "ImportedOne", xuid: "800", alias: "Imp1" },
        { name: "ImportedPending", alias: "Imp2" },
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
    expect(screen.getByText("ImportedPending")).toBeInTheDocument();
  });

  it("hides management controls when user lacks player manage permissions", async () => {
    api.request.mockImplementation((url) => {
      if (url === "/api/v1/account") {
        return Promise.resolve(accessUser("user", { username: "viewer" }));
      }
      if (url === "/api/v1/servers") {
        return Promise.resolve({ status: "success", servers: [] });
      }
      return Promise.resolve({});
    });
    api.get.mockImplementation((url) => {
      if (url === "/api/v1/players/get") {
        return Promise.resolve({
          status: "success",
          players: [{ id: 1, xuid: "111", name: "GlobalPlayer1" }],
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
      if (url === "/api/v1/players/get") {
        return Promise.resolve({ status: "success", players: [] });
      }
      if (url === "/api/v1/account") {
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
        api.get.mock.calls.some(([url]) => url === "/api/v1/players/get"),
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
