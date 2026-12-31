import React, { useState } from "react";
import { HardDrive, RefreshCw } from "lucide-react";
import { callOperation } from "../../api/operations";
import { useMetricFormat } from "../../app/useMetricFormat";
import { useResourceQuery } from "../../app/resourceQueries";

export default function ServerStoragePanel({ serverName }) {
  const { bytes } = useMetricFormat();
  const [refreshing, setRefreshing] = useState(false);
  const [refreshedData, setRefreshedData] = useState(null);
  const query = useResourceQuery("serverStorage", serverName, {
    enabled: Boolean(serverName),
    retry: false,
  });

  const storage = refreshedData ?? query.data;
  if (!storage) return null;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await callOperation("get_server_storage", {
        path: { server_name: serverName },
        query: { refresh: true },
      });
      if (res?.storage) setRefreshedData(res.storage);
    } finally {
      setRefreshing(false);
    }
  };

  const activeWorld = storage.worlds?.find((w) => w.is_active);
  const stats = [
    {
      label: "Server Total",
      value: bytes(storage.total_bytes),
      detail: "Entire server directory",
    },
    {
      label: storage.active_world_name
        ? `World (${storage.active_world_name})`
        : "Active World",
      value: bytes(storage.active_world_bytes),
      detail: activeWorld
        ? `LevelDB: ${bytes(activeWorld.db_size_bytes)} · Behavior packs: ${bytes(activeWorld.behavior_packs_bytes)} · Resource packs: ${bytes(activeWorld.resource_packs_bytes)}`
        : "Active world directory size",
    },
    {
      label: "Installed Addons",
      value: bytes(storage.addons_bytes),
      detail: "World behavior/resource packs + system packs",
    },
    {
      label: `Backups (${storage.backups_count ?? 0})`,
      value: bytes(storage.backups_bytes),
      detail: "Local backup archives for this server",
    },
    {
      label: "Logs",
      value: bytes(storage.logs_bytes ?? 0),
      detail: "Server log files",
    },
    {
      label: "Server Files",
      value: bytes(storage.other_bytes ?? 0),
      detail: "Bedrock binaries, libraries, and configuration files",
    },
  ];

  return (
    <section
      className="monitor-panel monitor-storage"
      aria-labelledby="monitor-storage-title"
    >
      <div className="monitor-panel-heading">
        <h2 id="monitor-storage-title">
          <HardDrive size={16} aria-hidden="true" /> Storage Usage
        </h2>
        <button
          type="button"
          className="action-button secondary compact"
          onClick={() => void handleRefresh()}
          disabled={refreshing || query.isFetching}
          aria-label="Refresh server storage"
          title="Recalculate server disk usage"
        >
          <RefreshCw size={14} aria-hidden="true" />
          {refreshing ? "Scanning…" : "Refresh"}
        </button>
      </div>
      <dl className="overview-monitor-grid">
        {stats.map(({ label, value, detail }) => (
          <div className="overview-monitor-stat" key={label} title={detail}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
