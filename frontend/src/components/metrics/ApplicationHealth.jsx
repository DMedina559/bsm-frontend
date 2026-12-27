import { useEffect } from "react";
import Timestamp from "../Timestamp";
import { useAccess } from "../../app/useAccess";
import { useResourceQuery } from "../../app/resourceQueries";
import { useWebSocket } from "../../contexts/WebSocketContext";
import { labelFor } from "../diagnostics/format";
import { subsystemDescriptions } from "../diagnostics/subsystems";

const labels = {
  lifecycle: "Application runtime",
  database: "Database",
  state: "Application state",
  metrics: "Metrics collector",
  scheduler: "Scheduler",
  process_manager: "Process manager",
  timezone_data: "Timezone database",
};

const SUBSYSTEM_STATUS_META = {
  ok: { label: "Healthy", className: "check-healthy" },
  healthy: { label: "Healthy", className: "check-healthy" },
  degraded: { label: "Degraded", className: "check-degraded" },
  unhealthy: { label: "Unhealthy", className: "check-unhealthy" },
  unavailable: { label: "Unavailable", className: "check-degraded" },
  unknown: { label: "Not assessed", className: "check-unassessed" },
  unassessed: { label: "Not assessed", className: "check-unassessed" },
};

export default function ApplicationHealth() {
  const { can } = useAccess();
  const canDiagnostics = can("get_application_diagnostics");
  const diagnosticsEnabled = canDiagnostics;
  const { isConnected, subscribe, unsubscribe } = useWebSocket({
    optional: true,
  });
  const query = useResourceQuery("applicationHealth", undefined, {
    refetchInterval: 30000,
    refetchIntervalInBackground: true,
    retry: false,
  });
  const diagnosticsQuery = useResourceQuery("diagnostics", undefined, {
    enabled: diagnosticsEnabled,
    refetchInterval: isConnected ? 60000 : 30000,
    refetchIntervalInBackground: true,
    retry: false,
  });
  const { refetch } = query;
  const { refetch: refetchDiagnostics } = diagnosticsQuery;

  useEffect(() => {
    if (!isConnected) {
      void refetch();
      return;
    }
    subscribe("health");
    void refetch();
    return () => {
      unsubscribe("health");
    };
  }, [isConnected, subscribe, unsubscribe, refetch]);

  useEffect(() => {
    if (!diagnosticsEnabled) {
      return;
    }
    if (!isConnected) {
      void refetchDiagnostics();
      return;
    }
    subscribe("diagnostics");
    void refetchDiagnostics();
    return () => {
      unsubscribe("diagnostics");
    };
  }, [
    diagnosticsEnabled,
    isConnected,
    subscribe,
    unsubscribe,
    refetchDiagnostics,
  ]);

  const sections = diagnosticsQuery.data?.sections ?? [];
  const summaryStatus = diagnosticsQuery.data?.summary?.status;
  const hasUnhealthySection =
    summaryStatus === "unhealthy" ||
    sections.some((item) => item.status === "unhealthy");
  const hasDegradedSection =
    summaryStatus === "degraded" ||
    summaryStatus === "unavailable" ||
    sections.some(
      (item) => item.status === "degraded" || item.status === "unavailable",
    );

  const label = query.error
    ? "Unavailable"
    : query.isPending
      ? "Checking"
      : query.data?.health === "unhealthy" || hasUnhealthySection
        ? "Unhealthy"
        : query.data?.health === "degraded" || hasDegradedSection
          ? "Degraded"
          : query.data?.health === "healthy"
            ? "Healthy"
            : "Degraded";

  useEffect(() => {
    if (typeof document === "undefined") return;
    const strip = (title) =>
      title.replace(/^(🚨\s*\[Unhealthy\]\s*|⚠️\s*\[Degraded\]\s*)/, "");
    const cleanTitle = strip(document.title);
    if (label === "Degraded") {
      document.title = `⚠️ [Degraded] ${cleanTitle}`;
    } else if (label === "Unhealthy") {
      document.title = `🚨 [Unhealthy] ${cleanTitle}`;
    } else {
      document.title = cleanTitle;
    }
    return () => {
      document.title = strip(document.title);
    };
  }, [label]);

  return (
    <details
      className={`application-health health-${label.toLowerCase()}`}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary
        aria-label={`Connection and application health: ${label}`}
        title="API connection and application health"
      >
        <span className="application-health-dot" aria-hidden="true" />
        {query.error || query.isPending ? label : `Connected · ${label}`}
      </summary>
      <div className="application-health-popover">
        <h3>Connection and health</h3>
        {query.error ? (
          <p role="status">Health checks unavailable. Try again shortly.</p>
        ) : query.isPending ? (
          <p role="status">Checking services…</p>
        ) : (
          <ul>
            <li>
              <strong>API connection</strong>
              <span
                className={isConnected ? "check-healthy" : "check-degraded"}
              >
                {isConnected ? "Connected" : "Polling"}
              </span>
            </li>
            {sections.length > 0
              ? sections.map((section) => {
                  const meta =
                    SUBSYSTEM_STATUS_META[section.status] ??
                    SUBSYSTEM_STATUS_META.unknown;
                  const detail =
                    section.issues?.[0]?.message ||
                    subsystemDescriptions[section.data?.kind ?? section.name] ||
                    "Subsystem active";
                  return (
                    <li key={section.name}>
                      <strong>{labelFor(section.name)}</strong>
                      <span className={meta.className}>{meta.label}</span>
                      <small>{detail}</small>
                    </li>
                  );
                })
              : Object.entries(query.data?.checks ?? {}).map(
                  ([name, check]) => (
                    <li key={name}>
                      <strong>{labels[name] ?? name}</strong>
                      <span
                        className={
                          check.healthy
                            ? "check-healthy"
                            : query.data?.health === "unhealthy"
                              ? "check-unhealthy"
                              : "check-degraded"
                        }
                      >
                        {check.healthy
                          ? "Healthy"
                          : query.data?.health === "unhealthy"
                            ? "Unhealthy"
                            : "Degraded"}
                      </span>
                      <small>{check.message}</small>
                    </li>
                  ),
                )}
          </ul>
        )}
        {query.data &&
          !query.error &&
          Number.isFinite(query.data.checked_at) && (
            <span
              className="application-health-checked"
              title="Health checks refresh every 30 seconds"
            >
              Checked{" "}
              <Timestamp
                value={query.data.checked_at}
                unit="seconds"
                kind="time"
              />{" "}
              · every 30s
            </span>
          )}
        <button
          type="button"
          className="action-button secondary"
          disabled={query.isFetching || diagnosticsQuery.isFetching}
          onClick={() => {
            void query.refetch();
            if (canDiagnostics) void diagnosticsQuery.refetch();
          }}
        >
          Check again
        </button>
      </div>
    </details>
  );
}
