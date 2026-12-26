import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Power, RefreshCw, RotateCw, ServerCog } from "lucide-react";
import { callOperation } from "../api/operations";
import { sessionRuntime } from "../app/sessionRuntime";
import { useAccess } from "../app/useAccess";
import { useResourceQuery } from "../app/resourceQueries";
import { useDialog } from "../contexts/DialogContext";
import { useToast } from "../contexts/ToastContext";
import { useWebSocket } from "../contexts/WebSocketContext";
import { hostingModeLabel, labelFor } from "./diagnostics/format";
import "../styles/diagnostics.css";

const DEFAULT_POLL_INTERVAL_MS = 1000;
const DEFAULT_POLL_TIMEOUT_MS = 90000;
const DEGRADED_READY_THRESHOLD = 3;

function sleepWithAbort(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function pollForRestartedHealth({
  previousInstanceId,
  signal,
  session,
  pollIntervalMs,
  pollTimeoutMs,
}) {
  const deadline = Date.now() + pollTimeoutMs;
  let degradedReadyPolls = 0;

  while (Date.now() < deadline) {
    await sleepWithAbort(pollIntervalMs, signal);
    if (signal.aborted || !sessionRuntime.isCurrent(session)) {
      throw new DOMException("Aborted", "AbortError");
    }
    try {
      const health = await callOperation("get_application_health", { signal });
      if (signal.aborted || !sessionRuntime.isCurrent(session)) {
        throw new DOMException("Aborted", "AbortError");
      }
      const newInstance =
        typeof health?.instance_id === "string" &&
        health.instance_id.length > 0 &&
        health.instance_id !== previousInstanceId;
      if (
        newInstance &&
        health.ready === true &&
        health.lifecycle === "ready"
      ) {
        if (health.health === "healthy") {
          return { health, degraded: false };
        }
        degradedReadyPolls += 1;
        if (degradedReadyPolls >= DEGRADED_READY_THRESHOLD) {
          return { health, degraded: true };
        }
      }
    } catch (error) {
      if (error?.name === "AbortError" || signal.aborted) throw error;
      // Ignore transient connection/502/503/504 errors while the runtime restarts.
    }
  }
  throw new Error(
    "Timed out waiting for the restarted web runtime to become healthy. Check the host logs or refresh this page.",
  );
}

export default function RuntimeControlPanel({
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  pollTimeoutMs = DEFAULT_POLL_TIMEOUT_MS,
} = {}) {
  const { can } = useAccess();
  const canRead = can("get_web_runtime");
  const canRestart = can("restart_web_runtime");
  const canShutdown = can("shutdown_web_runtime");
  const queryClient = useQueryClient();
  const dialog = useDialog();
  const toast = useToast();
  const { reconnect } = useWebSocket({ optional: true });

  const [lifecycleState, setLifecycleState] = useState("idle");
  const [statusMessage, setStatusMessage] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const controllerRef = useRef(/** @type {AbortController | null} */ (null));

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    return () => {
      controller.abort();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, []);

  const query = useResourceQuery("webRuntime", undefined, {
    enabled: canRead,
    retry: false,
  });

  const runtime = query.data;
  const busy =
    lifecycleState === "restarting" || lifecycleState === "shutting_down";
  const unavailable = query.error?.status === 503;

  const handleRestart = useCallback(async () => {
    if (!runtime || busy || !runtime.restart_supported) return;
    if (dialog?.confirmAction) {
      const confirmed = await dialog.confirmAction({
        title: "Restart web runtime",
        message:
          "Restart the Bedrock Server Manager web runtime? Active connections will briefly disconnect, and running Minecraft servers will be stopped cleanly and automatically restored once the new runtime is ready.",
        confirmLabel: "Restart runtime",
      });
      if (!confirmed) return;
    }

    const controller = new AbortController();
    controllerRef.current?.abort();
    controllerRef.current = controller;
    const session = sessionRuntime.capture();

    setLifecycleState("restarting");
    setErrorMessage(null);
    setStatusMessage("Requesting web runtime restart…");

    try {
      const receipt = await callOperation("restart_web_runtime", {
        body: {},
        signal: controller.signal,
        session,
      });
      if (controller.signal.aborted || !sessionRuntime.isCurrent(session)) {
        return;
      }
      const previousInstanceId = receipt?.instance_id || runtime.instance_id;
      setStatusMessage(
        "Restart accepted. Waiting for the new runtime generation to become healthy…",
      );
      toast?.addToast(
        "Web runtime restart accepted. Waiting for reconnection…",
        "info",
      );

      const { degraded } = await pollForRestartedHealth({
        previousInstanceId,
        signal: controller.signal,
        session,
        pollIntervalMs,
        pollTimeoutMs,
      });
      if (controller.signal.aborted || !sessionRuntime.isCurrent(session)) {
        return;
      }

      reconnect?.();
      await queryClient.invalidateQueries();
      if (controller.signal.aborted || !sessionRuntime.isCurrent(session)) {
        return;
      }

      setLifecycleState("idle");
      setStatusMessage(
        degraded
          ? "Web runtime restarted and reconnected (application ready; health degraded)."
          : "Web runtime restarted and reconnected.",
      );
      toast?.addToast(
        degraded
          ? "Web runtime restarted and reconnected (health degraded)."
          : "Web runtime restarted and reconnected.",
        degraded ? "warning" : "success",
      );
    } catch (error) {
      if (error?.name === "AbortError" || controller.signal.aborted) return;
      const message = error?.message || "Failed to restart the web runtime.";
      setLifecycleState("idle");
      setStatusMessage(null);
      setErrorMessage(message);
      toast?.addToast(message, "error");
    }
  }, [
    runtime,
    busy,
    dialog,
    toast,
    reconnect,
    queryClient,
    pollIntervalMs,
    pollTimeoutMs,
  ]);

  const handleShutdown = useCallback(async () => {
    if (!runtime || busy) return;
    if (dialog?.confirmAction) {
      const confirmed = await dialog.confirmAction({
        title: "Shut down web runtime",
        message:
          "Shut down the Bedrock Server Manager web runtime? All managed Minecraft servers will be stopped and the web interface will remain offline until started again from the host or service manager.",
        confirmLabel: "Shut down",
        variant: "danger",
      });
      if (!confirmed) return;
    }

    const controller = new AbortController();
    controllerRef.current?.abort();
    controllerRef.current = controller;
    const session = sessionRuntime.capture();

    setLifecycleState("shutting_down");
    setErrorMessage(null);
    setStatusMessage("Requesting web runtime shutdown…");

    try {
      await callOperation("shutdown_web_runtime", {
        body: {},
        signal: controller.signal,
        session,
      });
      if (controller.signal.aborted || !sessionRuntime.isCurrent(session)) {
        return;
      }
      setStatusMessage(
        "Shutdown accepted. The web runtime is draining requests and stopping.",
      );
      toast?.addToast("Web runtime shutdown accepted.", "info");
    } catch (error) {
      if (error?.name === "AbortError" || controller.signal.aborted) return;
      const message = error?.message || "Failed to shut down the web runtime.";
      setLifecycleState("idle");
      setStatusMessage(null);
      setErrorMessage(message);
      toast?.addToast(message, "error");
    }
  }, [runtime, busy, dialog, toast]);

  if (!canRead) return null;

  return (
    <section
      className="diagnostic-card runtime-control-card"
      aria-labelledby="application-runtime-heading"
    >
      <header className="diagnostic-card-heading">
        <ServerCog size={24} aria-hidden="true" />
        <div>
          <h2 id="application-runtime-heading">Application runtime</h2>
          <p className="monitor-muted">
            Hosting configuration and web runtime lifecycle controls. Restart to
            apply web server changes such as CORS origins or bind settings.
          </p>
        </div>
      </header>

      {query.isPending && <p role="status">Loading runtime configuration…</p>}

      {unavailable && (
        <p className="diagnostic-notice" role="status">
          Runtime lifecycle control is unavailable for this ASGI host.
        </p>
      )}

      {query.error && !unavailable && (
        <div role="alert" className="message message-error">
          {query.error.message || "Could not load runtime status."}
        </div>
      )}

      {statusMessage && (
        <p className="diagnostic-notice" role="status" aria-live="polite">
          {statusMessage}
        </p>
      )}

      {errorMessage && (
        <div role="alert" className="message message-error">
          {errorMessage}
        </div>
      )}

      {runtime && (
        <>
          <dl className="diagnostic-values runtime-control-grid">
            <div>
              <dt>Hosting mode</dt>
              <dd>{hostingModeLabel(runtime.hosting_mode)}</dd>
            </div>
            <div>
              <dt>Lifecycle</dt>
              <dd>{labelFor(runtime.phase)}</dd>
            </div>
            <div>
              <dt>Debug logging</dt>
              <dd>{runtime.debug ? "Enabled" : "Disabled"}</dd>
            </div>
            <div>
              <dt>Auto-reload</dt>
              <dd>{runtime.reload_enabled ? "Enabled" : "Disabled"}</dd>
            </div>
            <div>
              <dt>Restart support</dt>
              <dd>{runtime.restart_supported ? "Supported" : "Unavailable"}</dd>
            </div>
            <div>
              <dt>Process ID</dt>
              <dd>{String(runtime.pid)}</dd>
            </div>
            <div className="runtime-control-instance">
              <dt>Instance ID</dt>
              <dd>
                <code>{runtime.instance_id}</code>
              </dd>
            </div>
          </dl>

          {canRestart && !runtime.restart_supported && (
            <p className="monitor-muted">
              {runtime.reload_enabled
                ? "In-process restart is disabled while auto-reload mode is active."
                : "This hosting mode does not support in-process restart."}
            </p>
          )}

          <div className="diagnostic-actions runtime-control-actions">
            <button
              type="button"
              className="action-button secondary"
              disabled={busy || query.isFetching}
              onClick={() => void query.refetch()}
            >
              <RefreshCw
                size={16}
                aria-hidden="true"
                className={query.isFetching ? "spin" : ""}
              />
              Refresh runtime
            </button>
            {canRestart && (
              <button
                type="button"
                className="action-button primary-button"
                disabled={
                  busy ||
                  !runtime.restart_supported ||
                  runtime.phase !== "ready"
                }
                onClick={() => void handleRestart()}
              >
                <RotateCw
                  size={16}
                  aria-hidden="true"
                  className={lifecycleState === "restarting" ? "spin" : ""}
                />
                {lifecycleState === "restarting"
                  ? "Restarting…"
                  : "Restart web runtime"}
              </button>
            )}
            {canShutdown && (
              <button
                type="button"
                className="action-button danger-button"
                disabled={busy || runtime.phase !== "ready"}
                onClick={() => void handleShutdown()}
              >
                <Power size={16} aria-hidden="true" />
                {lifecycleState === "shutting_down"
                  ? "Shutting down…"
                  : "Shut down web runtime"}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
