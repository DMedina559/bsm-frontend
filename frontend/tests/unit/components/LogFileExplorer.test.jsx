import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LogFileExplorer from "../../../src/components/LogFileExplorer";
import { triggerBlobDownload } from "../../../src/utils/download";
import { callOperation } from "../../../src/api/operations";

const addToast = vi.fn();
const socket = vi.hoisted(() => ({
  listener: null,
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  addMessageListener: vi.fn(),
}));

vi.mock("../../../src/api/operations", () => ({
  callOperation: vi.fn(),
}));
vi.mock("../../../src/utils/download", () => ({
  triggerBlobDownload: vi.fn(),
}));
vi.mock("../../../src/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: 1, username: "admin" },
    sessionGeneration: 0,
  }),
}));
vi.mock("../../../src/app/useAccess", () => ({
  useAccess: () => ({
    can: () => true,
  }),
}));
vi.mock("../../../src/contexts/ToastContext", () => ({
  useToast: () => ({ addToast }),
}));
vi.mock("../../../src/contexts/WebSocketContext", () => ({
  useWebSocket: () => ({ isConnected: true, ...socket }),
}));
vi.mock("../../../src/app/useTimeFormat", () => ({
  useTimeFormat: () => ({
    format: (value) => String(value),
    details: (value) => String(value),
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  socket.addMessageListener.mockImplementation((listener) => {
    socket.listener = listener;
    return () => {
      socket.listener = null;
    };
  });
});

describe("LogFileExplorer", () => {
  it("lists app logs, filters by level, expands tracebacks, downloads, and saves DB-free logging config", async () => {
    const appFiles = {
      files: [
        {
          filename: "bedrock_server_manager_active.log",
          scope: "app",
          server_name: null,
          size_bytes: 2048,
          modified_at: "2026-12-24T12:00:00+00:00",
          is_active: true,
          is_rotated: false,
        },
        {
          filename: "bedrock_server_manager_active.log.1",
          scope: "app",
          server_name: null,
          size_bytes: 1024,
          modified_at: "2026-12-24T11:00:00+00:00",
          is_active: false,
          is_rotated: true,
        },
      ],
      active_filename: "bedrock_server_manager_active.log",
    };
    const entriesResponse = {
      filename: "bedrock_server_manager_active.log",
      file_id: "id-1",
      entries: [
        {
          line_number: 2,
          timestamp: "2026-12-24T12:00:02.000+00:00",
          level: "ERROR",
          logger: "bsm.backups",
          server_name: "survival",
          message: "Backup failed",
          traceback: "Traceback (most recent call last):\nOSError: disk full",
        },
        {
          line_number: 1,
          timestamp: "2026-12-24T12:00:01.000+00:00",
          level: "DEBUG",
          logger: "bsm.core",
          server_name: null,
          message: "Boot debug info",
          traceback: null,
        },
      ],
      total_entries: 2,
      total_matched: 2,
      offset: 0,
      limit: 200,
      has_more: false,
      truncated: false,
      level_counts: { DEBUG: 1, INFO: 0, WARNING: 0, ERROR: 1, CRITICAL: 0 },
      loggers: ["bsm.backups", "bsm.core"],
      servers: ["survival"],
    };

    callOperation.mockImplementation(async (op, args) => {
      if (op === "list_log_files") return appFiles;
      if (op === "get_log_file_entries") return entriesResponse;
      if (op === "download_log_file") return new Blob(["log content"]);
      if (op === "get_logging_config") {
        return {
          logging_level: "DEBUG",
          console_logging_level: "INFO",
          log_keep: 5,
          log_max_bytes: 10 * 1024 * 1024,
          log_backup_count: 4,
        };
      }
      if (op === "update_logging_config") return args.body;
      throw new Error(`Unexpected op ${op}`);
    });

    render(
      <LogFileExplorer
        scope="app"
        topic="app_log"
        structuredDefault
        showSettings
      />,
    );

    await screen.findByText("Backup failed");
    expect(screen.getByText("server=survival")).toBeTruthy();
    expect(screen.getByText("Show traceback")).toBeTruthy();

    // Filter to ERROR level
    fireEvent.click(screen.getByRole("button", { name: /ERROR/i }));
    await waitFor(() =>
      expect(callOperation).toHaveBeenCalledWith(
        "get_log_file_entries",
        expect.objectContaining({
          path: { filename: "bedrock_server_manager_active.log" },
          query: expect.objectContaining({ levels: ["ERROR"] }),
        }),
      ),
    );

    // Collapse and re-expand the filter panel while preserving active filter badge
    const filtersToggle = screen.getByRole("button", { name: /^Filters/i });
    expect(filtersToggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(filtersToggle);
    expect(filtersToggle.getAttribute("aria-expanded")).toBe("false");
    expect(
      screen.queryByRole("group", { name: "Application log filters" }),
    ).toBeNull();
    expect(screen.getByRole("button", { name: /Reset filters/i })).toBeTruthy();
    fireEvent.click(filtersToggle);
    expect(filtersToggle.getAttribute("aria-expanded")).toBe("true");
    expect(
      screen.getByRole("group", { name: "Application log filters" }),
    ).toBeTruthy();

    // Download active log
    fireEvent.click(screen.getByRole("button", { name: /Download/i }));
    await waitFor(() =>
      expect(triggerBlobDownload).toHaveBeenCalledWith(
        expect.any(Blob),
        "bedrock_server_manager_active.log",
      ),
    );

    // Open and save DB-free logging settings
    fireEvent.click(screen.getByRole("button", { name: /Settings/i }));
    const fileLevelSelect = await screen.findByLabelText("File log level");
    fireEvent.change(fileLevelSelect, { target: { value: "WARNING" } });
    fireEvent.click(
      screen.getByRole("button", { name: /Save logging settings/i }),
    );
    await waitFor(() =>
      expect(callOperation).toHaveBeenCalledWith(
        "update_logging_config",
        expect.objectContaining({
          body: expect.objectContaining({ logging_level: "WARNING" }),
        }),
      ),
    );
  });

  it("supports browsing historical server logs and searching inside a selected server log", async () => {
    callOperation.mockImplementation(async (op) => {
      if (op === "list_log_files") {
        return {
          files: [
            {
              filename: "alpha_20261224.log",
              scope: "server",
              server_name: "alpha",
              size_bytes: 512,
              modified_at: "2026-12-24T12:00:00+00:00",
              is_active: false,
              is_rotated: false,
            },
          ],
          active_filename: null,
        };
      }
      if (op === "get_log_file_entries") {
        return {
          filename: "alpha_20261224.log",
          file_id: "srv-1",
          entries: [
            {
              line_number: 1,
              timestamp: "2026-12-24T12:00:00.000",
              level: "WARNING",
              logger: "Scripting",
              server_name: "alpha",
              message: "Script warning",
              traceback: null,
            },
          ],
          total_entries: 1,
          total_matched: 1,
          offset: 0,
          limit: 200,
          has_more: false,
          truncated: false,
          level_counts: {
            DEBUG: 0,
            INFO: 0,
            WARNING: 1,
            ERROR: 0,
            CRITICAL: 0,
          },
          loggers: ["Scripting"],
          servers: ["alpha"],
        };
      }
      if (op === "get_log_file_content") {
        return {
          data: "[INFO] Player Alex joined\n",
          start: 0,
          end: 26,
          file_id: "srv-1",
          has_more: false,
        };
      }
      if (op === "search_log_file") {
        return {
          filename: "alpha_20261224.log",
          file_id: "srv-1",
          matches: [{ line_number: 1, line: "[INFO] Player Alex joined" }],
          total_matched: 1,
          truncated: false,
        };
      }
      throw new Error(`Unexpected op ${op}`);
    });

    render(
      <LogFileExplorer
        scope="server"
        serverName="alpha"
        topic="server_log:alpha"
      />,
    );

    await screen.findByText(/Player Alex joined/);

    const searchInput = screen.getByLabelText("Search selected log file");
    fireEvent.change(searchInput, { target: { value: "Alex" } });
    fireEvent.click(screen.getByRole("button", { name: "Search file" }));

    await screen.findByText(/Found 1 matching line/);
    expect(
      screen.getByRole("region", { name: "Log search results" }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Clear search/i }));
    await waitFor(() =>
      expect(
        screen.queryByRole("region", { name: "Log search results" }),
      ).toBeNull(),
    );
  });
});
