import { render, screen, fireEvent } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import ApplicationHealth from "../../../../src/components/metrics/ApplicationHealth";

const healthQuery = vi.hoisted(() => ({
  data: {
    health: "degraded",
    checked_at: 100,
    checks: {
      database: { healthy: true, message: "Database reachable" },
      metrics: { healthy: false, message: "Metrics sampler stopped or stale" },
    },
  },
  isPending: false,
  isFetching: false,
  refetch: vi.fn(),
  error: null,
}));

const diagnosticsQuery = vi.hoisted(() => ({
  data: null,
  isPending: false,
  isFetching: false,
  refetch: vi.fn(),
  error: null,
}));

const accessState = vi.hoisted(() => ({
  can: vi.fn(() => false),
}));

const useResourceQueryMock = vi.hoisted(() =>
  vi.fn((name) => (name === "diagnostics" ? diagnosticsQuery : healthQuery)),
);

vi.mock("../../../../src/app/useAccess", () => ({
  useAccess: () => accessState,
}));

vi.mock("../../../../src/app/resourceQueries", () => ({
  useResourceQuery: useResourceQueryMock,
}));

beforeEach(() => {
  vi.clearAllMocks();
  accessState.can.mockReturnValue(false);
  diagnosticsQuery.data = null;
  healthQuery.data = {
    health: "degraded",
    checked_at: 100,
    checks: {
      database: { healthy: true, message: "Database reachable" },
      metrics: { healthy: false, message: "Metrics sampler stopped or stale" },
    },
  };
});

it("opens individual health checks, refreshes, and closes with Escape", () => {
  render(<ApplicationHealth />);
  const summary = screen.getByLabelText(
    "Connection and application health: Degraded",
  );
  fireEvent.click(summary);
  expect(screen.getByText("Database reachable")).toBeVisible();
  expect(screen.getByText("Metrics sampler stopped or stale")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Check again" }));
  expect(healthQuery.refetch).toHaveBeenCalled();
  fireEvent.keyDown(summary, { key: "Escape" });
  expect(summary.closest("details").open).toBe(false);
  expect(summary).toHaveFocus();
});

it("renders unhealthy status when health is unhealthy", () => {
  healthQuery.data = {
    health: "unhealthy",
    checked_at: 100,
    checks: {
      database: { healthy: false, message: "Database down" },
    },
  };
  render(<ApplicationHealth />);
  expect(
    screen.getByLabelText("Connection and application health: Unhealthy"),
  ).toBeInTheDocument();
  expect(screen.getByText("Connected · Unhealthy")).toBeInTheDocument();
  expect(screen.getByText("Unhealthy")).toBeInTheDocument();
});

it("dynamically renders all diagnostic subsystem statuses and reflects degraded subsystems on the badge", () => {
  accessState.can.mockImplementation(
    (op) => op === "get_application_diagnostics",
  );
  healthQuery.data = {
    health: "healthy",
    checked_at: 100,
    checks: {
      database: { healthy: true, message: "Database reachable" },
    },
  };
  diagnosticsQuery.data = {
    sections: [
      { name: "runtime", status: "ok", data: { kind: "runtime" } },
      { name: "events", status: "ok", data: { kind: "events" } },
      {
        name: "plugins",
        status: "degraded",
        data: { kind: "plugins" },
        issues: [{ code: "plugin_err", message: "1 plugin reported an error" }],
      },
      {
        name: "custom_addon_diag",
        status: "unknown",
        data: { kind: "plugin_values" },
      },
    ],
  };

  render(<ApplicationHealth />);
  expect(useResourceQueryMock).toHaveBeenCalledWith(
    "diagnostics",
    undefined,
    expect.objectContaining({ enabled: true }),
  );
  expect(diagnosticsQuery.refetch).toHaveBeenCalled();

  const summary = screen.getByLabelText(
    "Connection and application health: Degraded",
  );
  expect(summary).toHaveTextContent("Connected · Degraded");
  fireEvent.click(summary);
  expect(screen.getByText("Runtime")).toBeVisible();
  expect(screen.getByText("Events")).toBeVisible();
  expect(screen.getAllByText("Healthy")).toHaveLength(2);
  expect(screen.getByText("Plugins")).toBeVisible();
  expect(screen.getByText("Degraded")).toBeVisible();
  expect(screen.getByText("1 plugin reported an error")).toBeVisible();
  expect(screen.getByText("Custom addon diag")).toBeVisible();
  expect(screen.getByText("Not assessed")).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Check again" }));
  expect(diagnosticsQuery.refetch).toHaveBeenCalled();
});

it("keeps diagnostics query disabled when user lacks diagnostics permission", () => {
  accessState.can.mockReturnValue(false);
  render(<ApplicationHealth />);
  expect(useResourceQueryMock).toHaveBeenCalledWith(
    "diagnostics",
    undefined,
    expect.objectContaining({ enabled: false }),
  );
  expect(diagnosticsQuery.refetch).not.toHaveBeenCalled();
});
