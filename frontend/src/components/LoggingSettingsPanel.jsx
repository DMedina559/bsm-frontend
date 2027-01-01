import React, { useEffect, useId, useState } from "react";
import { callOperation } from "../api/operations";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { logger } from "../utils/logger";

const LEVELS = ["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL", "NOTSET"];
const MIB = 1024 * 1024;

function normalizeLogLevel(value) {
  switch (value) {
    case "DEBUG":
    case "INFO":
    case "WARNING":
    case "ERROR":
    case "CRITICAL":
    case "NOTSET":
      return value;
    default:
      return "INFO";
  }
}

function configToForm(cfg) {
  return {
    logging_level: normalizeLogLevel(cfg?.logging_level || "DEBUG"),
    console_logging_level: normalizeLogLevel(
      cfg?.console_logging_level || "INFO",
    ),
    log_keep: cfg?.log_keep ?? 5,
    log_max_mb: Math.max(1, Math.round((cfg?.log_max_bytes ?? 10 * MIB) / MIB)),
    log_backup_count: cfg?.log_backup_count ?? 4,
  };
}

export default function LoggingSettingsPanel({ onSaved }) {
  const { sessionGeneration } = useAuth() ?? {};
  const { addToast } = useToast();
  const baseId = useId();
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    logging_level: "DEBUG",
    console_logging_level: "INFO",
    log_keep: 5,
    log_max_mb: 10,
    log_backup_count: 4,
  });

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setLoadFailed(false);
    setError("");
    callOperation("get_logging_config", { signal: controller.signal })
      .then((cfg) => {
        if (!active || !cfg) return;
        setForm(configToForm(cfg));
      })
      .catch((err) => {
        if (!active || err?.name === "AbortError") return;
        logger.error("[LoggingSettings] Failed to load logging settings:", err);
        setLoadFailed(true);
        setError(err?.message || "Could not load logging settings.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [sessionGeneration, reloadKey]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const payload = {
        logging_level: normalizeLogLevel(form.logging_level),
        console_logging_level: normalizeLogLevel(form.console_logging_level),
        log_keep: Number(form.log_keep),
        log_max_bytes: Math.max(
          65536,
          Math.round(Number(form.log_max_mb) * MIB),
        ),
        log_backup_count: Number(form.log_backup_count),
      };
      const updated = await callOperation("update_logging_config", {
        body: payload,
      });
      if (updated) setForm(configToForm(updated));
      addToast("Logging settings saved and applied live.", "success");
      onSaved?.(updated);
    } catch (err) {
      logger.error("[LoggingSettings] Failed to save logging settings:", err);
      setError(err?.message || "Could not save logging settings.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="log-settings-panel" role="status">
        Loading logging settings…
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div className="log-settings-panel">
        <div role="alert" className="validation-error">
          {error || "Could not load logging settings."}
        </div>
        <div className="log-settings-actions">
          <button
            type="button"
            className="action-button secondary"
            onClick={() => setReloadKey((k) => k + 1)}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="log-settings-panel"
      onSubmit={handleSubmit}
      aria-label="Logging settings"
      aria-busy={saving}
    >
      <div className="log-settings-grid">
        <div className="log-settings-field">
          <label htmlFor={`${baseId}-file-level`}>File log level</label>
          <select
            id={`${baseId}-file-level`}
            className="form-input"
            value={form.logging_level}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, logging_level: e.target.value }))
            }
          >
            {LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
        </div>

        <div className="log-settings-field">
          <label htmlFor={`${baseId}-console-level`}>Console log level</label>
          <select
            id={`${baseId}-console-level`}
            className="form-input"
            value={form.console_logging_level}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                console_logging_level: e.target.value,
              }))
            }
          >
            {LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
        </div>

        <div className="log-settings-field">
          <label htmlFor={`${baseId}-log-keep`}>Retained session files</label>
          <input
            id={`${baseId}-log-keep`}
            type="number"
            className="form-input"
            required
            step={1}
            min={1}
            max={100}
            value={form.log_keep}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, log_keep: e.target.value }))
            }
          />
        </div>

        <div className="log-settings-field">
          <label htmlFor={`${baseId}-log-max-mb`}>Max file size (MiB)</label>
          <input
            id={`${baseId}-log-max-mb`}
            type="number"
            className="form-input"
            required
            step={1}
            min={1}
            max={100}
            value={form.log_max_mb}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, log_max_mb: e.target.value }))
            }
          />
        </div>

        <div className="log-settings-field">
          <label htmlFor={`${baseId}-log-backup-count`}>Rotated backups</label>
          <input
            id={`${baseId}-log-backup-count`}
            type="number"
            className="form-input"
            required
            step={1}
            min={0}
            max={50}
            value={form.log_backup_count}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                log_backup_count: e.target.value,
              }))
            }
          />
        </div>
      </div>

      {error && (
        <div role="alert" className="validation-error">
          {error}
        </div>
      )}

      <div className="log-settings-actions">
        <span className="help-text">
          Stored in bootstrap JSON (DB-free). Level and rotation changes apply
          immediately.
        </span>
        <button
          type="submit"
          className="action-button primary"
          disabled={saving}
        >
          {saving ? "Saving…" : "Save logging settings"}
        </button>
      </div>
    </form>
  );
}
