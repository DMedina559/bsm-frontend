import { Activity, Server, Users } from "lucide-react";
import { summarizeFleet } from "../utils/fleetStatus";

export default function OverviewFleetMetrics({ servers, unavailable }) {
  const { running, stopped, playersKnown, players } = summarizeFleet(servers);
  const metrics = [
    {
      label: "Managed servers",
      value: servers.length,
      detail: "Servers visible to your account",
      Icon: Server,
    },
    {
      label: "Running",
      value: running,
      detail: `${stopped} stopped · ${servers.length - running - stopped} other`,
      Icon: Activity,
    },
    {
      label: "Players online",
      value: playersKnown ? players : "—",
      detail: playersKnown
        ? "Across your visible fleet"
        : "Some player counts unavailable",
      Icon: Users,
    },
  ];

  return (
    <section
      className="overview-monitor-group overview-metrics"
      aria-label="Fleet status"
    >
      <h3>Fleet</h3>
      <dl className="overview-monitor-grid">
        {metrics.map(({ label, value, detail, Icon }) => (
          <div className="overview-monitor-stat" key={label} title={detail}>
            <dt>
              <Icon size={13} aria-hidden="true" />
              <span>{label}</span>
            </dt>
            <dd>{unavailable ? "—" : value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
