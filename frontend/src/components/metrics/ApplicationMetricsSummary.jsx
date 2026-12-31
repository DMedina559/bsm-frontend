import { useMetricFormat } from "../../app/useMetricFormat";
import { useApplicationMetrics } from "../../app/useApplicationMetrics";
import "../../styles/application-monitor.css";
export default function ApplicationMetricsSummary() {
  const query = useApplicationMetrics();
  const { bytes, memory, number: metric } = useMetricFormat();
  const sample = query.data?.latest;
  const diskFree =
    typeof sample?.disk_free_bytes === "number"
      ? bytes(sample.disk_free_bytes)
      : "—";
  const diskTitle =
    typeof sample?.disk_free_bytes === "number" &&
    typeof sample?.disk_total_bytes === "number"
      ? `${bytes(sample.disk_free_bytes)} free of ${bytes(sample.disk_total_bytes)} (${sample.disk_used_percent ?? 0}% used)`
      : "Host disk free space";
  return (
    <section
      className="application-summary"
      aria-label="Application performance"
    >
      <div className="application-summary-groups">
        {[
          [
            "Application",
            [
              ["CPU", metric(sample?.app_cpu_percent, "%")],
              ["Memory", memory(sample?.app_ram_mb)],
              ["Tasks", metric(sample?.background_task_count, "", 0)],
            ],
          ],
          [
            "System",
            [
              ["CPU", metric(sample?.sys_cpu_percent, "%")],
              ["Memory", metric(sample?.sys_ram_percent, "%")],
              ["Used", memory(sample?.sys_ram_mb)],
              ["Disk Free", diskFree],
            ],
          ],
        ].map(([title, metrics]) => (
          <section
            key={title}
            className="overview-monitor-group"
            aria-label={`${title} metrics`}
          >
            <h3>{title}</h3>
            <dl className="overview-monitor-grid application-metric-grid">
              {metrics.map(([label, value]) => (
                <div
                  key={label}
                  className="overview-monitor-stat"
                  title={
                    label === "Tasks"
                      ? "Unfinished managed operations, including plugin tasks. Infrastructure async tasks are excluded."
                      : label === "Used"
                        ? "Host system memory currently in use."
                        : label === "Disk Free"
                          ? diskTitle
                          : undefined
                  }
                >
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      {query.error && (
        <p className="application-metrics-hint">
          Metrics unavailable{sample ? " · showing last sample" : ""}
        </p>
      )}
    </section>
  );
}
