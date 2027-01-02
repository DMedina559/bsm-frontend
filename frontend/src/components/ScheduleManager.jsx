import BackupContents from "./BackupContents";
import PluginSettingsFields from "../features/plugins/PluginSettingsFields";
import { updateSetting } from "../utils/settings";
import { defaultBackupComponents } from "../utils/backupContents";
import { browserTimezone } from "../utils/time";
import {
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
  toLocalDateTimeInput,
} from "../utils/banDuration";
import { useTimeFormat } from "../app/useTimeFormat";
import Timestamp from "./Timestamp";
import { ToggleSwitch } from "./ui";
import React, { useEffect, useId, useMemo, useState } from "react";
import { callOperation } from "../api/operations";
import { useResourceQuery } from "../app/resourceQueries";
import QueryStatus from "./QueryStatus";
import { useToast } from "../contexts/ToastContext";
import { useDialog } from "../contexts/DialogContext";

const TASK_LABELS = {
  "backup:create": "Backup",
  backup: "Backup",
  "backup:verify": "Verify backups",
  verify: "Verify backups",
  "backup:prune": "Prune old backups",
  "server:start": "Start server",
  "server:stop": "Stop server",
  "server:restart": "Restart server",
  "server:update": "Update server",
  "server:send_command": "Send console command",
  "world:export": "Export world",
  "world:reset": "Reset world",
  "player:scan": "Scan player logs",
  "system:prune_downloads": "Prune download cache",
  "system:sync_marketplace_sources": "Sync marketplace sources",
};
const TARGETLESS_FALLBACK_TASKS = new Set([
  "player:scan",
  "system:prune_downloads",
  "system:sync_marketplace_sources",
]);
const isBackupTask = (task) => task === "backup" || task === "backup:create";
const isVerifyTask = (task) => task === "verify" || task === "backup:verify";
const formatTaskLabel = (task) => TASK_LABELS[task] ?? task;

const DEFAULT_EXECUTION = {
  mode: "parallel",
  delay_seconds: 0,
  max_concurrency: null,
  continue_on_failure: true,
  overlap_policy: "skip",
};

const extractTaskResources = (task, taskDefinitions) => {
  const def = taskDefinitions?.[task];
  if (def && "target_schema" in def) {
    if (def.target_schema === null) return [];
    const fromMeta = def.target_resources;
    if (fromMeta && typeof fromMeta === "object") {
      return Object.entries(fromMeta).map(([field, resourceType]) => ({
        field,
        resourceType,
        title:
          def.target_schema?.properties?.[field]?.title ||
          field.replaceAll("_", " "),
        description: def.target_schema?.properties?.[field]?.description || "",
      }));
    }
    const props = def.target_schema?.properties ?? {};
    return Object.entries(props)
      .filter(([, prop]) => typeof prop?.["x-bsm-resource"] === "string")
      .map(([field, prop]) => ({
        field,
        resourceType: prop["x-bsm-resource"],
        title: prop.title || field.replaceAll("_", " "),
        description: prop.description || "",
      }));
  }
  if (TARGETLESS_FALLBACK_TASKS.has(task)) return [];
  return [
    {
      field: "servers",
      resourceType: "servers",
      title: "Servers",
      description: "Bedrock servers to target.",
    },
  ];
};

const formatTargetsSummary = (targets) => {
  if (!targets || typeof targets !== "object") return "Global (no targets)";
  const entries = Object.entries(targets).filter(
    ([, val]) => Array.isArray(val) && val.length > 0,
  );
  if (!entries.length) return "Global (no targets)";
  return entries
    .map(([key, list]) => {
      if (list.length <= 3) return `${key}: ${list.join(", ")}`;
      return `${key}: ${list.slice(0, 2).join(", ")} (+${list.length - 2})`;
    })
    .join(" × ");
};

const formatDuration = (startedAt, finishedAt) => {
  if (!startedAt || !finishedAt) return "-";
  const ms = new Date(finishedAt).getTime() - new Date(startedAt).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "-";
  if (ms < 1000) return `${ms}ms`;
  const secs = Math.round(ms / 100) / 10;
  return `${secs}s`;
};

const addSecondsToTime = (hhmm, offsetSeconds) => {
  const [hStr, mStr] = (hhmm || "03:00").split(":");
  const baseSeconds = Number(hStr || 0) * 3600 + Number(mStr || 0) * 60;
  const total = (((baseSeconds + offsetSeconds) % 86400) + 86400) % 86400;
  const hh = String(Math.floor(total / 3600)).padStart(2, "0");
  const mm = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
};

const expandPreviewUnits = (resources, targets) => {
  if (!resources.length || !targets) return [];
  const lists = resources.map(({ field }) =>
    Array.isArray(targets[field]) ? targets[field] : [],
  );
  if (lists.some((list) => list.length === 0)) return [];
  let combos = [[]];
  for (let i = 0; i < lists.length; i += 1) {
    const next = [];
    for (const prefix of combos) {
      for (const item of lists[i]) {
        next.push([...prefix, item]);
      }
    }
    combos = next;
  }
  return combos.map((combo) => combo.join(" / "));
};

const initial = (
  defaultServer,
  timezone = "UTC",
  task = "backup:create",
  taskDefinitions = undefined,
) => {
  const resources = extractTaskResources(task, taskDefinitions);
  let targets = null;
  if (resources.length > 0) {
    targets = {};
    for (const { field, resourceType } of resources) {
      targets[field] =
        resourceType === "servers" && defaultServer ? [defaultServer] : [];
    }
  }
  return {
    task,
    targets,
    execution: { ...DEFAULT_EXECUTION },
    enabled: false,
    schedule_kind: "recurring",
    run_at: "",
    time: "03:00",
    timezone,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    catch_up: false,
    options: {},
  };
};

export default function ScheduleManager({
  serverName,
  defaultServer,
  serverNames = [],
}) {
  const { applicationTimezone } = useTimeFormat();
  const fieldId = useId();
  const query = useResourceQuery("schedules", serverName, {
    refetchInterval: 30000,
  });
  const browserZone = useMemo(() => browserTimezone(), []);
  const timezoneDbAvailable = query.data?.timezone_database_available;
  const backendTimezones = query.data?.timezones;
  const zones = useMemo(
    () =>
      timezoneDbAvailable === false
        ? ["UTC", "Etc/UTC"]
        : [
            ...new Set([
              "UTC",
              ...(backendTimezones?.length
                ? backendTimezones
                : (Intl.supportedValuesOf?.("timeZone") ?? [])),
              browserZone,
            ]),
          ].sort(),
    [timezoneDbAvailable, backendTimezones, browserZone],
  );
  const defaultZone = zones.includes(applicationTimezone)
    ? applicationTimezone
    : "UTC";
  const { addToast } = useToast();
  const { confirmAction } = useDialog();
  const [scheduleId, setScheduleId] = useState("");
  const [editing, setEditing] = useState(false);
  const [existing, setExisting] = useState(false);
  const [config, setConfig] = useState(() =>
    initial(serverName || defaultServer || ""),
  );
  const [busy, setBusy] = useState(false);
  const [targetOptionsByType, setTargetOptionsByType] = useState({});
  const [groupDetails, setGroupDetails] = useState({});
  const [loadingGroups, setLoadingGroups] = useState({});

  const taskDefinitions = query.data?.task_definitions;
  const activeTaskResources = useMemo(
    () => extractTaskResources(config.task, taskDefinitions),
    [config.task, taskDefinitions],
  );
  const activeTaskDef = taskDefinitions?.[config.task];
  const allowedModes = activeTaskDef?.execution_modes?.length
    ? activeTaskDef.execution_modes
    : activeTaskResources.length
      ? ["parallel", "sequential", "staggered"]
      : ["parallel"];

  useEffect(() => {
    if (!editing || !activeTaskResources.length) return;
    let cancelled = false;
    for (const { resourceType } of activeTaskResources) {
      if (targetOptionsByType[resourceType]) continue;
      callOperation("list_scheduler_targets", {
        path: { resource_type: resourceType },
      })
        .then((res) => {
          if (cancelled) return;
          const opts = Array.isArray(res?.options) ? res.options : [];
          setTargetOptionsByType((prev) => ({ ...prev, [resourceType]: opts }));
        })
        .catch(() => {
          if (cancelled) return;
          if (resourceType === "servers") {
            const fallback = [
              ...new Set([
                ...serverNames,
                ...(serverName ? [serverName] : []),
                ...(defaultServer ? [defaultServer] : []),
              ]),
            ]
              .filter(Boolean)
              .map((id) => ({ id, label: id }));
            setTargetOptionsByType((prev) => ({
              ...prev,
              servers: fallback,
            }));
          } else {
            setTargetOptionsByType((prev) => ({
              ...prev,
              [resourceType]: [],
            }));
          }
        });
    }
    return () => {
      cancelled = true;
    };
  }, [
    editing,
    activeTaskResources,
    targetOptionsByType,
    serverNames,
    serverName,
    defaultServer,
  ]);

  const change = (key, value) =>
    setConfig((prev) => ({ ...prev, [key]: value }));
  const changeExecution = (key, value) =>
    setConfig((prev) => ({
      ...prev,
      execution: {
        ...DEFAULT_EXECUTION,
        ...(prev.execution ?? {}),
        [key]: value,
      },
    }));

  const setResourceSelection = (field, values) =>
    setConfig((prev) => ({
      ...prev,
      targets: { ...(prev.targets ?? {}), [field]: values },
    }));

  const perform = async (id, options, successMessage = "Schedule updated.") => {
    setBusy(true);
    try {
      const result = await callOperation(id, options);
      await query.refetch();
      addToast(successMessage, "success");
      return result || true;
    } catch (error) {
      const rejected = error.details?.errors;
      const fields = Array.isArray(rejected)
        ? rejected
            .slice(0, 10)
            .map(
              (item) =>
                `${(item.location ?? []).join(".")}: ${item.code ?? "invalid"}`,
            )
            .join("; ")
        : "";
      addToast(fields ? `${error.message} ${fields}` : error.message, "error");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const loadGroupDetail = async (groupId) => {
    setLoadingGroups((prev) => ({ ...prev, [groupId]: true }));
    try {
      const detail = await callOperation("get_execution_group", {
        path: { group_id: groupId },
      });
      setGroupDetails((prev) => ({ ...prev, [groupId]: detail }));
    } catch (error) {
      addToast(
        error.message || "Failed to load execution group details.",
        "error",
      );
    } finally {
      setLoadingGroups((prev) => ({ ...prev, [groupId]: false }));
    }
  };

  const handleRetryGroup = async (groupId) => {
    const res = await perform(
      "retry_execution_group",
      { path: { group_id: groupId } },
      "Failed targets queued for retry.",
    );
    if (res && typeof res === "object" && res.group_id) {
      setGroupDetails((prev) => ({ ...prev, [groupId]: res }));
    }
  };

  const handleControlGroup = async (groupId, action) => {
    const messages = {
      pause: "Execution group paused.",
      resume: "Execution group resumed.",
      cancel: "Execution group cancelled.",
    };
    const res = await perform(
      "control_execution_group",
      { path: { group_id: groupId }, body: { action } },
      messages[action] || "Execution group updated.",
    );
    if (res && typeof res === "object" && res.group_id) {
      setGroupDetails((prev) => ({ ...prev, [groupId]: res }));
    }
  };

  const handleTaskChange = (nextTask) => {
    const nextResources = extractTaskResources(nextTask, taskDefinitions);
    const nextDef = taskDefinitions?.[nextTask];
    const nextModes = nextDef?.execution_modes?.length
      ? nextDef.execution_modes
      : nextResources.length
        ? ["parallel", "sequential", "staggered"]
        : ["parallel"];
    let nextTargets = null;
    if (nextResources.length > 0) {
      nextTargets = {};
      const preferredServer = serverName || defaultServer || "";
      for (const { field, resourceType } of nextResources) {
        const existingValues = config.targets?.[field];
        if (Array.isArray(existingValues) && existingValues.length > 0) {
          nextTargets[field] = existingValues;
        } else {
          nextTargets[field] =
            resourceType === "servers" && preferredServer
              ? [preferredServer]
              : [];
        }
      }
    }
    const currentMode = config.execution?.mode ?? "parallel";
    setConfig((prev) => ({
      ...prev,
      task: nextTask,
      targets: nextTargets,
      execution: {
        ...DEFAULT_EXECUTION,
        ...(prev.execution ?? {}),
        mode: nextModes.includes(currentMode) ? currentMode : nextModes[0],
      },
      options: {},
    }));
  };

  const previewUnits = useMemo(
    () => expandPreviewUnits(activeTaskResources, config.targets),
    [activeTaskResources, config.targets],
  );
  const execution = { ...DEFAULT_EXECUTION, ...(config.execution ?? {}) };
  const hasAllRequiredTargets =
    activeTaskResources.length === 0 ||
    activeTaskResources.every(
      ({ field }) =>
        Array.isArray(config.targets?.[field]) &&
        config.targets[field].length > 0,
    );

  return (
    <section className="card schedule-manager" aria-label="Schedules">
      <div className="schedule-toolbar">
        <div>
          <h2>Schedules</h2>
          <p className="schedule-muted">
            Automate multi-target backups, server maintenance, commands, and
            scheduled tasks.
          </p>
        </div>
        {!editing && (
          <button
            type="button"
            className="action-button"
            disabled={busy}
            onClick={() => {
              setScheduleId("");
              setExisting(false);
              const defaultTask =
                query.data?.task_types?.includes("backup:create") ||
                !query.data?.task_types?.includes("backup")
                  ? "backup:create"
                  : "backup";
              setConfig(
                initial(
                  serverName || defaultServer || "",
                  defaultZone,
                  defaultTask,
                  taskDefinitions,
                ),
              );
              setEditing(true);
            }}
          >
            Add schedule
          </button>
        )}
      </div>
      {query.data?.timezone_database_available === false && (
        <div className="schedule-warning" role="alert">
          <strong>Regional timezones unavailable</strong>
          <span>
            UTC remains available. Install or repair tzdata in BSM’s Python
            environment, then restart BSM.
          </span>
        </div>
      )}
      <QueryStatus query={query} />
      <div className="schedule-list">
        {(query.data?.schedules ?? []).map((entry) => {
          const entryExec = {
            ...DEFAULT_EXECUTION,
            ...(entry.configuration.execution ?? {}),
          };
          const recentGroups = entry.recent_groups ?? [];
          return (
            <article key={entry.schedule_id}>
              <div className="schedule-entry-header">
                <div>
                  <h3>{entry.schedule_id}</h3>
                  <span className="schedule-muted">
                    {formatTargetsSummary(entry.configuration.targets)} ·{" "}
                    {formatTaskLabel(entry.configuration.task)} ·{" "}
                    {entryExec.mode}
                    {entryExec.delay_seconds > 0
                      ? ` (${entryExec.delay_seconds}s)`
                      : ""}
                  </span>
                </div>
                <span
                  className={`schedule-status ${entry.configuration.enabled && entry.available ? "is-enabled" : ""}`}
                >
                  {!entry.available
                    ? "Unavailable"
                    : entry.configuration.enabled
                      ? "Enabled"
                      : "Paused"}
                </span>
              </div>
              {entry.missing_targets?.length > 0 && (
                <p className="schedule-warning" role="alert">
                  Missing target(s): {entry.missing_targets.join(", ")}
                </p>
              )}
              <dl className="schedule-facts">
                <div>
                  <dt>
                    {entry.configuration.schedule_kind === "once"
                      ? "One-shot"
                      : "Time"}
                  </dt>
                  <dd>
                    {entry.configuration.schedule_kind === "once" ? (
                      entry.configuration.run_at ? (
                        <Timestamp value={entry.configuration.run_at} />
                      ) : (
                        "Unset"
                      )
                    ) : (
                      <>
                        {entry.configuration.time}{" "}
                        <span className="schedule-muted">
                          {entry.configuration.timezone.replaceAll("_", " ")}
                        </span>
                      </>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Next run</dt>
                  <dd>
                    {entry.next_run_at ? (
                      <Timestamp value={entry.next_run_at} />
                    ) : (
                      "None"
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Last result</dt>
                  <dd>{entry.last_status ?? "Not run"}</dd>
                </div>
              </dl>
              {entry.next_attempt_at && (
                <p className="schedule-muted">
                  Next attempt: <Timestamp value={entry.next_attempt_at} />
                </p>
              )}
              {entry.retry_exhausted && (
                <p role="alert">
                  Automatic retries exhausted. Review the failure before
                  retrying.
                </p>
              )}
              {entry.blocked_reason && (
                <p className="schedule-muted">
                  Waiting: {entry.blocked_reason.replaceAll("_", " ")}
                </p>
              )}
              {entry.last_error && <p role="alert">{entry.last_error}</p>}
              <div className="button-group">
                {[
                  ["run_now", "Run now"],
                  [
                    entry.configuration.enabled ? "pause" : "resume",
                    entry.configuration.enabled ? "Pause" : "Resume",
                  ],
                  ...(["failed", "partial", "interrupted", "deferred"].includes(
                    entry.last_status,
                  )
                    ? [["retry", "Retry now"]]
                    : []),
                ].map(([action, label]) => (
                  <button
                    key={action}
                    type="button"
                    className="action-button secondary"
                    disabled={
                      busy ||
                      (["run_now", "retry"].includes(action) &&
                        !entry.available)
                    }
                    onClick={async () => {
                      if (
                        (action === "run_now" || action === "retry") &&
                        !(await confirmAction(
                          `${label} for ${entry.schedule_id}?`,
                        ))
                      )
                        return;
                      await perform("control_schedule", {
                        path: { schedule_id: entry.schedule_id },
                        body: {
                          action:
                            /** @type {"run_now" | "pause" | "resume" | "retry"} */ (
                              action
                            ),
                          revision: entry.revision,
                        },
                      });
                    }}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  className="action-button secondary"
                  disabled={busy || editing}
                  onClick={() => {
                    setScheduleId(entry.schedule_id);
                    setExisting(true);
                    setConfig({
                      ...entry.configuration,
                      schedule_kind:
                        entry.configuration.schedule_kind || "recurring",
                      run_at: entry.configuration.run_at
                        ? isoToLocalDateTimeInput(entry.configuration.run_at)
                        : "",
                      targets: entry.configuration.targets ?? null,
                      execution: {
                        ...DEFAULT_EXECUTION,
                        ...(entry.configuration.execution ?? {}),
                      },
                      options: entry.configuration.options ?? {},
                    });
                    setEditing(true);
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="action-button secondary"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      await confirmAction({
                        title: "Remove schedule",
                        message: `Remove schedule ${entry.schedule_id}?`,
                        confirmLabel: "Remove schedule",
                        variant: "danger",
                      })
                    )
                      await perform("delete_schedule", {
                        path: { schedule_id: entry.schedule_id },
                      });
                  }}
                >
                  Remove
                </button>
              </div>
              <details>
                <summary>Execution history ({recentGroups.length})</summary>
                {recentGroups.length === 0 ? (
                  <p className="schedule-muted">No execution groups yet.</p>
                ) : (
                  <div className="schedule-group-list">
                    {recentGroups.map((group) => {
                      const detail = groupDetails[group.group_id];
                      const canRetry =
                        group.failed_targets > 0 ||
                        group.skipped_targets > 0 ||
                        ["partial", "failed", "interrupted"].includes(
                          group.status,
                        );
                      return (
                        <details
                          key={group.group_id}
                          className="schedule-group-item"
                          onToggle={(event) => {
                            if (
                              event.currentTarget.open &&
                              !detail &&
                              !loadingGroups[group.group_id]
                            ) {
                              loadGroupDetail(group.group_id);
                            }
                          }}
                        >
                          <summary className="schedule-group-summary">
                            <span>
                              <Timestamp
                                value={group.started_at || group.created_at}
                              />{" "}
                              ·{" "}
                              <span
                                className={`schedule-badge is-${group.status}`}
                              >
                                {group.status}
                              </span>{" "}
                              <span className="schedule-badge">
                                {group.completed_targets}/{group.total_targets}{" "}
                                completed
                              </span>
                              {group.failed_targets > 0 && (
                                <>
                                  {" "}
                                  <span className="schedule-badge is-failed">
                                    {group.failed_targets} failed
                                  </span>
                                </>
                              )}
                              {group.skipped_targets > 0 && (
                                <>
                                  {" "}
                                  <span className="schedule-badge">
                                    {group.skipped_targets} skipped
                                  </span>
                                </>
                              )}{" "}
                              <span className="schedule-muted">
                                ({group.execution_mode} · {group.trigger_type} ·{" "}
                                {formatDuration(
                                  group.started_at,
                                  group.finished_at,
                                )}
                                )
                              </span>
                            </span>
                            <span className="schedule-group-actions">
                              {(group.status === "pending" ||
                                group.status === "running") && (
                                <button
                                  type="button"
                                  className="action-button secondary"
                                  disabled={busy}
                                  onClick={(event) => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    handleControlGroup(group.group_id, "pause");
                                  }}
                                >
                                  Pause
                                </button>
                              )}
                              {group.status === "paused" && (
                                <button
                                  type="button"
                                  className="action-button secondary"
                                  disabled={busy}
                                  onClick={(event) => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    handleControlGroup(
                                      group.group_id,
                                      "resume",
                                    );
                                  }}
                                >
                                  Resume
                                </button>
                              )}
                              {(group.status === "pending" ||
                                group.status === "running" ||
                                group.status === "paused") && (
                                <button
                                  type="button"
                                  className="action-button danger"
                                  disabled={busy}
                                  onClick={(event) => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    handleControlGroup(
                                      group.group_id,
                                      "cancel",
                                    );
                                  }}
                                >
                                  Cancel
                                </button>
                              )}
                              {canRetry && (
                                <button
                                  type="button"
                                  className="action-button secondary"
                                  disabled={busy}
                                  onClick={(event) => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    handleRetryGroup(group.group_id);
                                  }}
                                >
                                  Retry Failed
                                </button>
                              )}
                            </span>
                          </summary>
                          {group.error && <p role="alert">{group.error}</p>}
                          {loadingGroups[group.group_id] && (
                            <p className="schedule-muted">
                              Loading target details…
                            </p>
                          )}
                          {detail?.targets?.length > 0 && (
                            <table className="schedule-target-table">
                              <thead>
                                <tr>
                                  <th>Target</th>
                                  <th>Status</th>
                                  <th>Duration</th>
                                  <th>Attempts</th>
                                  <th>Error</th>
                                </tr>
                              </thead>
                              <tbody>
                                {detail.targets.map((t) => (
                                  <tr key={t.execution_id}>
                                    <td>{t.target_key}</td>
                                    <td>
                                      <span
                                        className={`schedule-badge is-${t.status}`}
                                      >
                                        {t.status}
                                      </span>
                                    </td>
                                    <td>
                                      {formatDuration(
                                        t.started_at,
                                        t.finished_at,
                                      )}
                                    </td>
                                    <td>
                                      {t.attempts}
                                      {t.retry_count > 0
                                        ? ` (+${t.retry_count} retry)`
                                        : ""}
                                    </td>
                                    <td>{t.error || "—"}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </details>
                      );
                    })}
                  </div>
                )}
              </details>
            </article>
          );
        })}
      </div>
      {!editing &&
        !query.isLoading &&
        !query.error &&
        !query.data?.schedules?.length && (
          <p className="schedule-empty">
            No schedules yet. Add a scheduled task to get started.
          </p>
        )}
      {editing && (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (!zones.includes(config.timezone)) {
              addToast(
                "This timezone is unavailable on the BSM host. Choose UTC or repair the host timezone data.",
                "error",
              );
              return;
            }
            const identifier = existing
              ? scheduleId
              : scheduleId.trim().replace(/\s+/g, "-");
            if (!/^[a-zA-Z0-9_.-]{1,100}$/.test(identifier)) {
              addToast(
                "Use letters, numbers, dots, underscores, or hyphens for the schedule name.",
                "error",
              );
              return;
            }
            if (
              !existing &&
              (query.data?.schedules ?? []).some(
                (entry) => entry.schedule_id === identifier,
              )
            ) {
              addToast(
                "A schedule with this ID already exists. Edit it or choose another name.",
                "error",
              );
              return;
            }
            if (!hasAllRequiredTargets) {
              addToast(
                "Select at least one target for each required target group.",
                "error",
              );
              return;
            }
            const configOptions = config.options ?? {};
            const normalizedOptions = isVerifyTask(config.task)
              ? {
                  ...configOptions,
                  minimum_age_hours:
                    configOptions.minimum_age_hours === ""
                      ? 168
                      : Number(configOptions.minimum_age_hours ?? 168),
                }
              : configOptions;
            const normalizedTargets =
              activeTaskResources.length === 0 ? null : config.targets;
            const payload = {
              task: config.task,
              targets: normalizedTargets,
              execution: {
                mode: execution.mode,
                delay_seconds:
                  execution.delay_seconds === ""
                    ? 0
                    : Number(execution.delay_seconds || 0),
                max_concurrency:
                  execution.max_concurrency === "" ||
                  execution.max_concurrency === null ||
                  execution.max_concurrency === undefined
                    ? null
                    : Number(execution.max_concurrency),
                continue_on_failure: Boolean(execution.continue_on_failure),
                overlap_policy: execution.overlap_policy || "skip",
              },
              enabled: Boolean(config.enabled),
              schedule_kind:
                config.schedule_kind === "once" ? "once" : "recurring",
              run_at:
                config.schedule_kind === "once"
                  ? localDateTimeInputToIso(config.run_at)
                  : null,
              time: config.time,
              timezone: config.timezone,
              weekdays: config.weekdays,
              catch_up: Boolean(config.catch_up),
              options: normalizedOptions,
            };
            if (
              await perform("save_schedule", {
                path: { schedule_id: identifier },
                body: payload,
              })
            )
              setEditing(false);
          }}
        >
          <fieldset className="schedule-editor" disabled={busy}>
            <div className="schedule-editor-header">
              <div>
                <legend className="schedule-editor-title">
                  {existing ? "Edit schedule" : "New schedule"}
                </legend>
                <p className="schedule-muted">
                  Times follow the selected timezone, including daylight-saving
                  changes.
                </p>
              </div>
              <ToggleSwitch
                checked={config.enabled}
                label="Enabled"
                onChange={(checked) => change("enabled", checked)}
              />
            </div>

            <div className="schedule-section">
              <div className="schedule-grid-2">
                <label className="schedule-field">
                  <span>Name</span>
                  <input
                    className="form-input"
                    value={scheduleId}
                    readOnly={existing}
                    required
                    placeholder="e.g. nightly-backup"
                    pattern={"[a-zA-Z0-9_.\\- ]{1,100}"}
                    title="Letters, numbers, dots, underscores, hyphens, and spaces. Spaces become hyphens in the schedule ID."
                    maxLength={100}
                    onChange={(event) => setScheduleId(event.target.value)}
                  />
                </label>
                <div className="schedule-field">
                  <label htmlFor={`${fieldId}-task`}>Task</label>
                  <select
                    id={`${fieldId}-task`}
                    className="form-input"
                    value={config.task}
                    onChange={(event) => handleTaskChange(event.target.value)}
                  >
                    {[
                      ...new Set([
                        ...(query.data?.task_types?.length
                          ? query.data.task_types
                          : ["backup:create", "backup:verify"]),
                        ...Object.keys(query.data?.task_definitions ?? {}),
                        ...(config.task ? [config.task] : []),
                      ]),
                    ].map((task) => (
                      <option key={task} value={task}>
                        {formatTaskLabel(task)}
                      </option>
                    ))}
                  </select>
                  {activeTaskDef?.description && (
                    <small className="form-help-text">
                      {activeTaskDef.description}
                    </small>
                  )}
                </div>
              </div>
            </div>

            {activeTaskResources.length > 0 && (
              <div className="schedule-section">
                {activeTaskResources.map(
                  ({ field, resourceType, title, description }) => {
                    const fetched = targetOptionsByType[resourceType];
                    const fallbackServerOpts =
                      resourceType === "servers"
                        ? [
                            ...new Set([
                              ...serverNames,
                              ...(serverName ? [serverName] : []),
                              ...(defaultServer ? [defaultServer] : []),
                            ]),
                          ]
                            .filter(Boolean)
                            .map((id) => ({ id, label: id }))
                        : [];
                    const baseOptions =
                      fetched && fetched.length > 0
                        ? fetched
                        : fallbackServerOpts;
                    const selected = Array.isArray(config.targets?.[field])
                      ? config.targets[field]
                      : [];
                    const knownIds = new Set(baseOptions.map((o) => o.id));
                    const allOptions = [
                      ...baseOptions,
                      ...selected
                        .filter((id) => !knownIds.has(id))
                        .map((id) => ({ id, label: `${id} (missing)` })),
                    ];
                    return (
                      <div
                        key={`${field}:${resourceType}`}
                        className="schedule-target-picker"
                      >
                        <div className="schedule-target-picker-header">
                          <div className="schedule-target-picker-title">
                            <span className="schedule-section-label">
                              {title}
                            </span>
                            <span className="schedule-count-pill">
                              {selected.length} selected
                            </span>
                          </div>
                          <div className="schedule-target-actions">
                            <button
                              type="button"
                              className="schedule-link-button"
                              disabled={!baseOptions.length}
                              onClick={() =>
                                setResourceSelection(
                                  field,
                                  baseOptions.map((o) => o.id),
                                )
                              }
                            >
                              Select all
                            </button>
                            <button
                              type="button"
                              className="schedule-link-button"
                              disabled={!selected.length}
                              onClick={() => setResourceSelection(field, [])}
                            >
                              Clear
                            </button>
                          </div>
                        </div>
                        {description && (
                          <p className="schedule-muted schedule-target-desc">
                            {description}
                          </p>
                        )}
                        {allOptions.length === 0 ? (
                          <p className="schedule-muted">
                            No {title.toLowerCase()} available.
                          </p>
                        ) : (
                          <div className="schedule-target-options">
                            {allOptions.map((opt) => (
                              <label
                                key={opt.id}
                                className="schedule-target-option"
                              >
                                <input
                                  type="checkbox"
                                  checked={selected.includes(opt.id)}
                                  onChange={(event) => {
                                    const next = event.target.checked
                                      ? [...selected, opt.id]
                                      : selected.filter((v) => v !== opt.id);
                                    setResourceSelection(field, next);
                                  }}
                                />
                                <span>
                                  <strong>{opt.label}</strong>
                                  {opt.description && (
                                    <small className="schedule-muted">
                                      {" "}
                                      — {opt.description}
                                    </small>
                                  )}
                                </span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  },
                )}
              </div>
            )}

            <div className="schedule-section">
              <div className="schedule-grid-2">
                <div className="schedule-field">
                  <label htmlFor={`${fieldId}-schedule-kind`}>
                    Schedule type
                  </label>
                  <select
                    id={`${fieldId}-schedule-kind`}
                    className="form-input"
                    value={config.schedule_kind || "recurring"}
                    onChange={(event) => {
                      const nextKind = event.target.value;
                      setConfig((current) => ({
                        ...current,
                        schedule_kind: nextKind,
                        run_at:
                          nextKind === "once" && !current.run_at
                            ? toLocalDateTimeInput(
                                new Date(Date.now() + 60 * 60 * 1000),
                              )
                            : current.run_at,
                      }));
                    }}
                  >
                    <option value="recurring">
                      Recurring (daily / weekly)
                    </option>
                    <option value="once">One-shot (run once)</option>
                  </select>
                </div>

                {config.schedule_kind === "once" ? (
                  <label className="schedule-field">
                    <span>Run once at (local time)</span>
                    <input
                      className="form-input"
                      type="datetime-local"
                      required
                      value={config.run_at || ""}
                      onChange={(event) => change("run_at", event.target.value)}
                    />
                  </label>
                ) : (
                  <div className="schedule-field">
                    <label htmlFor={`${fieldId}-timezone`}>Timezone</label>
                    <select
                      id={`${fieldId}-timezone`}
                      className="form-input"
                      required
                      value={config.timezone}
                      onChange={(event) =>
                        change("timezone", event.target.value)
                      }
                    >
                      {[...new Set([...zones, config.timezone])].map((zone) => (
                        <option
                          key={zone}
                          value={zone}
                          disabled={!zones.includes(zone)}
                        >
                          {zone === "America/Los_Angeles"
                            ? "Pacific Time (America/Los_Angeles)"
                            : zone.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {config.schedule_kind !== "once" && (
                <>
                  <div className="schedule-grid-2">
                    <label className="schedule-field">
                      <span>Time in selected timezone</span>
                      <input
                        className="form-input"
                        type="time"
                        required
                        value={config.time}
                        onChange={(event) => change("time", event.target.value)}
                      />
                    </label>
                  </div>

                  <fieldset className="schedule-days">
                    <legend className="schedule-section-label">Days</legend>
                    <div className="schedule-days-pills">
                      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                        (day, index) => (
                          <label key={day} className="schedule-day-pill">
                            <input
                              type="checkbox"
                              checked={config.weekdays.includes(index)}
                              onChange={(event) =>
                                change(
                                  "weekdays",
                                  event.target.checked
                                    ? [...config.weekdays, index].sort()
                                    : config.weekdays.filter(
                                        (v) => v !== index,
                                      ),
                                )
                              }
                            />
                            <span>{day}</span>
                          </label>
                        ),
                      )}
                    </div>
                  </fieldset>
                </>
              )}
            </div>

            {activeTaskResources.length > 0 && (
              <div className="schedule-section">
                <div className="schedule-grid-2">
                  <div className="schedule-field">
                    <label htmlFor={`${fieldId}-mode`}>Execution mode</label>
                    <select
                      id={`${fieldId}-mode`}
                      className="form-input"
                      value={execution.mode}
                      onChange={(event) =>
                        changeExecution("mode", event.target.value)
                      }
                    >
                      {allowedModes.map((mode) => (
                        <option key={mode} value={mode}>
                          {mode[0].toUpperCase() + mode.slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>
                  {execution.mode !== "parallel" && (
                    <label className="schedule-field">
                      <span>
                        {execution.mode === "sequential"
                          ? "Pause between targets (seconds)"
                          : "Stagger launch interval (seconds)"}
                      </span>
                      <input
                        className="form-input"
                        type="number"
                        min="0"
                        max="86400"
                        value={execution.delay_seconds ?? 0}
                        onChange={(event) =>
                          changeExecution(
                            "delay_seconds",
                            event.target.value === ""
                              ? ""
                              : Number(event.target.value),
                          )
                        }
                      />
                    </label>
                  )}
                </div>

                {previewUnits.length > 0 && (
                  <div
                    className="schedule-timeline-preview"
                    aria-label="Execution timeline preview"
                  >
                    <div className="schedule-timeline-heading">
                      Execution preview ({previewUnits.length}{" "}
                      {previewUnits.length === 1 ? "target" : "targets"} ·{" "}
                      {execution.mode})
                    </div>
                    <ul className="schedule-timeline-list">
                      {previewUnits.slice(0, 6).map((unit, idx) => {
                        const delay = Number(execution.delay_seconds || 0);
                        let timing = `${config.time || "03:00"}:00 (parallel)`;
                        if (execution.mode === "staggered") {
                          timing = addSecondsToTime(config.time, idx * delay);
                        } else if (execution.mode === "sequential") {
                          timing =
                            idx === 0
                              ? `${config.time || "03:00"}:00 (step 1)`
                              : `Step ${idx + 1}${delay > 0 ? ` (+${delay}s after prior finishes)` : " (after prior finishes)"}`;
                        }
                        return (
                          <li key={unit}>
                            <code>{timing}</code>
                            <span className="schedule-timeline-arrow">→</span>
                            <span>{unit}</span>
                          </li>
                        );
                      })}
                      {previewUnits.length > 6 && (
                        <li className="schedule-muted">
                          +{previewUnits.length - 6} more target(s)
                        </li>
                      )}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {(isBackupTask(config.task) ||
              isVerifyTask(config.task) ||
              (config.task.includes(":") &&
                !(
                  query.data?.task_definitions?.[config.task]?.options_schema
                    ?.properties &&
                  Object.keys(
                    query.data.task_definitions[config.task].options_schema
                      .properties,
                  ).length === 0
                ))) && (
              <div className="schedule-section">
                {isBackupTask(config.task) && (
                  <div className="schedule-task-options">
                    <BackupContents
                      mode={config.options?.mode ?? "default"}
                      components={
                        config.options?.components ?? defaultBackupComponents
                      }
                      allowDefault
                      disabled={busy}
                      onChange={(mode, components) =>
                        change("options", {
                          ...(config.options ?? {}),
                          mode: mode === "default" ? null : mode,
                          components: mode === "selected" ? components : null,
                        })
                      }
                    />
                    <ToggleSwitch
                      checked={Boolean(config.options?.stop_start_server)}
                      label="Stop and restart server during backup"
                      onChange={(checked) =>
                        change("options", {
                          ...(config.options ?? {}),
                          stop_start_server: checked,
                        })
                      }
                    />
                  </div>
                )}
                {!isBackupTask(config.task) &&
                  !isVerifyTask(config.task) &&
                  config.task.includes(":") && (
                    <PluginSettingsFields
                      key={config.task}
                      values={config.options ?? {}}
                      schema={
                        query.data?.task_definitions?.[config.task]
                          ?.options_schema
                      }
                      onChange={(path, value) =>
                        change(
                          "options",
                          path
                            ? updateSetting(config.options ?? {}, path, value)
                            : value,
                        )
                      }
                    />
                  )}
                {isVerifyTask(config.task) && (
                  <div className="schedule-grid-2">
                    <label className="schedule-field">
                      <span>Recheck after (hours)</span>
                      <input
                        className="form-input"
                        type="number"
                        min="0"
                        max="8760"
                        value={config.options?.minimum_age_hours ?? 168}
                        onChange={(event) =>
                          change("options", {
                            ...(config.options ?? {}),
                            minimum_age_hours:
                              event.target.value === ""
                                ? ""
                                : Number(event.target.value),
                          })
                        }
                      />
                      <small className="form-help-text">
                        Unverified archives are always eligible.
                      </small>
                    </label>
                  </div>
                )}
              </div>
            )}

            <details className="schedule-advanced">
              <summary>Advanced options</summary>
              <div className="schedule-advanced-body">
                <div className="schedule-grid-2">
                  {activeTaskResources.length > 0 &&
                    execution.mode !== "sequential" && (
                      <label className="schedule-field">
                        <span>Max concurrency (optional)</span>
                        <input
                          className="form-input"
                          type="number"
                          min="1"
                          max="32"
                          placeholder="Global default"
                          value={execution.max_concurrency ?? ""}
                          onChange={(event) =>
                            changeExecution(
                              "max_concurrency",
                              event.target.value === ""
                                ? null
                                : Number(event.target.value),
                            )
                          }
                        />
                      </label>
                    )}
                  <div className="schedule-field">
                    <label htmlFor={`${fieldId}-overlap`}>Overlap policy</label>
                    <select
                      id={`${fieldId}-overlap`}
                      className="form-input"
                      value={execution.overlap_policy}
                      onChange={(event) =>
                        changeExecution("overlap_policy", event.target.value)
                      }
                    >
                      <option value="skip">Skip overlapping run</option>
                      <option value="queue">Queue one pending run</option>
                      <option value="allow">Allow concurrent runs</option>
                    </select>
                  </div>
                </div>

                <div className="schedule-toggles">
                  {activeTaskResources.length > 0 && (
                    <ToggleSwitch
                      checked={Boolean(execution.continue_on_failure)}
                      label="Continue remaining targets if one target fails"
                      onChange={(checked) =>
                        changeExecution("continue_on_failure", checked)
                      }
                    />
                  )}
                  <ToggleSwitch
                    checked={config.catch_up}
                    label="Run the latest missed occurrence after downtime"
                    onChange={(checked) => change("catch_up", checked)}
                  />
                </div>

                <p className="schedule-muted schedule-clock-note">
                  Your timezone: {browserZone} · BSM host clock:{" "}
                  {query.data?.host_timezone ?? "Unknown"}. New schedules begin
                  at their next occurrence and convert automatically to UTC.
                </p>
              </div>
            </details>

            <div className="schedule-editor-footer">
              <button
                type="submit"
                className="action-button"
                disabled={
                  (config.schedule_kind === "once"
                    ? !localDateTimeInputToIso(config.run_at)
                    : !config.weekdays.length) || !hasAllRequiredTargets
                }
              >
                Save
              </button>
              <button
                type="button"
                className="action-button secondary"
                onClick={() => setEditing(false)}
              >
                Cancel
              </button>
            </div>
          </fieldset>
        </form>
      )}
    </section>
  );
}
