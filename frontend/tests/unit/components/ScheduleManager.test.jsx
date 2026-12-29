import { TimeContext } from "../../../src/contexts/TimeContext";
import { render, screen, fireEvent, waitFor } from "../../support/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ScheduleManager from "../../../src/components/ScheduleManager";
import * as api from "../../support/httpFixtures";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

const DEFAULT_TASK_DEFS = {
  "backup:create": {
    description: "Create a scheduled server snapshot archive.",
    options_schema: { type: "object", properties: {} },
    target_schema: {
      type: "object",
      properties: {
        servers: {
          type: "array",
          title: "Servers",
          "x-bsm-resource": "servers",
        },
      },
    },
    target_resources: { servers: "servers" },
    execution_modes: ["parallel", "sequential", "staggered"],
    fan_out: true,
  },
  "backup:verify": {
    description:
      "Verify snapshot archive integrity for backups older than minimum_age_hours.",
    options_schema: {
      type: "object",
      properties: {
        minimum_age_hours: { type: "integer", default: 168 },
      },
    },
    target_schema: {
      type: "object",
      properties: {
        servers: {
          type: "array",
          title: "Servers",
          "x-bsm-resource": "servers",
        },
      },
    },
    target_resources: { servers: "servers" },
    execution_modes: ["parallel", "sequential", "staggered"],
    fan_out: true,
  },
  "server:send_command": {
    description: "Send a console command to a running Bedrock server.",
    options_schema: {
      type: "object",
      required: ["command"],
      properties: {
        command: { type: "string", description: "Command to execute" },
      },
    },
    target_schema: {
      type: "object",
      properties: {
        servers: {
          type: "array",
          title: "Servers",
          "x-bsm-resource": "servers",
        },
      },
    },
    target_resources: { servers: "servers" },
    execution_modes: ["parallel", "sequential", "staggered"],
    fan_out: true,
  },
  "system:prune_downloads": {
    description: "Prune old downloaded Bedrock server installer archives.",
    options_schema: { type: "object", properties: {} },
    target_schema: null,
    target_resources: {},
    execution_modes: ["parallel"],
    fan_out: true,
  },
  "plugin_x:notify": {
    description: "Notify custom plugin channels.",
    options_schema: { type: "object", properties: {} },
    target_schema: {
      type: "object",
      properties: {
        servers: {
          type: "array",
          title: "Servers",
          "x-bsm-resource": "servers",
        },
        channels: {
          type: "array",
          title: "Channels",
          "x-bsm-resource": "plugin_x:channels",
        },
      },
    },
    target_resources: { servers: "servers", channels: "plugin_x:channels" },
    execution_modes: ["parallel", "sequential", "staggered"],
    fan_out: true,
  },
};

function mockSchedulerGets(overrides = {}) {
  api.get.mockImplementation((url) => {
    if (url.includes("/scheduler/targets/servers")) {
      return Promise.resolve({
        resource_type: "servers",
        label: "Servers",
        options: [
          { id: "alpha", label: "alpha" },
          { id: "beta", label: "beta" },
        ],
      });
    }
    if (
      url.includes("/scheduler/targets/plugin_x%3Achannels") ||
      url.includes("/scheduler/targets/plugin_x:channels")
    ) {
      return Promise.resolve({
        resource_type: "plugin_x:channels",
        label: "Channels",
        options: [
          { id: "ops", label: "Ops Channel" },
          { id: "dev", label: "Dev Channel" },
        ],
      });
    }
    if (url.includes("/scheduler/groups/g1")) {
      return Promise.resolve({
        group_id: "g1",
        schedule_id: "nightly",
        slot: "manual:1",
        trigger_type: "manual",
        status: "partial",
        execution_mode: "staggered",
        delay_seconds: 60,
        total_targets: 2,
        completed_targets: 1,
        failed_targets: 1,
        skipped_targets: 0,
        created_at: "2026-10-27T03:00:00Z",
        started_at: "2026-10-27T03:00:00Z",
        finished_at: "2026-10-27T03:01:30Z",
        targets: [
          {
            execution_id: "e1",
            group_id: "g1",
            schedule_id: "nightly",
            target_key: "servers:alpha",
            sequence_index: 0,
            status: "completed",
            attempts: 1,
            retry_count: 0,
            idempotency_key: "manual:1:servers:alpha",
            started_at: "2026-10-27T03:00:00Z",
            finished_at: "2026-10-27T03:00:20Z",
          },
          {
            execution_id: "e2",
            group_id: "g1",
            schedule_id: "nightly",
            target_key: "servers:beta",
            sequence_index: 1,
            status: "failed",
            attempts: 1,
            retry_count: 0,
            idempotency_key: "manual:1:servers:beta",
            started_at: "2026-10-27T03:01:00Z",
            finished_at: "2026-10-27T03:01:30Z",
            error: "Disk full",
          },
        ],
      });
    }
    return Promise.resolve({
      schedules: [],
      task_types: Object.keys(DEFAULT_TASK_DEFS),
      task_definitions: DEFAULT_TASK_DEFS,
      ...overrides,
    });
  });
}

describe("Schedule manager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.request.mockImplementation((url) =>
      Promise.resolve(
        url === "/api/v1/account" ? { username: "test", role: "admin" } : {},
      ),
    );
    mockSchedulerGets();
    api.put.mockResolvedValue({ status: "success", message: "Saved" });
    api.post.mockResolvedValue({ status: "success", message: "Accepted" });
  });

  it("creates a paused multi-target verification schedule with execution policy", async () => {
    render(
      <ScheduleManager serverName="alpha" serverNames={["alpha", "beta"]} />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Add schedule" }),
    );
    const name = screen.getByLabelText("Name");
    const pattern = new RegExp(`^(?:${name.getAttribute("pattern")})$`, "v");
    expect(pattern.test("backup schedule test")).toBe(true);
    expect(pattern.test("backup/name")).toBe(false);
    fireEvent.change(name, { target: { value: "backup schedule test" } });
    fireEvent.change(
      screen.getByRole("combobox", { name: "Task", exact: true }),
      { target: { value: "backup:verify" } },
    );

    const betaCheckbox = await screen.findByLabelText("beta");
    fireEvent.click(betaCheckbox);

    fireEvent.change(
      screen.getByRole("combobox", { name: "Execution mode", exact: true }),
      { target: { value: "staggered" } },
    );
    fireEvent.change(
      screen.getByLabelText("Stagger launch interval (seconds)"),
      { target: { value: "300" } },
    );

    expect(
      screen.getByText(/Execution preview \(2 targets · staggered\)/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Enabled")).not.toBeChecked();

    fireEvent.click(screen.getByRole("button", { name: "Save", exact: true }));
    await waitFor(() =>
      expect(api.put).toHaveBeenCalledWith(
        "/api/v1/scheduler/schedules/backup-schedule-test",
        expect.objectContaining({
          task: "backup:verify",
          enabled: false,
          targets: { servers: ["alpha", "beta"] },
          execution: expect.objectContaining({
            mode: "staggered",
            delay_seconds: 300,
          }),
        }),
      ),
    );
  });

  it("hides target selector for targetless system tasks and saves targets as null", async () => {
    render(
      <ScheduleManager serverName="alpha" serverNames={["alpha", "beta"]} />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Add schedule" }),
    );
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "prune-cache" },
    });
    fireEvent.change(
      screen.getByRole("combobox", { name: "Task", exact: true }),
      { target: { value: "system:prune_downloads" } },
    );
    expect(
      screen.queryByRole("button", { name: "Select all" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save", exact: true }));
    await waitFor(() =>
      expect(api.put).toHaveBeenCalledWith(
        "/api/v1/scheduler/schedules/prune-cache",
        expect.objectContaining({
          task: "system:prune_downloads",
          targets: null,
        }),
      ),
    );
  });

  it("renders composite and plugin-defined custom resource target pickers", async () => {
    render(
      <ScheduleManager serverName="alpha" serverNames={["alpha", "beta"]} />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Add schedule" }),
    );
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "plugin-fanout" },
    });
    fireEvent.change(
      screen.getByRole("combobox", { name: "Task", exact: true }),
      { target: { value: "plugin_x:notify" } },
    );

    const opsChannel = await screen.findByLabelText(/Ops Channel/);
    fireEvent.click(opsChannel);
    const devChannel = await screen.findByLabelText(/Dev Channel/);
    fireEvent.click(devChannel);

    expect(
      screen.getByText(/Execution preview \(2 targets · parallel\)/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save", exact: true }));
    await waitFor(() =>
      expect(api.put).toHaveBeenCalledWith(
        "/api/v1/scheduler/schedules/plugin-fanout",
        expect.objectContaining({
          task: "plugin_x:notify",
          targets: { servers: ["alpha"], channels: ["ops", "dev"] },
        }),
      ),
    );
  });

  it("renders dynamic options from task_definitions for built-in and plugin tasks", async () => {
    render(<ScheduleManager serverName="alpha" serverNames={["alpha"]} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Add schedule" }),
    );
    await screen.findByRole("option", { name: "Send console command" });
    fireEvent.change(
      screen.getByRole("combobox", { name: "Task", exact: true }),
      { target: { value: "server:send_command" } },
    );
    expect(
      await screen.findByText(
        "Send a console command to a running Bedrock server.",
      ),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("command"), {
      target: { value: "say Hello" },
    });
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "announce" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save", exact: true }));
    await waitFor(() =>
      expect(api.put).toHaveBeenCalledWith(
        "/api/v1/scheduler/schedules/announce",
        expect.objectContaining({
          task: "server:send_command",
          targets: { servers: ["alpha"] },
          options: { command: "say Hello" },
        }),
      ),
    );
  });

  it("shows collapsible grouped history, per-target detail, and triggers Retry Failed", async () => {
    mockSchedulerGets({
      schedules: [
        {
          schedule_id: "nightly",
          configuration: {
            task: "backup:verify",
            targets: { servers: ["alpha", "beta"] },
            execution: {
              mode: "staggered",
              delay_seconds: 60,
              continue_on_failure: true,
              overlap_policy: "skip",
            },
            enabled: true,
            time: "03:00",
            timezone: "UTC",
            weekdays: [0, 1, 2, 3, 4, 5, 6],
            catch_up: true,
            options: {},
          },
          available: true,
          revision: "current",
          last_status: "partial",
          recent_groups: [
            {
              group_id: "g1",
              schedule_id: "nightly",
              slot: "manual:1",
              trigger_type: "manual",
              status: "partial",
              execution_mode: "staggered",
              delay_seconds: 60,
              total_targets: 2,
              completed_targets: 1,
              failed_targets: 1,
              skipped_targets: 0,
              created_at: "2026-10-27T03:00:00Z",
              started_at: "2026-10-27T03:00:00Z",
              finished_at: "2026-10-27T03:01:30Z",
            },
          ],
        },
      ],
    });
    api.post.mockResolvedValue({
      group_id: "g1",
      status: "pending",
      targets: [],
    });

    render(<ScheduleManager serverName="alpha" />);
    expect(await screen.findByText(/1\/2 completed/)).toBeInTheDocument();
    expect(screen.getByText(/1 failed/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry Failed" }));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/scheduler/groups/g1/retry",
      ),
    );
  });

  it("shows the rejected API field when saving fails validation", async () => {
    api.put.mockRejectedValue({
      message: "API data failed validation.",
      details: {
        errors: [
          { location: ["body", "time"], code: "string_pattern_mismatch" },
        ],
      },
    });
    render(<ScheduleManager serverName="alpha" serverNames={["alpha"]} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Add schedule" }),
    );
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "backup-test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save", exact: true }));
    expect(
      await screen.findByText(/body.time: string_pattern_mismatch/),
    ).toBeInTheDocument();
  });

  it("pauses a schedule with the listed configuration revision", async () => {
    mockSchedulerGets({
      schedules: [
        {
          schedule_id: "nightly",
          configuration: {
            task: "backup:verify",
            targets: { servers: ["alpha"] },
            execution: { mode: "parallel", delay_seconds: 0 },
            enabled: true,
            time: "03:00",
            timezone: "UTC",
            weekdays: [0, 1, 2, 3, 4, 5, 6],
            catch_up: true,
            options: {},
          },
          available: true,
          revision: "current",
          recent_groups: [],
        },
      ],
    });
    render(<ScheduleManager serverName="alpha" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Pause", exact: true }),
    );
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/scheduler/schedules/nightly/action",
        { action: "pause", revision: "current" },
      ),
    );
  });

  it("shows pending retries independently of the next calendar occurrence", async () => {
    mockSchedulerGets({
      schedules: [
        {
          schedule_id: "nightly",
          configuration: {
            task: "backup:verify",
            targets: { servers: ["alpha"] },
            execution: { mode: "parallel", delay_seconds: 0 },
            enabled: true,
            time: "03:00",
            timezone: "UTC",
            weekdays: [0, 1, 2, 3, 4, 5, 6],
            catch_up: true,
            options: {},
          },
          available: true,
          revision: "current",
          last_status: "failed",
          next_run_at: "2026-10-28T03:00:00Z",
          next_attempt_at: "2026-10-27T03:02:00Z",
          retry_exhausted: true,
          blocked_reason: "retry_exhausted",
          recent_groups: [],
        },
      ],
    });
    const { container } = render(
      <TimeContext value={{ timezone: "America/Los_Angeles" }}>
        <ScheduleManager serverName="alpha" />
      </TimeContext>,
    );
    expect(
      await screen.findByText(/Automatic retries exhausted/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Retry now", exact: true }),
    ).toBeInTheDocument();
    const timestamps = [...container.querySelectorAll("time.timestamp")];
    expect(timestamps).toHaveLength(2);
    expect(timestamps.every((node) => node.textContent.includes("PDT"))).toBe(
      true,
    );
    expect(screen.getByText("UTC", { exact: true })).toBeVisible();
  });

  it("offers Pacific Time as a regional timezone instead of PDT", async () => {
    mockSchedulerGets({
      timezones: ["UTC", "America/Los_Angeles"],
      timezone_database_available: true,
    });
    render(<ScheduleManager serverName="alpha" serverNames={["alpha"]} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Add schedule" }),
    );
    const select = screen.getByRole("combobox", {
      name: "Timezone",
      exact: true,
    });
    fireEvent.change(select, { target: { value: "America/Los_Angeles" } });
    expect(select).toHaveValue("America/Los_Angeles");
    expect(
      screen.getByRole("option", {
        name: "Pacific Time (America/Los_Angeles)",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "PDT", exact: true }),
    ).not.toBeInTheDocument();
  });

  it("saves stop_start_server option for scheduled backup tasks", async () => {
    render(<ScheduleManager serverName="alpha" serverNames={["alpha"]} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Add schedule" }),
    );
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "nightly-offline-backup" },
    });

    const toggle = screen.getByLabelText(
      "Stop and restart server during backup",
    );
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(toggle).toBeChecked();

    fireEvent.click(screen.getByRole("button", { name: "Save", exact: true }));
    await waitFor(() =>
      expect(api.put).toHaveBeenCalledWith(
        "/api/v1/scheduler/schedules/nightly-offline-backup",
        expect.objectContaining({
          task: "backup:create",
          targets: { servers: ["alpha"] },
          options: expect.objectContaining({ stop_start_server: true }),
        }),
      ),
    );
  });
});
