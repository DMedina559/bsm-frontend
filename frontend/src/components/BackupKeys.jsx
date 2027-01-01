import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { callOperation } from "../api/operations";
import { triggerBlobDownload } from "../utils/download";
import { useToast } from "../contexts/ToastContext";
import { useDialog } from "../contexts/DialogContext";

export default function BackupKeys() {
  const [backupKeys, setBackupKeys] = useState(null);
  const [busy, setBusy] = useState(false);
  const { addToast } = useToast();
  const { confirmAction } = useDialog();
  const controllerRef = useRef(null);
  useEffect(() => () => controllerRef.current?.abort(), []);
  const run = async (action) => {
    const controller = new AbortController();
    controllerRef.current?.abort();
    controllerRef.current = controller;
    setBusy(true);
    try {
      await action(controller.signal);
    } catch (error) {
      if (!controller.signal.aborted && error?.name !== "AbortError") {
        addToast(error.message || "Key operation failed.", "error");
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  return (
    <section className="settings-group">
      <h3>Recovery keys</h3>
      <p>
        Keep an emergency kit outside this host. Older archives still need their
        original keys. Key operations apply immediately and can also be managed
        from <Link to="/credentials">Administration → Credentials</Link>.
      </p>
      <div className="button-group">
        <button
          type="button"
          className="action-button secondary"
          disabled={busy}
          onClick={() =>
            run(async (signal) => {
              const result = await callOperation("list_host_credentials", {
                signal,
              });
              if (!signal.aborted) setBackupKeys(result?.backup ?? null);
            })
          }
        >
          Load recovery keys
        </button>
        <button
          type="button"
          className="action-button secondary"
          disabled={busy}
          onClick={() =>
            run(async (signal) => {
              if (
                !(await confirmAction(
                  "Generate a new active backup key? Older keys will be retained.",
                ))
              )
                return;
              if (signal.aborted) return;
              await callOperation("rotate_host_credential", {
                path: { credential_kind: "backup" },
                signal,
              });
              const result = await callOperation("list_host_credentials", {
                signal,
              });
              if (!signal.aborted) setBackupKeys(result?.backup ?? null);
            })
          }
        >
          Generate / rotate key
        </button>
      </div>
      {backupKeys?.error && (
        <p className="form-help-text" role="alert">
          {backupKeys.error}
        </p>
      )}
      {(backupKeys?.keys ?? []).map((key) => (
        <div className="backup-destination" key={key.key_id}>
          <code>
            {key.key_id}
            {backupKeys.active_key_id === key.key_id ? " (active)" : ""}
          </code>
          <button
            type="button"
            className="action-button secondary"
            disabled={busy}
            onClick={() =>
              run(async (signal) => {
                const blob = await callOperation(
                  "download_credential_backup_emergency_kit",
                  {
                    path: { key_id: key.key_id },
                    responseType: "blob",
                    signal,
                  },
                );
                if (!signal.aborted)
                  triggerBlobDownload(blob, "bsm-backup-emergency-kit.txt");
              })
            }
          >
            Download emergency kit
          </button>
        </div>
      ))}
    </section>
  );
}
