import React from "react";
import { HardDrive, RefreshCw } from "lucide-react";
import { useMetricFormat } from "../../app/useMetricFormat";

export default function OverviewStorageSummary({
  storage,
  loading,
  onRefresh,
}) {
  const { bytes } = useMetricFormat();
  if (!storage) return null;

  const primaryDisk = storage.disks?.[0];
  const contentAndDownloads =
    (storage.content_worlds_bytes ?? 0) +
    (storage.content_addons_bytes ?? 0) +
    (storage.downloads_bytes ?? 0);
  const pluginsAndData =
    (storage.plugins_bytes ?? 0) + (storage.plugin_data_bytes ?? 0);

  const items = [
    {
      label: "BSM Total",
      value: bytes(storage.bsm_total_bytes ?? 0),
      detail: "Servers + backups + content libraries + downloads + plugins",
    },
    {
      label: "Servers",
      value: bytes(storage.servers_total_bytes ?? 0),
      detail: "All installed Bedrock server directories",
    },
    {
      label: "Backups",
      value: bytes(storage.backups_total_bytes ?? 0),
      detail: "Local backup archives",
    },
    {
      label: "Content & Zips",
      value: bytes(contentAndDownloads),
      detail: `Worlds: ${bytes(storage.content_worlds_bytes ?? 0)} · Addons: ${bytes(storage.content_addons_bytes ?? 0)} · Downloads: ${bytes(storage.downloads_bytes ?? 0)}`,
    },
    {
      label: "Plugins & Data",
      value: bytes(pluginsAndData),
      detail: `Plugin code: ${bytes(storage.plugins_bytes ?? 0)} · Plugin data: ${bytes(storage.plugin_data_bytes ?? 0)}`,
    },
    ...(primaryDisk
      ? [
          {
            label: "Disk Free",
            value: bytes(primaryDisk.free_bytes),
            detail: `${bytes(primaryDisk.free_bytes)} free of ${bytes(primaryDisk.total_bytes)} (${primaryDisk.used_percent}% used · ${primaryDisk.label})`,
          },
        ]
      : []),
  ];

  return (
    <section className="monitor-panel" aria-label="Storage usage">
      <div className="monitor-panel-heading">
        <h2>
          <HardDrive size={16} aria-hidden="true" /> Storage
        </h2>
        {onRefresh && (
          <button
            type="button"
            className="action-button secondary compact"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh storage usage"
            title="Recalculate storage usage"
          >
            <RefreshCw size={14} aria-hidden="true" />
            {loading ? "Scanning…" : "Refresh"}
          </button>
        )}
      </div>
      <dl className="monitor-detail-grid">
        {items.map(({ label, value, detail }) => (
          <div key={label} title={detail}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
