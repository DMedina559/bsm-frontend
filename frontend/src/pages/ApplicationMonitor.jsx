import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useAccess } from "../app/useAccess";
import { getPreferenceIdentity } from "../app/backendIdentity";
import { useAuth } from "../contexts/AuthContext";
import ApplicationMetrics from "../components/metrics/ApplicationMetrics";
import ApplicationStoragePanel from "../components/metrics/ApplicationStoragePanel";
import ApplicationDiagnostics from "../components/diagnostics/ApplicationDiagnostics";
import AuditLogPanel from "../components/diagnostics/AuditLogPanel";
import BackgroundTasksPanel from "../components/diagnostics/BackgroundTasksPanel";
import "../styles/application-monitor.css";

const TAB_LABELS = {
  metrics: "Metrics",
  storage: "Storage",
  diagnostics: "Diagnostics",
  tasks: "Background Tasks",
  audit: "Audit Log",
};

export default function ApplicationMonitor() {
  const { user, sessionGeneration } = useAuth() || {};
  const [params, setParams] = useSearchParams();
  const { can } = useAccess();

  const tabs = useMemo(() => {
    const items = ["metrics"];
    if (can("get_application_diagnostics")) items.push("diagnostics");
    if (can("list_tasks")) items.push("tasks");
    if (can("list_audit_logs")) items.push("audit");
    if (can("get_application_storage")) items.push("storage");
    return items;
  }, [can]);

  const requested = params.get("view") || "metrics";
  const active = tabs.includes(requested) ? requested : tabs[0];

  const setSelected = (value) =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set("view", value);
      return next;
    });

  const sessionKey = `${getPreferenceIdentity(user)}:${sessionGeneration ?? 0}`;

  return (
    <div className="container application-monitor">
      <header className="header">
        <h1>Application Monitor</h1>
      </header>
      {tabs.length > 1 && (
        <div
          className="monitor-tabs"
          role="tablist"
          aria-label="Application monitor views"
        >
          {tabs.map((tab, index) => (
            <button
              type="button"
              key={tab}
              role="tab"
              id={`monitor-${tab}-tab`}
              aria-controls={`monitor-${tab}-panel`}
              aria-selected={active === tab}
              tabIndex={active === tab ? 0 : -1}
              onClick={() => setSelected(tab)}
              onKeyDown={(event) => {
                const count = tabs.length;
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? count - 1
                      : event.key === "ArrowRight"
                        ? (index + 1) % count
                        : event.key === "ArrowLeft"
                          ? (index - 1 + count) % count
                          : null;
                if (next !== null) {
                  event.preventDefault();
                  setSelected(tabs[next]);
                  event.currentTarget.parentElement
                    .querySelectorAll('[role="tab"]')
                    [next].focus();
                }
              }}
            >
              {TAB_LABELS[tab]}
            </button>
          ))}
        </div>
      )}
      <section
        id={`monitor-${active}-panel`}
        role={tabs.length > 1 ? "tabpanel" : undefined}
        aria-labelledby={tabs.length > 1 ? `monitor-${active}-tab` : undefined}
      >
        {active === "storage" ? (
          <ApplicationStoragePanel key={sessionKey} />
        ) : active === "diagnostics" ? (
          <ApplicationDiagnostics key={sessionKey} />
        ) : active === "tasks" ? (
          <BackgroundTasksPanel key={sessionKey} />
        ) : active === "audit" ? (
          <AuditLogPanel key={sessionKey} />
        ) : (
          <ApplicationMetrics key={sessionKey} />
        )}
      </section>
    </div>
  );
}
