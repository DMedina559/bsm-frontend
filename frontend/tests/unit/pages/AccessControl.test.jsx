import { render, screen, fireEvent, waitFor } from "../../support/utils";
import AccessControl from "../../../src/pages/AccessControl";
import { vi, describe, it, expect, beforeEach } from "vitest";
import * as api from "../../support/httpFixtures";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

describe("AccessControl", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem("selectedServer", "TestServer");

    api.request.mockImplementation((url) => {
      if (url === "/api/v1/servers")
        return Promise.resolve({
          status: "success",
          servers: [
            {
              name: "TestServer",
              players: [{ name: "Steve", xuid: "" }],
            },
          ],
        });
      if (url === "/api/v1/account")
        return Promise.resolve({ username: "admin", role: "admin" });
      return Promise.resolve({});
    });

    api.get.mockImplementation((url) => {
      if (url.includes("/players/get")) {
        return Promise.resolve({
          status: "success",
          players: [
            { name: "Player1", xuid: "1111111111111111" },
            { name: "Steve", xuid: "2222222222222222" },
            { name: "Alex", xuid: "3333333333333333" },
          ],
        });
      }
      if (url.includes("/allowlist/get")) {
        return Promise.resolve({
          status: "success",
          players: [{ name: "Player1", ignoresPlayerLimit: false }],
        });
      }
      if (url.includes("/permissions/get")) {
        return Promise.resolve({
          status: "success",
          permissions: [
            { xuid: "123", name: "AdminPlayer", permission_level: "operator" },
            {
              xuid: "3333333333333333",
              name: "Unknown",
              permission_level: "member",
            },
          ],
        });
      }
      if (url.includes("/bans/get")) {
        return Promise.resolve({
          status: "success",
          bans: [],
        });
      }
      return Promise.resolve({});
    });

    api.post.mockResolvedValue({
      status: "success",
      server_name: "TestServer",
      message: "ok",
      applied: ["NewPlayer"],
      skipped: [],
      failed: {},
    });
    api.put.mockResolvedValue({
      status: "success",
      server_name: "TestServer",
      message: "ok",
      applied: ["2222222222222222"],
      skipped: [],
      failed: {},
    });
  });

  it("scans players using the OpenAPI PUT operation", async () => {
    api.put.mockResolvedValue({ status: "success" });
    render(<AccessControl />);
    await waitFor(() =>
      expect(screen.getByText("Player1")).toBeInTheDocument(),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "More access control actions" }),
    );
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Scan logs for players" }),
    );
    await waitFor(() =>
      expect(api.put).toHaveBeenCalledWith("/api/v1/players/scan"),
    );
    expect(api.post).not.toHaveBeenCalledWith("/api/v1/players/scan");
  });

  it("renders allowlist enriched with global player XUID", async () => {
    render(<AccessControl />);

    expect(await screen.findByText("Player1")).toBeInTheDocument();
    expect(await screen.findByText("1111111111111111")).toBeInTheDocument();
  });

  it("switches to permissions tab and resolves unknown names from global players", async () => {
    render(<AccessControl />);

    await screen.findByText("Player1");
    fireEvent.click(screen.getByText("Permissions"));

    expect(await screen.findByText("AdminPlayer")).toBeInTheDocument();
    expect(await screen.findByText("Alex")).toBeInTheDocument();
  });

  it("stages multiple players and saves them to allowlist in a single batch", async () => {
    render(<AccessControl />);

    await screen.findByText("Player1");

    const input = screen.getByPlaceholderText("Enter Gamertag to allow...");
    fireEvent.change(input, { target: { value: "NewPlayer" } });

    const addBtn = screen.getByRole("button", { name: "Add" });
    await waitFor(() => {
      expect(addBtn).not.toBeDisabled();
    });

    fireEvent.click(addBtn);
    expect(api.post).not.toHaveBeenCalled();
    expect(screen.getByText("Pending additions")).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "SecondPlayer" } });
    fireEvent.click(addBtn);

    fireEvent.click(screen.getByRole("button", { name: "Save (2)" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/allowlist/add",
        {
          players: [
            { name: "NewPlayer", ignoresPlayerLimit: false },
            { name: "SecondPlayer", ignoresPlayerLimit: false },
          ],
        },
      );
    });
  });

  it("auto-fills gamertag and XUID from global player autocomplete on permissions and bans", async () => {
    render(<AccessControl />);
    await screen.findByText("Player1");

    fireEvent.click(screen.getByText("Permissions"));
    await screen.findByText("AdminPlayer");

    const nameInput = screen.getByPlaceholderText("Enter Gamertag...");
    fireEvent.focus(nameInput);
    fireEvent.change(nameInput, { target: { value: "Ste" } });

    const suggestion = await screen.findByRole("button", { name: /Steve/ });
    fireEvent.mouseDown(suggestion);

    expect(nameInput).toHaveValue("Steve");
    expect(screen.getByPlaceholderText("Enter XUID...")).toHaveValue(
      "2222222222222222",
    );

    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(api.post).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Save (1)" }));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/permissions/set",
        {
          players: [
            {
              xuid: "2222222222222222",
              name: "Steve",
              permission: "member",
            },
          ],
        },
      ),
    );
  });

  it("supports toggling ignore player limit in known players and per-row on allowlist, and keeps permissions select-only", async () => {
    api.del.mockResolvedValue({
      status: "success",
      server_name: "TestServer",
      message: "ok",
      applied: ["Player1"],
      skipped: [],
      failed: {},
    });
    render(<AccessControl />);
    await screen.findByText("Player1");
    await screen.findByText("1111111111111111");

    // Expand Known Players panel
    fireEvent.click(screen.getByRole("button", { name: /Known Players/ }));
    expect(
      screen.getByRole("link", { name: "Manage Global Players" }),
    ).toHaveAttribute("href", "/global-players");

    // Toggle Ignore Player Limit inside Known Players and stage Steve
    const ignoreCheckboxes = screen.getAllByLabelText("Ignore Player Limit");
    fireEvent.click(ignoreCheckboxes[ignoreCheckboxes.length - 1]);
    fireEvent.click(screen.getByRole("button", { name: "Allow Steve" }));
    expect(api.post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save (1)" }));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/allowlist/add",
        {
          players: [
            {
              name: "Steve",
              ignoresPlayerLimit: true,
              xuid: "2222222222222222",
            },
          ],
        },
      ),
    );

    // Toggle Ignore Player Limit directly on an existing allowlist row
    api.post.mockClear();
    api.post.mockResolvedValueOnce({
      status: "skipped",
      server_name: "TestServer",
      message: "skipped",
      applied: [],
      skipped: ["Player1"],
      failed: {},
    });
    api.post.mockResolvedValueOnce({
      status: "success",
      server_name: "TestServer",
      message: "ok",
      applied: ["Player1"],
      skipped: [],
      failed: {},
    });
    fireEvent.click(screen.getByLabelText("Ignore player limit for Player1"));
    await waitFor(() =>
      expect(api.del).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/allowlist/remove",
        { body: { players: ["Player1"] } },
      ),
    );
    await waitFor(() =>
      expect(api.post).toHaveBeenLastCalledWith(
        "/api/v1/server/TestServer/allowlist/add",
        {
          players: [
            {
              name: "Player1",
              ignoresPlayerLimit: true,
              xuid: "1111111111111111",
            },
          ],
        },
      ),
    );

    // On Permissions tab, selecting a known player only fills the form (does not auto-write permissions.json)
    api.put.mockClear();
    fireEvent.click(screen.getByText("Permissions"));
    await screen.findByText("AdminPlayer");

    fireEvent.click(screen.getByRole("button", { name: "Select Steve" }));
    expect(screen.getByPlaceholderText("Enter Gamertag...")).toHaveValue(
      "Steve",
    );
    expect(screen.getByPlaceholderText("Enter XUID...")).toHaveValue(
      "2222222222222222",
    );
    expect(api.put).not.toHaveBeenCalled();

    // Switch to Bans tab and select Alex to pre-fill ban form
    fireEvent.click(screen.getByText("Bans"));
    await waitFor(() =>
      expect(
        screen.getByPlaceholderText("Enter Gamertag to ban..."),
      ).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Select Alex" }));
    expect(screen.getByPlaceholderText("Enter Gamertag to ban...")).toHaveValue(
      "Alex",
    );
    expect(screen.getByPlaceholderText("Enter XUID...")).toHaveValue(
      "3333333333333333",
    );
  });

  it("supports bulk permission updates across multiple selected rows", async () => {
    render(<AccessControl />);
    await screen.findByText("Player1");

    fireEvent.click(screen.getByText("Permissions"));
    await screen.findByText("AdminPlayer");

    fireEvent.click(screen.getByLabelText("Select all entries"));
    fireEvent.change(screen.getByLabelText("Bulk permission level"), {
      target: { value: "visitor" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Apply to Selected (2)" }),
    );

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/permissions/set",
        {
          players: [
            { xuid: "123", name: "AdminPlayer", permission: "visitor" },
            {
              xuid: "3333333333333333",
              name: "Alex",
              permission: "visitor",
            },
          ],
        },
      ),
    );
  });

  it("enriches online players modal with global XUID and allows using a player in the form", async () => {
    render(<AccessControl />);
    await screen.findByText("Player1");
    await screen.findByText("1111111111111111");

    fireEvent.click(screen.getByText("Bans"));
    await waitFor(() =>
      expect(
        screen.getByPlaceholderText("Enter Gamertag to ban..."),
      ).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: /Online \(1\)/ }));
    expect(await screen.findByText("2222222222222222")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Use in form" }));
    expect(screen.getByPlaceholderText("Enter Gamertag to ban...")).toHaveValue(
      "Steve",
    );
    expect(screen.getByPlaceholderText("Enter XUID...")).toHaveValue(
      "2222222222222222",
    );
  });

  it("merges imported allowlist JSON into staging without replacing existing staged entries", async () => {
    render(<AccessControl />);
    await screen.findByText("Player1");

    // Stage one allowlist player manually first
    fireEvent.change(
      screen.getByPlaceholderText("Enter Gamertag to allow..."),
      { target: { value: "ManualAllow" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText("1 staged")).toBeInTheDocument();

    // Import versioned BSM allowlist JSON — should merge with ManualAllow
    const importInput = screen.getByLabelText("Import allowlist JSON file");
    const jsonText = JSON.stringify({
      version: 1,
      kind: "allowlist",
      server: "TestServer",
      players: [
        { name: "ImportedAllow", xuid: "4444", ignoresPlayerLimit: true },
      ],
    });
    const file = new File([jsonText], "allowlist.json", {
      type: "application/json",
    });
    Object.defineProperty(file, "text", {
      value: () => Promise.resolve(jsonText),
    });

    fireEvent.change(importInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText("2 staged")).toBeInTheDocument();
    });
    expect(screen.getByText("ManualAllow")).toBeInTheDocument();
    expect(screen.getByText("ImportedAllow")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Save \(2\)/ }));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/allowlist/add",
        {
          players: [
            { name: "ManualAllow", ignoresPlayerLimit: false },
            {
              name: "ImportedAllow",
              ignoresPlayerLimit: true,
              xuid: "4444",
            },
          ],
        },
      ),
    );
  });

  it("removes single and multiple server permissions via DELETE /permissions/remove", async () => {
    api.del.mockResolvedValue({
      status: "success",
      server_name: "TestServer",
      message: "Removed permissions.",
      applied: ["123"],
      skipped: [],
      failed: {},
    });

    render(<AccessControl />);
    await screen.findByText("Player1");

    fireEvent.click(screen.getByText("Permissions"));
    await screen.findByText("AdminPlayer");

    // Single-row remove
    const removeButtons = screen.getAllByRole("button", {
      name: "Remove from permissions",
    });
    fireEvent.click(removeButtons[0]);
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));

    await waitFor(() =>
      expect(api.del).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/permissions/remove",
        {
          body: { players: ["123"] },
        },
      ),
    );

    // Multi-select bulk remove
    api.del.mockResolvedValue({
      status: "success",
      server_name: "TestServer",
      message: "Removed permissions for 2 player(s).",
      applied: ["123", "3333333333333333"],
      skipped: [],
      failed: {},
    });

    fireEvent.click(screen.getByLabelText("Select all entries"));
    fireEvent.click(
      screen.getByRole("button", { name: /Remove Selected \(2\)/ }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Remove 2" }));

    await waitFor(() =>
      expect(api.del).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/permissions/remove",
        {
          body: { players: ["123", "3333333333333333"] },
        },
      ),
    );
  });

  it("shows alias sublabels across allowlist, permissions, and bans, filters by alias, and submits optional alias on allowlist add", async () => {
    api.get.mockImplementation((url) => {
      if (url.includes("/players/get")) {
        return Promise.resolve({
          status: "success",
          players: [
            {
              id: 1,
              name: "Player1",
              xuid: "1111111111111111",
              alias: "Sam",
              notes: "VIP member",
              linked_username: "sam_account",
            },
          ],
        });
      }
      if (url.includes("/allowlist/get")) {
        return Promise.resolve({
          status: "success",
          players: [
            { name: "Player1", ignoresPlayerLimit: false, alias: "Sam" },
          ],
        });
      }
      if (url.includes("/permissions/get")) {
        return Promise.resolve({
          status: "success",
          permissions: [
            {
              xuid: "1111111111111111",
              name: "Player1",
              permission_level: "operator",
              alias: "Sam",
            },
          ],
        });
      }
      if (url.includes("/bans/get")) {
        return Promise.resolve({
          status: "success",
          bans: [
            {
              xuid: "1111111111111111",
              player_name: "Player1",
              reason: "Test",
              alias: "Sam",
            },
          ],
        });
      }
      return Promise.resolve({});
    });

    render(<AccessControl />);

    expect(await screen.findByText("Sam")).toBeInTheDocument();
    expect(screen.getByText("@sam_account")).toBeInTheDocument();
    const noteButton = screen.getByRole("button", {
      name: "View note for Player1",
    });
    expect(noteButton).toBeInTheDocument();

    // Clicking the Note badge opens the Player Note modal and supports inline editing
    fireEvent.click(noteButton);
    expect(
      await screen.findByRole("dialog", { name: /Player Note/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("VIP member")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Edit Note/ }));
    fireEvent.change(screen.getByLabelText("Administrative Note"), {
      target: { value: "Updated VIP note" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Note/ }));

    await waitFor(() =>
      expect(api.put).toHaveBeenCalledWith("/api/v1/players/1", {
        name: "Player1",
        xuid: "1111111111111111",
        alias: "Sam",
        notes: "Updated VIP note",
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: /Player Note/ }),
      ).not.toBeInTheDocument(),
    );

    // Filter allowlist table by alias
    const filterInput = screen.getByLabelText("Filter allowlist");
    fireEvent.change(filterInput, { target: { value: "Sam" } });
    expect(screen.getByText("Player1")).toBeInTheDocument();

    // Add a pre-XUID player to allowlist with an optional alias
    fireEvent.change(
      screen.getByPlaceholderText("Enter Gamertag to allow..."),
      {
        target: { value: "NewKid" },
      },
    );
    fireEvent.change(screen.getByLabelText("Alias (Optional)"), {
      target: { value: "Jamie" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    fireEvent.click(screen.getByRole("button", { name: "Save (1)" }));

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/allowlist/add",
        {
          players: [
            {
              name: "NewKid",
              ignoresPlayerLimit: false,
              alias: "Jamie",
            },
          ],
        },
      ),
    );

    // Permissions and Bans tabs also display alias sublabels
    fireEvent.click(screen.getByText("Permissions"));
    expect(await screen.findByText("Sam")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Bans"));
    expect(await screen.findByText("Sam")).toBeInTheDocument();
  });
});
