import { useAccess } from "../app/useAccess";
import { keyedItems } from "../utils/keyedItems";
import BackupContents from "../components/BackupContents";
import { defaultBackupComponents } from "../utils/backupContents";
import { triggerBlobDownload } from "../utils/download";
import { useMetricFormat } from "../app/useMetricFormat";
import { formatByteValue } from "../utils/metricUnits";
import ActionMenu from "../components/ActionMenu";
import { useTimeFormat } from "../app/useTimeFormat";
import Timestamp from "../components/Timestamp";
import { Link } from "react-router-dom";
import "../styles/backup-settings.css";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  Download,
  RefreshCw,
  RotateCcw,
  Trash2,
  ShieldCheck,
  Pin,
  PinOff,
} from "lucide-react";
import { callOperation } from "../api/operations";
import QueryStatus from "../components/QueryStatus";
import Modal from "../components/Modal";
import EmptyServerState from "../components/EmptyServerState";
import FileUploadDropzone from "../components/FileUploadDropzone";
import { queryKeys } from "../app/queryKeys";
import { useResourceQuery, useResourceMutation } from "../app/resourceQueries";
import { useDialog } from "../contexts/DialogContext";
import { useServer } from "../contexts/ServerContext";
import { useToast } from "../contexts/ToastContext";
import { useAuth } from "../contexts/AuthContext";

const labels = {
  server_directory: "Full server directory",
  world: "World",
  "server.properties": "Server properties",
  "allowlist.json": "Allowlist",
  "permissions.json": "Player permissions",
  script_config: "Script configuration (includes secrets)",
  bsm_settings: "BSM server settings",
  behavior_packs: "Behavior packs",
  resource_packs: "Resource packs",
  development_behavior_packs: "Development behavior packs",
  development_resource_packs: "Development resource packs",
};
const unlockOperations = new Set([
  "inspect_server_snapshot",
  "plan_snapshot_restore",
  "dry_run_server_restore",
  "restore_server_snapshot",
  "export_decrypted_snapshot",
  "manage_server_snapshot",
  "prepare_backup_copy",
]);

function saveBlob(blob, filename) {
  triggerBlobDownload(blob, filename);
}

export default function Backups() {
  const { selectedServer } = useServer();
  const { sessionGeneration } = useAuth();
  const [prepared, setPrepared] = useState(null);
  return (
    <ServerBackups
      key={`${sessionGeneration}:${selectedServer}`}
      prepared={prepared?.generation === sessionGeneration ? prepared : null}
      onPrepared={(result) =>
        setPrepared(
          result ? { ...result, generation: sessionGeneration } : null,
        )
      }
    />
  );
}

function ServerBackups({ prepared, onPrepared }) {
  const { units } = useMetricFormat();
  const bytes = (value) =>
    formatByteValue(value, units.memory, units.precision);
  const { date } = useTimeFormat();
  const { selectedServer, setSelectedServer, refreshServers } = useServer();
  const { sessionGeneration } = useAuth();
  const { can } = useAccess();
  const { confirmAction } = useDialog();
  const { addToast } = useToast();
  const snapshots = useResourceQuery("snapshots", selectedServer, {
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });
  const health = useResourceQuery("backupHealth", selectedServer, {
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });
  const [preparedNotice, setPreparedNotice] = useState("");
  const openedPreparedRef = useRef(null);
  const [destination, setDestination] = useState("");
  const [copyName, setCopyName] = useState("");
  const [copyVersion, setCopyVersion] = useState("LATEST");
  const [port, setPort] = useState("19134");
  const [portv6, setPortv6] = useState("19135");
  const [transferring, setTransferring] = useState(false);
  const [transferMessage, setTransferMessage] = useState("");
  const transferringRef = useRef(false);
  const recovery = useResourceQuery("backupRecovery", selectedServer);
  const [encryption, setEncryption] = useState("default");
  const [backupMode, setBackupMode] = useState("default");
  const [backupComponents, setBackupComponents] = useState(
    defaultBackupComponents,
  );
  const [stopStartServer, setStopStartServer] = useState(false);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [label, setLabel] = useState("");
  const [notes, setNotes] = useState("");
  const [selected, setSelected] = useState(null);
  const [inspectorTab, setInspectorTab] = useState("restore");
  const inspectorId = React.useId();
  const [manifest, setManifest] = useState(null);
  const [components, setComponents] = useState([]);
  const [plan, setPlan] = useState(null);
  const [restart, setRestart] = useState(true);
  const [progress, setProgress] = useState("");
  const importSecretRef = useRef("");
  const importSecretInputRef = useRef(null);
  const restoreSecretRef = useRef("");
  const restoreSecretInputRef = useRef(null);
  const manageSecretRef = useRef("");
  const manageSecretInputRef = useRef(null);
  const scopeRef = useRef(new AbortController());
  const transferScopeRef = useRef(new AbortController());
  const clearImportSecret = () => {
    importSecretRef.current = "";
    if (importSecretInputRef.current) importSecretInputRef.current.value = "";
  };
  const clearRestoreSecret = () => {
    restoreSecretRef.current = "";
    if (restoreSecretInputRef.current) restoreSecretInputRef.current.value = "";
  };
  const clearManageSecret = () => {
    manageSecretRef.current = "";
    if (manageSecretInputRef.current) manageSecretInputRef.current.value = "";
  };
  const switchInspectorTab = (nextTab) => {
    if (inspectorTab === "manage" && nextTab !== "manage") clearManageSecret();
    setInspectorTab(nextTab);
  };
  useEffect(() => {
    scopeRef.current = new AbortController();
    transferScopeRef.current = new AbortController();
    return () => {
      scopeRef.current.abort();
      transferScopeRef.current.abort();
      importSecretRef.current = "";
      restoreSecretRef.current = "";
      manageSecretRef.current = "";
    };
  }, [selectedServer, sessionGeneration]);
  const reset = () => {
    setPreparedNotice("");
    setInspectorTab("restore");
    setSelected(null);
    setManifest(null);
    setPlan(null);
    setComponents([]);
    clearRestoreSecret();
    clearManageSecret();
  };

  const execute = async (
    { id, options, wait = true, quiet = false, recoveryKey = "" },
    { session },
  ) => {
    const signal = AbortSignal.any([
      session.signal,
      scopeRef.current.signal,
      ...(quiet || id === "import_server_snapshot"
        ? [transferScopeRef.current.signal]
        : []),
    ]);
    const body =
      unlockOperations.has(id) || id === "import_server_snapshot"
        ? {
            ...options.body,
            ...(recoveryKey ? { recovery_key: recoveryKey } : {}),
          }
        : options.body;
    /** @type {any} */
    const result = await callOperation(id, {
      ...options,
      body,
      session,
      signal,
      timeout: 0,
    });
    if (!wait || !result?.task_id) return result;
    for (;;) {
      signal.throwIfAborted();
      const task = await callOperation("get_task_status", {
        path: { task_id: result.task_id },
        signal,
        session,
      });
      if (!quiet) setProgress(task.message);
      if (task.status === "completed") return task.result;
      if (["failed", "cancelled"].includes(task.status))
        throw new Error(task.error?.message ?? task.message);
      await new Promise((resolve, reject) => {
        const onAbort = () => {
          clearTimeout(timer);
          reject(new DOMException("Cancelled", "AbortError"));
        };
        const timer = setTimeout(() => {
          signal.removeEventListener("abort", onAbort);
          resolve();
        }, 700);
        signal.addEventListener("abort", onAbort, { once: true });
      });
    }
  };
  const write = useResourceMutation(execute, [
    queryKeys.serverBackups(selectedServer),
  ]);
  const read = useResourceMutation(execute, []);
  const busy = write.isPending;
  const reading = read.isPending;
  const readOperations = new Set([
    "download_backup_recovery_report",
    "download_server_snapshot",
  ]);
  const perform = async (id, options = {}, wait = true, recoveryKey = "") => {
    const quiet = readOperations.has(id);
    try {
      return await (quiet ? read : write).mutateAsync({
        id,
        options,
        wait,
        quiet,
        recoveryKey,
      });
    } catch (error) {
      if (error.name !== "AbortError") addToast(error.message, "error");
      return null;
    } finally {
      if (!quiet) setProgress("");
    }
  };
  const path = selectedServer ? { server_name: selectedServer } : {};
  const visibleSnapshots = useMemo(
    () =>
      (snapshots.data ?? [])
        .filter(
          (item) =>
            (filter === "all" ||
              item.purpose === filter ||
              item.origin === filter ||
              (filter === "pinned" && item.pinned) ||
              (filter === "failed" &&
                (item.error || item.verification?.status === "failed"))) &&
            `${item.filename} ${item.label ?? ""} ${item.notes ?? ""}`
              .toLowerCase()
              .includes(search.toLowerCase()),
        )
        .sort(
          (a, b) =>
            (Date.parse(b.created_at ?? "") || 0) -
              (Date.parse(a.created_at ?? "") || 0) ||
            b.filename.localeCompare(a.filename),
        ),
    [snapshots.data, filter, search],
  );
  const archivePath = selected
    ? { ...path, backup_id: selected.backup_id }
    : path;
  const create = async () => {
    if (
      stopStartServer &&
      !(await confirmAction(
        `Stop ${selectedServer} before backing up and restart it afterward? Active players will be disconnected briefly.`,
      ))
    )
      return;
    const encrypted =
      encryption === "default" ? null : encryption === "encrypted";
    const result = await perform("create_server_snapshot", {
      path,
      body: {
        encrypted,
        ...(backupMode === "default" ? {} : { mode: backupMode }),
        ...(backupMode === "selected" ? { components: backupComponents } : {}),
        ...(stopStartServer ? { stop_start_server: true } : {}),
      },
    });
    if (result) {
      const warnings = result.backup?.warnings ?? [];
      addToast(
        warnings.length ? warnings.join(" ") : "Server backup created.",
        warnings.length ? "warning" : "success",
      );
    }
  };
  const inspect = async () => {
    const result = await perform(
      "inspect_server_snapshot",
      {
        path: archivePath,
        body: {},
      },
      true,
      restoreSecretRef.current,
    );
    if (result?.backup?.manifest) {
      setManifest(result.backup.manifest);
      setComponents(
        Object.entries(result.backup.manifest.components)
          .filter(([, state]) => state === "included")
          .map(([name]) => name),
      );
    }
  };
  useEffect(() => {
    if (
      !prepared ||
      prepared.server_name !== selectedServer ||
      openedPreparedRef.current === prepared.backup_id
    )
      return;
    const item = snapshots.data?.find(
      (entry) => entry.backup_id === prepared.backup_id,
    );
    if (!item) return;
    openedPreparedRef.current = prepared.backup_id;
    setSelected(item);
    setInspectorTab("restore");
    setPreparedNotice(
      `Server ${selectedServer} is prepared. Your backup data has not been restored. Inspect the contents, review the restore plan, then restore before starting this server.`,
    );
    onPrepared(null);
  }, [prepared, selectedServer, snapshots.data, onPrepared]);
  const review = async (dryRun = false) => {
    const result = await perform(
      dryRun === true ? "dry_run_server_restore" : "plan_snapshot_restore",
      {
        path: archivePath,
        body: { components },
      },
      true,
      restoreSecretRef.current,
    );
    if (result?.plan) setPlan(result.plan);
  };
  const restore = async () => {
    if (
      !(await confirmAction(
        `Replace the selected data on ${selectedServer}? The Minecraft server will stop while BSM restores it.`,
      ))
    )
      return;
    const result = await perform(
      "restore_server_snapshot",
      {
        path: archivePath,
        body: { components, token: plan.token, restart, stop_running: true },
      },
      true,
      restoreSecretRef.current,
    );
    if (result) {
      addToast(
        result.result?.restart_error ??
          result.result?.cleanup_warning ??
          "Selected components restored.",
        result.status === "partial" ? "warning" : "success",
      );
      reset();
    }
  };
  const transferProgress = (verb) => (loaded, total) =>
    setTransferMessage(
      `${verb}: ${bytes(loaded)}${total ? ` of ${bytes(total)}` : ""}`,
    );
  const manage = async (item, action, extra = {}, recoveryKey = "") => {
    const result = await perform(
      "manage_server_snapshot",
      {
        path: { ...path, backup_id: item.backup_id },
        body: { action, ...extra },
      },
      true,
      recoveryKey,
    );
    if (result) {
      await health.refetch();
      addToast("Backup operation completed.", "success");
    }
  };
  const download = async (item) => {
    if (transferringRef.current) return;
    transferringRef.current = true;
    transferScopeRef.current = new AbortController();
    setTransferMessage("");
    setTransferring(true);
    try {
      const blob = await perform(
        "download_server_snapshot",
        {
          path: { ...path, backup_id: item.backup_id },
          responseType: "blob",
          onDownloadProgress: transferProgress("Downloading"),
        },
        false,
      );
      if (blob) {
        setTimeout(() => {
          saveBlob(blob, item.filename);
        }, 50);
      }
    } finally {
      transferringRef.current = false;
      setTransferring(false);
      setTransferMessage("");
    }
  };
  const uploadFiles = async (files) => {
    const fileList = Array.from(files || []).filter(Boolean);
    if (!fileList.length || transferringRef.current) {
      return;
    }
    transferringRef.current = true;
    transferScopeRef.current = new AbortController();
    setTransferMessage("");
    setTransferring(true);
    const recoveryKey = importSecretRef.current;
    let imported = 0;
    try {
      for (let i = 0; i < fileList.length; i += 1) {
        if (transferScopeRef.current.signal.aborted) break;
        const file = fileList[i];
        const prefix =
          fileList.length > 1
            ? `Uploading ${i + 1} of ${fileList.length}`
            : "Uploading";
        const result = await perform(
          "import_server_snapshot",
          {
            path,
            body: { file },
            onUploadProgress: transferProgress(prefix),
          },
          true,
          recoveryKey,
        );
        if (result) {
          imported += 1;
        }
      }
      if (imported > 0) {
        addToast(
          fileList.length === 1
            ? "Backup imported and validated."
            : `Imported and validated ${imported} of ${fileList.length} backups.`,
          "success",
        );
      }
    } finally {
      clearImportSecret();
      transferringRef.current = false;
      setTransferring(false);
      setTransferMessage("");
    }
  };
  if (!selectedServer)
    return <EmptyServerState message="Select a server to manage backups." />;
  return (
    <div className="container backups-page">
      <div className="header">
        <h1>
          <Archive size={24} aria-hidden="true" /> Backups: {selectedServer}
        </h1>
        <div className="header-actions">
          <button
            type="button"
            className="action-button secondary"
            disabled={reading}
            aria-label="Recovery report"
            onClick={async () => {
              const report = await perform(
                "download_backup_recovery_report",
                { path, responseType: "blob" },
                false,
              );
              if (report) saveBlob(report, "bsm-recovery-report.json");
            }}
          >
            <Download size={16} aria-hidden="true" /> Report
          </button>
          <button
            type="button"
            className="action-button secondary"
            onClick={() => snapshots.refetch()}
          >
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
          <button
            type="button"
            className="action-button secondary"
            disabled={busy}
            aria-label="Prune old"
            onClick={async () => {
              if (
                await confirmAction(
                  "Prune completed archives using the retention setting? Zero disables automatic pruning.",
                )
              )
                await perform("prune_backups", { path });
            }}
          >
            <Trash2 size={16} aria-hidden="true" /> Prune
          </button>
          {can("get_settings") && (
            <Link
              className="action-button secondary"
              to="/bsm-settings?tab=backups"
              aria-label="Backup settings"
            >
              Settings
            </Link>
          )}
        </div>
      </div>
      <QueryStatus query={snapshots} />
      <QueryStatus query={health} />
      <div className="backup-overview-grid">
        {health.data && (
          <section className="card backup-health" aria-label="Backup health">
            <div className="backup-section-heading">
              <h2>Recovery readiness</h2>
              <span className="backup-readiness">
                {health.data.readiness ?? "Checking"}
              </span>
            </div>
            <ul>
              {(health.data.readiness_reasons ?? []).map((reason) => (
                <li key={reason}>
                  {reason}
                  {can("get_settings") &&
                  /destination|external|key|scheduled/.test(
                    reason.toLowerCase(),
                  ) ? (
                    <Link to="/bsm-settings?tab=backups"> Review settings</Link>
                  ) : /verification/.test(reason.toLowerCase()) ? (
                    <button
                      type="button"
                      className="action-button secondary"
                      onClick={() => setFilter("failed")}
                    >
                      Show affected archives
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
            <dl className="backup-stats">
              <div>
                <dt>Recovery points</dt>
                <dd>{health.data.count}</dd>
              </div>
              <div>
                <dt>Storage used</dt>
                <dd>{bytes(health.data.total_bytes)}</dd>
              </div>
              <div>
                <dt>Last backup</dt>
                <dd>
                  {health.data.last_success_at ? (
                    <Timestamp value={health.data.last_success_at} />
                  ) : (
                    "Never"
                  )}
                </dd>
              </div>
              <div>
                <dt>Last verified</dt>
                <dd>
                  {health.data.last_verified_at ? (
                    <Timestamp value={health.data.last_verified_at} />
                  ) : (
                    "Never"
                  )}
                </dd>
              </div>
            </dl>
            <details className="backup-health-details">
              <summary>Recovery and destination details</summary>
              {health.data.recovery_backup_id && (
                <p>
                  Latest usable recovery point:{" "}
                  <code>{health.data.recovery_backup_id}</code>
                </p>
              )}
              {health.data.drill && (
                <p>
                  Last isolated drill: {health.data.drill.status} ·{" "}
                  {<Timestamp value={health.data.drill.checked_at} />} ·{" "}
                  {health.data.drill.checked_files ?? 0} files checked
                </p>
              )}
              {Object.entries(health.data.destinations ?? {}).map(
                ([name, destination]) => (
                  <p key={name}>
                    {name}:{" "}
                    {!destination.enabled
                      ? "Disabled"
                      : !destination.available
                        ? "Unavailable"
                        : `${bytes(destination.available_bytes)} free${destination.low_space ? " — low space" : ""}`}
                  </p>
                ),
              )}
            </details>
            {(health.data.failed_count > 0 ||
              health.data.destination_failures > 0) && (
              <p className="message-warning" role="alert">
                {health.data.failed_count} failed verification ·{" "}
                {health.data.destination_failures} destination copies need
                attention
              </p>
            )}
            {!!health.data.missing_key_ids?.length && (
              <p role="alert">
                Recovery keys are missing for{" "}
                {health.data.missing_key_ids.join(", ")}. Use their emergency
                kits.
              </p>
            )}
            {!!health.data.older_key_ids?.length && (
              <p>
                Older backups still require {health.data.older_key_ids.length}{" "}
                previous encryption keys. Keep their emergency kits.
              </p>
            )}
            {health.data.schedule && (
              <p>
                Schedule: {health.data.schedule.enabled ? "Enabled" : "Paused"}.
                Next run:{" "}
                {health.data.schedule.next_run_at ? (
                  <Timestamp value={health.data.schedule.next_run_at} />
                ) : (
                  "None"
                )}
                . Last result: {health.data.schedule.last_status ?? "Not run"}.{" "}
                {health.data.schedule.last_error ?? ""}
              </p>
            )}
            {health.data.last_error && (
              <p role="alert">{health.data.last_error}</p>
            )}
          </section>
        )}
        <QueryStatus query={recovery} />
        {recovery.data?.active && (
          <section className="message-warning">
            <p>
              {recovery.data.error ??
                (recovery.data.committed
                  ? "Restore committed; cleanup needs attention."
                  : "An interrupted restore needs recovery before this server can start.")}
            </p>
            <button
              type="button"
              className="action-button"
              disabled={busy}
              onClick={async () => {
                if (
                  await confirmAction(
                    "Retry restore recovery? Stop the Minecraft server first if rollback is required.",
                  )
                ) {
                  await perform("recover_server_backup", { path });
                  await recovery.refetch();
                }
              }}
            >
              Retry recovery
            </button>
          </section>
        )}
        <section className="card backup-create">
          <h2>Create backup</h2>
          <BackupContents
            mode={backupMode}
            components={backupComponents}
            disabled={busy}
            allowDefault
            onChange={(mode, selected) => {
              setBackupMode(mode);
              setBackupComponents(selected);
            }}
          />
          <label>
            Encryption{" "}
            <select
              className="form-input"
              value={encryption}
              disabled={busy}
              onChange={(e) => setEncryption(e.target.value)}
            >
              <option value="default">Use configured default</option>
              <option value="encrypted">Encrypted</option>
              <option value="plain">Unencrypted</option>
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={stopStartServer}
              disabled={busy}
              onChange={(e) => setStopStartServer(e.target.checked)}
            />{" "}
            Stop and restart server during backup
          </label>{" "}
          <button
            type="button"
            className="action-button"
            disabled={
              busy ||
              (backupMode === "selected" && backupComponents.length === 0)
            }
            onClick={create}
          >
            Create backup
          </button>
          <details>
            <summary>Import a backup</summary>
            <form onSubmit={(event) => event.preventDefault()}>
              <label>
                Recovery key (if encrypted){" "}
                <input
                  className="form-input"
                  ref={importSecretInputRef}
                  type="password"
                  name="recovery_key"
                  autoComplete="off"
                  onChange={(e) => {
                    importSecretRef.current = e.target.value;
                  }}
                />
              </label>
            </form>
            <FileUploadDropzone
              compact
              title="Import Backups (.bsmbackup, .tar)"
              description="Drag and drop backup archives here, or choose one or more from your device."
              uploadingDescription={
                transferMessage || "Uploading and validating backup…"
              }
              inputLabel="Backup file"
              accept=".bsmbackup,.tar"
              multiple
              uploading={transferring}
              disabled={busy || transferring}
              onFilesSelect={uploadFiles}
              onInvalidFile={(file) =>
                addToast(
                  `Unsupported file "${file.name}". Expected .bsmbackup or .tar.`,
                  "error",
                )
              }
            />
          </details>
        </section>
      </div>
      {progress && (
        <p role="status" className="message info">
          {progress}
        </p>
      )}
      {transferring && transferMessage && (
        <p role="status">{transferMessage}</p>
      )}
      {busy && (
        <p className="form-help-text">
          A backup task is running. You can refresh, download, or browse backup
          details while it finishes.
        </p>
      )}
      {transferring && (
        <button
          type="button"
          className="action-button secondary"
          onClick={() => {
            transferScopeRef.current.abort();
            transferScopeRef.current = new AbortController();
          }}
        >
          Cancel transfer
        </button>
      )}
      <div className="backup-section-heading backup-history-heading">
        <h2>Recovery points</h2>
        {can("list_schedules") && (
          <Link className="action-button secondary" to="/scheduler">
            Schedules
          </Link>
        )}
      </div>
      <div className="button-group backup-filters">
        <label>
          Find backups
          <input
            className="form-input"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Label, notes, or filename"
          />
        </label>
        <label>
          Filter
          <select
            className="form-input"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            {[
              ["all", "All archives"],
              ["manual", "Manual"],
              ["scheduled", "Scheduled"],
              ["pre_update", "Before update"],
              ["pre_start", "Before start"],
              ["pre_restore", "Safety backups"],
              ["imported", "Imported"],
              ["pinned", "Pinned"],
              ["failed", "Needs attention"],
            ].map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
      </div>
      {snapshots.isFetching && snapshots.data !== undefined && (
        <p className="form-help-text" role="status">
          Refreshing recovery points… Existing results remain visible.
        </p>
      )}
      <div className="backup-history-table" aria-busy={snapshots.isFetching}>
        <table className="table responsive-card-table">
          <thead>
            <tr>
              <th>Archive</th>
              <th>Size</th>
              <th>Protection</th>
              <th className="actions-column">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visibleSnapshots.map((item, index) => (
              <React.Fragment key={item.backup_id}>
                {(index === 0 ||
                  date(item.created_at ?? 0) !==
                    date(visibleSnapshots[index - 1].created_at ?? 0)) && (
                  <tr className="backup-date-group table-group-row">
                    <th colSpan={4} scope="colgroup">
                      {item.created_at
                        ? date(item.created_at)
                        : "Date unavailable"}
                    </th>
                  </tr>
                )}
                <tr>
                  <td data-label="Archive" className="backup-archive-cell">
                    <div className="backup-archive-meta">
                      <strong>
                        {item.label ||
                          (item.created_at ? (
                            <Timestamp value={item.created_at} />
                          ) : (
                            "Server backup"
                          ))}
                      </strong>
                      <small className="archive-filename" title={item.filename}>
                        {item.filename}
                      </small>

                      {item.notes && <p>{item.notes}</p>}
                      {item.drill && (
                        <small>Recovery drill: {item.drill.status}</small>
                      )}
                      <small>
                        {item.origin === "imported"
                          ? "Imported"
                          : ({
                              manual: "Manual backup",
                              scheduled: "Scheduled backup",
                              pre_update: "Before update",
                              pre_start: "Before start",
                              pre_restore: "Restore safety backup",
                            }[item.purpose] ?? "Archive")}
                      </small>
                      {item.error && <p role="alert">{item.error}</p>}
                    </div>
                  </td>
                  <td data-label="Size">{bytes(item.size)}</td>
                  <td
                    data-label="Protection"
                    className="backup-protection-cell"
                  >
                    <div className="backup-protection-meta">
                      <div>{item.encrypted ? "Encrypted" : "Unencrypted"}</div>
                      <div>
                        {item.verification?.status ?? "unverified"}
                        {item.verification?.verified_at && (
                          <span>
                            {" "}
                            ·{" "}
                            {
                              <Timestamp
                                value={item.verification.verified_at}
                              />
                            }
                          </span>
                        )}
                        {item.pinned && <span> · Pinned</span>}
                        {item.protected_until && (
                          <span>
                            {" "}
                            · Protected until{" "}
                            {<Timestamp value={item.protected_until} />}
                          </span>
                        )}
                      </div>
                      {Object.entries(item.copies ?? {}).map(([name, copy]) => (
                        <p key={name}>
                          {name}: {copy.status}
                          {copy.error ? ` — ${copy.error}` : ""}
                        </p>
                      ))}
                    </div>
                  </td>
                  <td className="actions-column">
                    <div className="table-actions table-actions-right">
                      <button
                        type="button"
                        className="action-button secondary compact"
                        disabled={reading || transferring}
                        onClick={() => download(item)}
                      >
                        <Download size={14} aria-hidden="true" /> Download
                      </button>
                      <button
                        type="button"
                        className="action-button compact"
                        disabled={!!item.error}
                        onClick={() => {
                          reset();
                          setSelected(item);
                          setLabel(item.label ?? "");
                          setNotes(item.notes ?? "");
                        }}
                      >
                        <RotateCcw size={14} aria-hidden="true" /> Inspect
                      </button>
                      <button
                        type="button"
                        className="action-button secondary compact"
                        disabled={busy}
                        onClick={() => manage(item, "verify")}
                      >
                        <ShieldCheck size={14} aria-hidden="true" /> Verify
                      </button>
                      <ActionMenu
                        label={`More options for ${item.label || item.filename}`}
                        disabled={busy}
                        items={[
                          {
                            label: "Recovery drill",
                            Icon: ShieldCheck,
                            disabled: !!item.error,
                            onClick: () => manage(item, "drill"),
                          },
                          {
                            label: item.pinned ? "Unpin" : "Pin",
                            Icon: item.pinned ? PinOff : Pin,
                            onClick: () =>
                              manage(item, item.pinned ? "unpin" : "pin"),
                          },
                          {
                            label: "Delete",
                            Icon: Trash2,
                            disabled: Boolean(item.pinned),
                            onClick: async () => {
                              if (
                                await confirmAction(
                                  `Permanently delete backup ${item.label || item.filename}?`,
                                )
                              ) {
                                const result = await perform(
                                  "delete_server_snapshot",
                                  {
                                    path: {
                                      ...path,
                                      backup_id: item.backup_id,
                                    },
                                  },
                                  false,
                                );
                                if (result) {
                                  if (selected?.backup_id === item.backup_id)
                                    reset();
                                  await health.refetch();
                                  addToast("Backup deleted.", "success");
                                }
                              }
                            },
                          },
                        ]}
                      />
                    </div>
                  </td>
                </tr>
              </React.Fragment>
            ))}
            {visibleSnapshots.length === 0 && (
              <tr className="no-servers-row">
                <td colSpan={4} className="backup-list-state">
                  {snapshots.data === undefined && !snapshots.error ? (
                    <span role="status">Loading recovery points…</span>
                  ) : snapshots.error ? (
                    "Recovery points could not be loaded or refreshed. Retry the request above."
                  ) : filter !== "all" || search.trim() ? (
                    "No backups match this view."
                  ) : (
                    "No recovery points yet. Create or import a backup to get started."
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {selected && (
        <Modal
          title="Inspect backup"
          className="backup-inspector"
          onClose={reset}
        >
          {preparedNotice && (
            <p role="status" className="message warning">
              {preparedNotice}
            </p>
          )}
          <p className="backup-inspector-hint">
            Inspect this archive, select components, then review a restore plan.
          </p>
          <dl className="backup-summary">
            <div>
              <dt>Archive</dt>
              <dd>{selected.filename}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>
                {selected.created_at ? (
                  <Timestamp value={selected.created_at} />
                ) : (
                  "Unknown"
                )}
              </dd>
            </div>
            <div>
              <dt>Size</dt>
              <dd>{bytes(selected.size)}</dd>
            </div>
            <div>
              <dt>Encryption</dt>
              <dd>{selected.encrypted ? "Encrypted" : "Unencrypted"}</dd>
            </div>
            <div>
              <dt>Verification</dt>
              <dd>{selected.verification?.status ?? "unverified"}</dd>
            </div>
          </dl>
          <div
            className="backup-inspector-tabs"
            role="tablist"
            aria-label="Backup inspector sections"
          >
            {[
              ["restore", "Restore options"],
              ["details", "Details"],
              ["manage", "Manage"],
            ].map(([key, name], index, tabs) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`${inspectorId}-${key}-tab`}
                aria-controls={`${inspectorId}-${key}-panel`}
                aria-selected={inspectorTab === key}
                tabIndex={inspectorTab === key ? 0 : -1}
                onClick={() => switchInspectorTab(key)}
                onKeyDown={(event) => {
                  const next =
                    event.key === "ArrowRight"
                      ? (index + 1) % tabs.length
                      : event.key === "ArrowLeft"
                        ? (index + tabs.length - 1) % tabs.length
                        : event.key === "Home"
                          ? 0
                          : event.key === "End"
                            ? tabs.length - 1
                            : null;
                  if (next !== null) {
                    event.preventDefault();
                    switchInspectorTab(tabs[next][0]);
                    event.currentTarget.parentElement
                      .querySelectorAll('[role="tab"]')
                      [next].focus();
                  }
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <section
            role="tabpanel"
            id={`${inspectorId}-restore-panel`}
            aria-labelledby={`${inspectorId}-restore-tab`}
            hidden={inspectorTab !== "restore"}
          >
            <ol className="backup-restore-steps" aria-label="Restore progress">
              {["Inspect archive", "Select components", "Review restore"].map(
                (name, index) => (
                  <li
                    key={name}
                    aria-current={
                      index === (plan ? 2 : manifest ? 1 : 0)
                        ? "step"
                        : undefined
                    }
                  >
                    {name}
                  </li>
                ),
              )}
            </ol>
            {!manifest ? (
              <>
                <p>
                  Validate and inspect this archive before choosing what to
                  restore.
                </p>
                {selected.encrypted && (
                  <form onSubmit={(event) => event.preventDefault()}>
                    <label>
                      Recovery key (leave blank to use the stored key)
                      <input
                        className="form-input"
                        ref={restoreSecretInputRef}
                        type="password"
                        name="recovery_key"
                        autoComplete="off"
                        onChange={(e) => {
                          restoreSecretRef.current = e.target.value;
                        }}
                      />
                    </label>
                  </form>
                )}
                <button
                  type="button"
                  className="action-button"
                  disabled={busy}
                  onClick={inspect}
                >
                  Inspect
                </button>
              </>
            ) : (
              <>
                <p>
                  Captured {<Timestamp value={manifest.created_at} />} from{" "}
                  {manifest.source_server}, world {manifest.source_world}.
                  Bedrock {manifest.bedrock_version}; BSM {manifest.bsm_version}
                  .
                </p>
                <details>
                  <summary>
                    File inventory ({manifest.files?.length ?? 0})
                  </summary>
                  {(manifest.files?.length ?? 0) > 500 && (
                    <p>
                      Showing the first 500 files. Download the archive for the
                      complete inventory.
                    </p>
                  )}
                  <ul>
                    {(manifest.files ?? []).slice(0, 500).map((file) => (
                      <li key={file.path}>
                        {file.path} · {file.size} bytes
                      </li>
                    ))}
                  </ul>
                </details>
                {!plan ? (
                  <>
                    <button
                      type="button"
                      className="action-button secondary"
                      disabled={busy}
                      onClick={() =>
                        setComponents(
                          Object.keys(manifest.components).filter(
                            (name) => manifest.components[name] === "included",
                          ),
                        )
                      }
                    >
                      Select all
                    </button>
                    <fieldset disabled={busy}>
                      <legend>Components to restore</legend>
                      {Object.entries(manifest.components).map(
                        ([name, state]) => (
                          <label
                            key={name}
                            style={{ display: "block", margin: "0.5rem 0" }}
                          >
                            <input
                              className="form-input"
                              type="checkbox"
                              disabled={state !== "included"}
                              checked={components.includes(name)}
                              onChange={(e) =>
                                setComponents(
                                  e.target.checked
                                    ? [...components, name]
                                    : components.filter((c) => c !== name),
                                )
                              }
                            />
                            {labels[name]}
                            {state === "absent"
                              ? manifest.selected_components &&
                                !manifest.selected_components.includes(name)
                                ? " — excluded from this backup"
                                : manifest.selected_components
                                  ? " — source absent"
                                  : " — absent in this backup"
                              : ""}
                          </label>
                        ),
                      )}
                    </fieldset>
                    <button
                      type="button"
                      className="action-button"
                      disabled={busy || !components.length}
                      onClick={() => review(false)}
                    >
                      Review restore
                    </button>{" "}
                    <button
                      type="button"
                      className="action-button secondary"
                      disabled={busy || !components.length}
                      onClick={() => review(true)}
                    >
                      Dry run
                    </button>
                  </>
                ) : (
                  <>
                    <h3>Replace on {selectedServer}</h3>
                    {plan.dry_run && (
                      <p role="status">
                        Dry run: {plan.checked_files} selected files copied and
                        checked in isolation. The server was not stopped.
                      </p>
                    )}
                    {plan.sufficient_space === false && (
                      <p role="alert">
                        Insufficient free space. Free storage and review again
                        before restoring.
                      </p>
                    )}
                    {!!plan.volumes?.length && (
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Storage volume</th>
                            <th>Required</th>
                            <th>Available</th>
                            <th>Result</th>
                          </tr>
                        </thead>
                        <tbody>
                          {keyedItems(plan.volumes).map(
                            ({ item: volume, key }) => (
                              <tr key={key}>
                                <td>{volume.roles.join(" + ")}</td>
                                <td>{bytes(volume.required_bytes)}</td>
                                <td>{bytes(volume.available_bytes)}</td>
                                <td>
                                  {volume.sufficient
                                    ? "Enough space"
                                    : "Not enough space"}
                                </td>
                              </tr>
                            ),
                          )}
                        </tbody>
                      </table>
                    )}
                    {components.some((component) =>
                      [
                        "script_config",
                        "bsm_settings",
                        "permissions.json",
                        "allowlist.json",
                      ].includes(component),
                    ) && (
                      <p className="message-warning" role="note">
                        This selection may replace script secrets, module
                        permissions, player access, or custom settings.
                        Sensitive values are hidden.
                      </p>
                    )}
                    <p>
                      A protected safety backup will be created before any files
                      are replaced.
                    </p>
                    <p>
                      {Object.entries(plan.change_counts ?? {})
                        .map(([action, count]) => `${count} ${action}`)
                        .join(" · ")}
                    </p>
                    <details>
                      <summary>File changes</summary>
                      <ul>
                        {(plan.changes ?? []).map((change) => (
                          <li key={`${change.component}:${change.path}`}>
                            {change.action}: {change.path}
                          </li>
                        ))}
                      </ul>
                      {plan.changes_truncated && (
                        <p>
                          Showing the first 1,000 changes. Totals include all
                          files.
                        </p>
                      )}
                    </details>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Setting</th>
                          <th>Current</th>
                          <th>Backup</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(plan.setting_changes ?? []).map((change) => (
                          <tr key={`${change.component}:${change.key}`}>
                            <td>{change.key}</td>
                            <td>{change.before ?? "Absent"}</td>
                            <td>{change.after ?? "Absent"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <ul>
                      {Object.entries(plan.destinations ?? {}).map(
                        ([name, destination]) => (
                          <li key={name}>
                            {labels[name]} → {destination}
                          </li>
                        ),
                      )}
                    </ul>
                    {(plan.warnings ?? []).map((warning) => (
                      <p key={warning} className="message-warning">
                        {warning}
                      </p>
                    ))}
                    <p>
                      Required staging and recovery space:{" "}
                      {bytes(plan.required_bytes)}.
                    </p>
                    <label>
                      <input
                        className="form-input"
                        type="checkbox"
                        checked={restart}
                        disabled={busy}
                        onChange={(e) => setRestart(e.target.checked)}
                      />
                      Restart after success if the server was running
                    </label>
                    <div className="button-group">
                      <button
                        type="button"
                        className="action-button secondary"
                        disabled={busy}
                        onClick={() => setPlan(null)}
                      >
                        Change selection
                      </button>
                      <button
                        type="button"
                        className="action-button danger-button"
                        disabled={busy || plan.sufficient_space === false}
                        onClick={restore}
                      >
                        Restore
                      </button>
                    </div>
                  </>
                )}
              </>
            )}
          </section>
          <section
            role="tabpanel"
            id={`${inspectorId}-details-panel`}
            aria-labelledby={`${inspectorId}-details-tab`}
            hidden={inspectorTab !== "details"}
          >
            <details>
              <summary>Capture timings</summary>
              <dl className="backup-timings">
                {Object.entries(selected.stage_durations_ms ?? {}).map(
                  ([stage, duration]) => (
                    <div key={stage}>
                      <dt>{stage}</dt>
                      <dd>{(duration / 1000).toFixed(2)} seconds</dd>
                    </div>
                  ),
                )}
              </dl>
            </details>
            <details>
              <summary>Label and notes</summary>
              <label>
                Label
                <input
                  className="form-input"
                  maxLength={120}
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                />
              </label>
              <label>
                Notes
                <textarea
                  className="form-input"
                  rows={4}
                  maxLength={2000}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </label>
              <p>
                Labels and notes stay with this manager; archive downloads keep
                their original contents.
              </p>
              <button
                type="button"
                className="action-button secondary"
                disabled={busy}
                onClick={() => manage(selected, "annotate", { label, notes })}
              >
                Save
              </button>
            </details>
          </section>
          <section
            role="tabpanel"
            id={`${inspectorId}-manage-panel`}
            aria-labelledby={`${inspectorId}-manage-tab`}
            hidden={inspectorTab !== "manage"}
          >
            {manifest && can("export_decrypted_snapshot", selectedServer) && (
              <button
                type="button"
                className="action-button secondary"
                disabled={busy}
                onClick={async () => {
                  if (
                    await confirmAction(
                      "Export an unencrypted copy containing server secrets?",
                    )
                  ) {
                    const blob = await perform(
                      "export_decrypted_snapshot",
                      { path: archivePath, body: {}, responseType: "blob" },
                      false,
                      restoreSecretRef.current,
                    );
                    if (blob) saveBlob(blob, "decrypted.bsmbackup");
                  }
                }}
              >
                Export decrypted
              </button>
            )}{" "}
            <details>
              <summary>Recovery key and destinations</summary>
              <form onSubmit={(event) => event.preventDefault()}>
                <label>
                  Emergency-kit recovery key
                  <input
                    className="form-input"
                    ref={manageSecretInputRef}
                    type="password"
                    name="recovery_key"
                    autoComplete="off"
                    onChange={(event) => {
                      manageSecretRef.current = event.target.value;
                    }}
                  />
                </label>
              </form>
              <button
                type="button"
                className="action-button secondary"
                disabled={busy || !selected.encrypted}
                onClick={async () => {
                  const key = manageSecretRef.current;
                  try {
                    await manage(selected, "test_key", {}, key);
                  } finally {
                    clearManageSecret();
                  }
                }}
              >
                Test key
              </button>
              <label>
                Destination name
                <input
                  className="form-input"
                  value={destination}
                  onChange={(event) => setDestination(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="action-button secondary"
                disabled={busy || !destination}
                onClick={() => manage(selected, "copy", { destination })}
              >
                Copy
              </button>
            </details>
            {can("prepare_backup_copy", selectedServer) && (
              <details>
                <summary>Restore as a new server</summary>
                <p>
                  Install a stopped server, remap its ports, then review and
                  restore the prepared archive on that server. Autostart stays
                  disabled.
                </p>
                <label>
                  New server name
                  <input
                    className="form-input"
                    value={copyName}
                    onChange={(event) => setCopyName(event.target.value)}
                  />
                </label>
                <label>
                  Bedrock version
                  <input
                    className="form-input"
                    value={copyVersion}
                    onChange={(event) => setCopyVersion(event.target.value)}
                  />
                </label>
                <label>
                  IPv4 port
                  <input
                    className="form-input"
                    type="number"
                    min="1"
                    max="65535"
                    value={port}
                    onChange={(event) => setPort(event.target.value)}
                  />
                </label>
                <label>
                  IPv6 port
                  <input
                    className="form-input"
                    type="number"
                    min="1"
                    max="65535"
                    value={portv6}
                    onChange={(event) => setPortv6(event.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="action-button"
                  disabled={busy || !copyName.trim()}
                  onClick={async () => {
                    const trimmedName = copyName.trim();
                    const parsedPort = Number(port);
                    const parsedPortv6 = Number(portv6);
                    if (!trimmedName) {
                      addToast("Enter a new server name.", "error");
                      return;
                    }
                    if (
                      !String(port).trim() ||
                      !Number.isInteger(parsedPort) ||
                      parsedPort < 1 ||
                      parsedPort > 65535 ||
                      !String(portv6).trim() ||
                      !Number.isInteger(parsedPortv6) ||
                      parsedPortv6 < 1 ||
                      parsedPortv6 > 65535
                    ) {
                      addToast(
                        "Enter valid IPv4 and IPv6 ports between 1 and 65535.",
                        "error",
                      );
                      return;
                    }
                    if (
                      !(await confirmAction(
                        `Install a stopped server named ${trimmedName} for this backup?`,
                      ))
                    )
                      return;
                    const result = await perform(
                      "prepare_backup_copy",
                      {
                        path: archivePath,
                        body: {
                          target_server: trimmedName,
                          target_version: copyVersion.trim() || "LATEST",
                          server_port: parsedPort,
                          server_portv6: parsedPortv6,
                        },
                      },
                      true,
                      restoreSecretRef.current,
                    );
                    if (result) {
                      addToast(
                        "New server prepared. Continue with restore review; no data has been restored yet.",
                        "info",
                      );
                      onPrepared(result);
                      await refreshServers?.();
                      await setSelectedServer(result.server_name);
                    }
                  }}
                >
                  Prepare new server
                </button>
              </details>
            )}
          </section>
          {progress && <p role="status">{progress}</p>}
        </Modal>
      )}
    </div>
  );
}
