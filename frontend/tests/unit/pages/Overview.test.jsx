import { accessUser } from "../../support/accessFixtures";
import { useServer } from "../../../src/contexts/ServerContext";
import { assertApiResponse } from "../../support/apiContract";
import { getPreferenceIdentity } from "../../../src/app/backendIdentity";
import { getSessionStorageKey } from "@bedrock-server-manager/storage";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "../../support/utils";
import Overview from "../../../src/pages/Overview";
import { vi, describe, it, expect, beforeEach } from "vitest";
import * as api from "../../support/httpFixtures";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

function Selection() {
  const { selectedServer } = useServer();
  return <output aria-label="Selected server">{selectedServer}</output>;
}

describe("Overview", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Mock servers fetch
    api.request.mockImplementation((url) => {
      if (url === "/api/v1/servers") {
        return Promise.resolve({
          status: "success",
          servers: [
            {
              name: "Server1",
              status: "stopped",
              version: "1.0",
              player_count: 0,
            },
            {
              name: "Server2",
              status: "running",
              version: "1.1",
              player_count: 5,
            },
          ],
        });
      }
      if (url === "/api/v1/account")
        return Promise.resolve(accessUser("admin", { username: "admin" }));
      return Promise.resolve({});
    });

    // Mock actions
    api.post.mockResolvedValue({ status: "success" });
  });

  it("selects the server before opening its monitor", async () => {
    window.history.replaceState({}, "", "/app/");
    render(
      <>
        <Overview />
        <Selection />
      </>,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Open Server2 monitor" }),
    );
    await waitFor(() => expect(window.location.pathname).toBe("/monitor"));
    expect(screen.getByLabelText("Selected server")).toHaveTextContent(
      "Server2",
    );
  });

  it("selects the server before opening a shortcut", async () => {
    window.history.replaceState({}, "", "/app/");
    render(
      <>
        <Overview />
        <Selection />
      </>,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "More options for Server2" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Properties", exact: true }),
    );
    await waitFor(() =>
      expect(window.location.pathname).toBe("/server-properties"),
    );
    expect(screen.getByLabelText("Selected server")).toHaveTextContent(
      "Server2",
    );
  });

  it("renders server list", async () => {
    render(<Overview />);
    await waitFor(() =>
      expect(screen.getByText("Server1")).toBeInTheDocument(),
    );
    expect(screen.getByText("Server2")).toBeInTheDocument();
    expect(screen.getByText("STOPPED")).toBeInTheDocument();
    expect(screen.getByText("RUNNING")).toBeInTheDocument();
  });

  it("handles start action", async () => {
    render(<Overview />);
    await waitFor(() =>
      expect(screen.getByText("Server1")).toBeInTheDocument(),
    );

    const startBtns = screen.getAllByTitle("Start Server");
    // Server1 is first (Server1)
    const btn = startBtns[0];
    fireEvent.click(btn);

    // api.post params: url, body, options
    // handleAction calls post(`/api/v1/server/${serverName}/${action}`)
    // post helper: post(url, body, options)
    // If body is undefined, it might pass undefined.
    // Overview.jsx calls post with 1 argument.
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("/api/v1/server/Server1/start"),
    );
  });
  it("shows only actions appropriate to each server state", async () => {
    render(<Overview />);
    await waitFor(() =>
      expect(screen.getByText("Server1")).toBeInTheDocument(),
    );
    expect(screen.getAllByTitle("Start Server")).toHaveLength(1);
    expect(screen.getAllByTitle("Stop Server")).toHaveLength(1);
    expect(screen.getAllByTitle("Restart Server")).toHaveLength(1);
    expect(screen.getAllByTitle("Update Server")).toHaveLength(2);
    expect(screen.getAllByTitle("Send Command")).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: "Send command to Server1" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Send command to Server2" }),
    ).toBeEnabled();
  });

  it("defaults to grid and lets users change the saved layout", async () => {
    localStorage.removeItem("bsm.overview-layout.v1");
    render(<Overview />);
    await waitFor(() =>
      expect(screen.getByText("Server1")).toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: "Grid" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "List" }));
    expect(screen.getByRole("button", { name: "List" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      JSON.parse(
        localStorage.getItem(
          getSessionStorageKey(
            getPreferenceIdentity({ username: "admin" }),
            "preference:overviewLayout",
          ),
        ),
      ).value,
    ).toBe("list");
    expect(document.querySelector(".overview-layout-list")).toBeInTheDocument();
  });

  it("shows the branded intro and three fleet metrics", async () => {
    render(<Overview />);
    await waitFor(() =>
      expect(screen.getByText("Server1")).toBeInTheDocument(),
    );
    expect(
      screen.getByRole("region", { name: "Fleet status" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Managed servers")).toBeInTheDocument();
    expect(screen.getByText("Players online")).toBeInTheDocument();
    expect(document.querySelector(".overview-intro")).toBeInTheDocument();
  });
  it("shows the backend lifecycle outcome instead of an assumed start", async () => {
    const response = {
      status: "success",
      server_name: "Server1",
      outcome: "already_running",
      message: "Server is already running.",
    };
    assertApiResponse("POST", "/api/v1/server/Server1/start", response);
    api.post.mockResolvedValue(response);
    render(<Overview />);
    await screen.findByText("Server1");
    fireEvent.click(screen.getByTitle("Start Server"));
    expect(await screen.findByText(response.message)).toBeInTheDocument();
  });

  it("lets users toggle optional server card fields while keeping mandatory fields locked", async () => {
    render(<Overview />);
    await screen.findByText("Server1");

    const card = screen.getByRole("article", { name: "Server1 server" });
    expect(within(card).getByText("Last Player")).toBeInTheDocument();
    expect(within(card).getByText("Version")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Fields" }));
    const statusCheckbox = screen.getByLabelText(/Name & Status/);
    const playersCheckbox = screen.getByLabelText(/Online Players/);
    const lastPlayerCheckbox = screen.getByLabelText("Last Player Activity");
    const versionCheckbox = screen.getByLabelText("Version");

    expect(statusCheckbox).toBeDisabled();
    expect(statusCheckbox).toBeChecked();
    expect(playersCheckbox).toBeDisabled();
    expect(playersCheckbox).toBeChecked();

    fireEvent.click(lastPlayerCheckbox);
    fireEvent.click(versionCheckbox);

    expect(within(card).queryByText("Last Player")).not.toBeInTheDocument();
    expect(within(card).queryByText("Version")).not.toBeInTheDocument();
    // Mandatory Players row stays visible
    expect(within(card).getByText("Players")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(within(card).getByText("Last Player")).toBeInTheDocument();
    expect(within(card).getByText("Version")).toBeInTheDocument();
  });

  it("shows a critical red alert banner and recovery actions for unmanaged running servers", async () => {
    api.request.mockImplementation((url) => {
      if (url === "/api/v1/servers") {
        return Promise.resolve({
          status: "success",
          servers: [
            {
              name: "RogueServer",
              status: "RUNNING",
              version: "1.26.71",
              player_count: 0,
              players: [],
              players_available: false,
              process_owned: false,
              command_available: false,
              unmanaged: true,
            },
          ],
        });
      }
      if (url === "/api/v1/account")
        return Promise.resolve(accessUser("admin", { username: "admin" }));
      return Promise.resolve({});
    });

    render(<Overview />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      'Critical: "RogueServer" is running outside Bedrock Server Manager',
    );
    expect(alert).toHaveTextContent(
      /Console commands, live backups.*ban & kick enforcement, live player tracking, and real-time logs will not work/i,
    );
    expect(alert).toHaveTextContent(/systemd/i);

    const card = screen.getByRole("article", { name: "RogueServer server" });
    expect(within(card).getByText("UNMANAGED")).toBeInTheDocument();

    fireEvent.click(
      within(alert).getByRole("button", { name: "Stop Process" }),
    );
    const confirmStop = await screen.findByRole("button", {
      name: "Stop process",
    });
    fireEvent.click(confirmStop);

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("/api/v1/server/RogueServer/stop"),
    );

    fireEvent.click(
      within(alert).getByRole("button", { name: "Restart under BSM" }),
    );
    const restartDialog = await screen.findByRole("dialog");
    fireEvent.click(
      within(restartDialog).getByRole("button", { name: "Restart under BSM" }),
    );

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/server/RogueServer/restart",
      ),
    );
  });
});
