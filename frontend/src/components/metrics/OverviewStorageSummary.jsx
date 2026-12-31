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

  const items = [
    {
      label: "BSM Total",
      value: bytes(storage.bsm_total_bytes ?? 0),
      detail: "Servers + backups + content libraries + downloads",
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
    <section className="overview-monitor-group" aria-label="Storage usage">
      <div className="overview-storage-heading">
        <h3>
          <HardDrive size={13} aria-hidden="true" /> Storage
        </h3>
        {onRefresh && (
          <button
            type="button"
            className="action-button secondary compact"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh storage usage"
            title="Recalculate storage usage"
          >
            <RefreshCw size={12} aria-hidden="true" />
          </button>
        )}
      </div>
      <dl className="overview-monitor-grid">
        {items.map(({ label, value, detail }) => (
          <div className="overview-monitor-stat" key={label} title={detail}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
