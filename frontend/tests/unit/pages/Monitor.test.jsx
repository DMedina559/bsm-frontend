import { accessUser } from "../../support/accessFixtures";
import { render, screen, waitFor } from "../../support/utils";
import { fireEvent } from "@testing-library/react";
import Monitor from "../../../src/pages/Monitor";
import { vi, describe, it, expect, beforeEach } from "vitest";
import * as api from "../../support/httpFixtures";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

// Mock Recharts to avoid complex SVG rendering issues
vi.mock("recharts", async () => {
  const OriginalModule = await vi.importActual("recharts");
  return {
    ...OriginalModule,
    ResponsiveContainer: ({ children }) => (
      <div className="recharts-responsive-container">{children}</div>
    ),
    AreaChart: () => <div data-testid="area-chart" />,
    Area: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
  };
});

describe("Monitor", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default mocks
    api.request.mockImplementation((url) => {
      if (url === "/api/v1/servers") {
        return Promise.resolve({
          status: "success",
          servers: [{ name: "TestServer", status: "running" }],
        });
      }
      if (url === "/api/v1/account")
        return Promise.resolve(accessUser("admin", { username: "admin" }));
      return Promise.resolve({});
    });

    api.get.mockImplementation((url) => {
      if (url.includes("/process_info")) {
        return Promise.resolve({
          status: "success",
          process_info: {
            pid: 12345,
            uptime: "1h 30m",
            cpu_percent: 10.5,
            memory_mb: 2048,
          },
        });
      }
      if (url.startsWith("/api/v1/logs/history"))
        return Promise.resolve({
          data: "",
          start: 0,
          end: 0,
          file_id: "test-log",
          has_more: false,
        });
      return Promise.resolve({});
    });
  });

  it("renders monitor dashboard", async () => {
    // Mock the useServer hook to return a selected server
    // Since we are mocking api.js but using ServerContext which calls it,
    // we need to ensure ServerProvider initializes with a selected server or we mock localStorage.
    localStorage.setItem("selectedServer", "TestServer");

    render(<Monitor />);

    await waitFor(() => {
      expect(
        screen.getByText("Server Monitor: TestServer"),
      ).toBeInTheDocument();
    });

    // Check for stats
    await waitFor(() => {
      expect(screen.getByText("Process Status")).toBeInTheDocument();
    });

    expect(await screen.findByText("1h 30m")).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Start", exact: true }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Stop", exact: true }),
    ).toBeEnabled();
    expect(
      screen.getByRole("textbox", { name: "Console command" }),
    ).toBeEnabled();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Refresh server status" }),
      ).toBeEnabled(),
    );
    const before = api.get.mock.calls.filter(([url]) =>
      url.includes("/process_info"),
    ).length;
    fireEvent.click(
      screen.getByRole("button", { name: "Refresh server status" }),
    );
    await waitFor(() =>
      expect(
        api.get.mock.calls.filter(([url]) => url.includes("/process_info"))
          .length,
      ).toBeGreaterThan(before),
    );

    // Check console
    await waitFor(() => {
      expect(screen.getByText("Waiting for logs...")).toBeInTheDocument();
    });
  });
});
