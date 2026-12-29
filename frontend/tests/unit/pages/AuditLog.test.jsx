import { assertApiResponse } from "../../support/apiContract";
import { render, screen } from "../../support/utils";
import { fireEvent } from "@testing-library/react";
import AuditLog from "../../../src/pages/AuditLog";
import BackgroundTasksPanel from "../../../src/components/diagnostics/BackgroundTasksPanel";
import { vi, describe, it, expect, beforeEach } from "vitest";
import * as api from "../../support/httpFixtures";
import { fixtureResponse } from "../../support/fixtures";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

describe("AuditLog and BackgroundTasksPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) =>
      Promise.resolve(fixtureResponse(new URL(url, "http://bsm.test"))),
    );
  });

  it("renders the backend audit list and supports action/text filtering", async () => {
    render(<AuditLog />);
    expect(
      await screen.findByText("server.start", { selector: "strong" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Survival", { selector: "span" }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Search audit events"), {
      target: { value: "nonexistent" },
    });
    expect(
      screen.getByText("No audit events match the current filters."),
    ).toBeInTheDocument();
  });

  it("renders current task statuses, status filter chips, and structured failure messages", async () => {
    const tasks = [
      {
        id: "task-1",
        status: "failed",
        message: "Restore failed.",
        result: null,
        error: {
          code: "not_found",
          message: "Backup file is unavailable.",
          details: {},
        },
      },
    ];
    assertApiResponse("GET", "/api/v1/tasks/list", tasks);
    api.get.mockImplementation((url) =>
      Promise.resolve(
        url === "/api/v1/tasks/list"
          ? tasks
          : fixtureResponse(new URL(url, "http://bsm.test")),
      ),
    );
    render(<BackgroundTasksPanel />);
    const status = await screen.findByText("FAILED");
    expect(status).toHaveClass("status-stopped");
    expect(screen.getByText("Backup file is unavailable.")).toBeInTheDocument();
  });
});

it("pages through bounded audit requests and returns to the newest page", async () => {
  api.get.mockImplementation((url) => {
    const parsed = new URL(url, "http://bsm.test");
    if (parsed.pathname === "/api/v1/audit-log/list") {
      const offset = Number(parsed.searchParams.get("offset") ?? 0);
      const length = offset === 0 ? 101 : 2;
      return Promise.resolve(
        Array.from({ length }, (_, index) => ({
          id: 1000 - offset - index,
          action: `event-${offset + index}`,
          user_id: 1,
          timestamp: "2026-10-31T12:00:00Z",
          details: {},
        })),
      );
    }
    return Promise.resolve(fixtureResponse(parsed));
  });
  render(<AuditLog />);
  await screen.findByText("event-0", { selector: "strong" });
  expect(
    screen.queryByText("event-100", { selector: "strong" }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Newer events" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Older events" }));
  await screen.findByText("event-100", { selector: "strong" });
  expect(
    screen.queryByText("event-0", { selector: "strong" }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Older events" })).toBeDisabled();
  expect(api.get).toHaveBeenCalledWith(
    "/api/v1/audit-log/list?limit=101&offset=100",
    expect.anything(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Newer events" }));
  await screen.findByText("event-0", { selector: "strong" });
});
