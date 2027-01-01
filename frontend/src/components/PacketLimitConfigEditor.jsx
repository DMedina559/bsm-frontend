import React, { useMemo, useState } from "react";
import { Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { callOperation } from "../api/operations";
import { queryKeys } from "../app/queryKeys";
import { useResourceMutation, useResourceQuery } from "../app/resourceQueries";
import QueryStatus from "./QueryStatus";
import { ToggleSwitch } from "./ui";
import { useToast } from "../contexts/ToastContext";

let nextGroupKey = 0;
function createGroupKey() {
  nextGroupKey += 1;
  return `plc-group-${nextGroupKey}`;
}

function toEditableGroups(limitGroups) {
  if (!Array.isArray(limitGroups)) return [];
  return limitGroups.map((group) => ({
    key: createGroupKey(),
    packetIds: Array.isArray(group?.minecraftPacketIds)
      ? group.minecraftPacketIds.join(", ")
      : "",
    drainRatePerSec: String(group?.algorithm?.params?.drainRatePerSec ?? "10"),
    maxBucketSize: String(group?.algorithm?.params?.maxBucketSize ?? "50"),
  }));
}

function toEditableDefault(defaultAlgorithm) {
  if (!defaultAlgorithm?.params) {
    return { enabled: false, drainRatePerSec: "10", maxBucketSize: "50" };
  }
  return {
    enabled: true,
    drainRatePerSec: String(defaultAlgorithm.params.drainRatePerSec ?? "10"),
    maxBucketSize: String(defaultAlgorithm.params.maxBucketSize ?? "50"),
  };
}

function parsePacketIds(raw) {
  const tokens = String(raw ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (tokens.length === 0) {
    return { error: "Enter at least one non-negative packet ID." };
  }
  const ids = [];
  for (const token of tokens) {
    if (!/^\d+$/.test(token)) {
      return {
        error: `Invalid packet ID '${token}'. Use non-negative integers.`,
      };
    }
    ids.push(Number(token));
  }
  return { ids };
}

function parseBucketParams(drainRaw, bucketRaw) {
  const drain = Number(drainRaw);
  if (!Number.isFinite(drain) || drain < 0 || drain > 10000) {
    return { error: "drainRatePerSec must be a number in [0, 10000]." };
  }
  if (!/^\d+$/.test(String(bucketRaw ?? "").trim())) {
    return { error: "maxBucketSize must be an integer in [1, 10000]." };
  }
  const bucket = Number(bucketRaw);
  if (bucket < 1 || bucket > 10000) {
    return { error: "maxBucketSize must be an integer in [1, 10000]." };
  }
  return {
    algorithm: {
      name: "BucketPacketLimitAlgorithm",
      params: { drainRatePerSec: drain, maxBucketSize: bucket },
    },
  };
}

export default function PacketLimitConfigEditor({ serverName }) {
  const { addToast } = useToast();
  const query = useResourceQuery("packetLimitConfig", serverName, {
    enabled: Boolean(serverName),
  });

  const serverDraft = useMemo(
    () => ({
      groups: toEditableGroups(query.data?.config?.limitGroups),
      defaultAlgo: toEditableDefault(query.data?.config?.defaultAlgorithm),
    }),
    [query.data],
  );

  const [edited, setEdited] = useState(null);
  const current = edited ?? serverDraft;

  const saveMutation = useResourceMutation(
    (config, { session }) =>
      callOperation("set_packet_limit_config", {
        path: { server_name: serverName },
        body: { config },
        session,
      }),
    [queryKeys.serverPacketLimitConfig(serverName)],
  );

  const reloadMutation = useResourceMutation(
    (_arg, { session }) =>
      callOperation("reload_packet_limit_config", {
        path: { server_name: serverName },
        session,
      }),
    [],
  );

  const updateCurrent = (updater) => {
    setEdited((prev) => updater(prev ?? serverDraft));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const limitGroups = [];
    for (let i = 0; i < current.groups.length; i += 1) {
      const group = current.groups[i];
      const parsedIds = parsePacketIds(group.packetIds);
      if (parsedIds.error) {
        addToast(`Group ${i + 1}: ${parsedIds.error}`, "error");
        return;
      }
      const parsedAlgo = parseBucketParams(
        group.drainRatePerSec,
        group.maxBucketSize,
      );
      if (parsedAlgo.error) {
        addToast(`Group ${i + 1}: ${parsedAlgo.error}`, "error");
        return;
      }
      limitGroups.push({
        minecraftPacketIds: parsedIds.ids,
        algorithm: parsedAlgo.algorithm,
      });
    }

    let defaultAlgorithm = null;
    if (current.defaultAlgo.enabled) {
      const parsedDefault = parseBucketParams(
        current.defaultAlgo.drainRatePerSec,
        current.defaultAlgo.maxBucketSize,
      );
      if (parsedDefault.error) {
        addToast(`Default algorithm: ${parsedDefault.error}`, "error");
        return;
      }
      defaultAlgorithm = parsedDefault.algorithm;
    }

    try {
      const res = await saveMutation.mutateAsync({
        limitGroups,
        ...(defaultAlgorithm ? { defaultAlgorithm } : {}),
      });
      setEdited(null);
      addToast(
        res?.message || "Packet rate limit configuration saved.",
        "success",
      );
    } catch (error) {
      addToast(
        error.message || "Failed to save packet rate limit configuration.",
        "error",
      );
    }
  };

  const handleReload = async () => {
    try {
      const res = await reloadMutation.mutateAsync(undefined);
      addToast(
        res?.message ||
          (res?.reloaded
            ? "Reloaded packet rate limit configuration on running server."
            : "Server is not running; changes will apply on next start."),
        res?.reloaded ? "success" : "info",
      );
    } catch (error) {
      addToast(
        error.message || "Failed to reload packet rate limit configuration.",
        "error",
      );
    }
  };

  const busy = saveMutation.isPending || reloadMutation.isPending;

  return (
    <div className="server-page-stack">
      <QueryStatus query={query} />
      <p className="form-help-text">
        Configure Bedrock&apos;s <code>packetlimitconfig.json</code> (active
        when <code>enable-packet-rate-limiter=true</code> in{" "}
        <code>server.properties</code>).{" "}
        {query.data && !query.data.exists && (
          <>No file exists yet; saving will create one.</>
        )}
      </p>

      <form onSubmit={(e) => void handleSave(e)} className="form-group">
        <div className="property-section-card">
          <div className="property-section-header">
            Limit Groups ({current.groups.length})
          </div>
          <div className="property-custom-body">
            {current.groups.length === 0 ? (
              <p className="form-help-text">
                No packet limit groups configured yet.
              </p>
            ) : (
              current.groups.map((group, idx) => (
                <div className="custom-entry-row" key={group.key}>
                  <div className="custom-entry-field">
                    <label className="form-label" htmlFor={`plc-ids-${idx}`}>
                      Minecraft Packet IDs
                    </label>
                    <input
                      id={`plc-ids-${idx}`}
                      type="text"
                      className="form-input"
                      placeholder="e.g. 193, 4"
                      value={group.packetIds}
                      disabled={busy}
                      onChange={(e) =>
                        updateCurrent((state) => ({
                          ...state,
                          groups: state.groups.map((g, i) =>
                            i === idx ? { ...g, packetIds: e.target.value } : g,
                          ),
                        }))
                      }
                    />
                  </div>
                  <div className="custom-entry-field">
                    <label className="form-label" htmlFor={`plc-drain-${idx}`}>
                      Drain Rate / sec (0-10000)
                    </label>
                    <input
                      id={`plc-drain-${idx}`}
                      type="number"
                      step="any"
                      min="0"
                      max="10000"
                      className="form-input"
                      value={group.drainRatePerSec}
                      disabled={busy}
                      onChange={(e) =>
                        updateCurrent((state) => ({
                          ...state,
                          groups: state.groups.map((g, i) =>
                            i === idx
                              ? { ...g, drainRatePerSec: e.target.value }
                              : g,
                          ),
                        }))
                      }
                    />
                  </div>
                  <div className="custom-entry-field">
                    <label className="form-label" htmlFor={`plc-bucket-${idx}`}>
                      Max Bucket Size (1-10000)
                    </label>
                    <input
                      id={`plc-bucket-${idx}`}
                      type="number"
                      step="1"
                      min="1"
                      max="10000"
                      className="form-input"
                      value={group.maxBucketSize}
                      disabled={busy}
                      onChange={(e) =>
                        updateCurrent((state) => ({
                          ...state,
                          groups: state.groups.map((g, i) =>
                            i === idx
                              ? { ...g, maxBucketSize: e.target.value }
                              : g,
                          ),
                        }))
                      }
                    />
                  </div>
                  <button
                    type="button"
                    className="action-button secondary danger-button"
                    disabled={busy}
                    onClick={() =>
                      updateCurrent((state) => ({
                        ...state,
                        groups: state.groups.filter((_, i) => i !== idx),
                      }))
                    }
                    title={`Remove limit group ${idx + 1}`}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    Remove
                  </button>
                </div>
              ))
            )}
            <div className="server-form-footer">
              <button
                type="button"
                className="action-button secondary"
                disabled={busy}
                onClick={() =>
                  updateCurrent((state) => ({
                    ...state,
                    groups: [
                      ...state.groups,
                      {
                        key: createGroupKey(),
                        packetIds: "",
                        drainRatePerSec: "10",
                        maxBucketSize: "50",
                      },
                    ],
                  }))
                }
              >
                <Plus size={15} aria-hidden="true" />
                Add Limit Group
              </button>
            </div>
          </div>
        </div>

        <div className="property-section-card">
          <div className="property-section-header">
            Default Algorithm (Optional)
          </div>
          <div className="property-custom-body">
            <ToggleSwitch
              id="plc-default-enabled"
              checked={current.defaultAlgo.enabled}
              stateLabel={
                current.defaultAlgo.enabled
                  ? "Apply default limit to all packets"
                  : "Disabled"
              }
              onChange={(checked) =>
                updateCurrent((state) => ({
                  ...state,
                  defaultAlgo: { ...state.defaultAlgo, enabled: checked },
                }))
              }
            />
            {current.defaultAlgo.enabled && (
              <div className="custom-entry-row">
                <div className="custom-entry-field">
                  <label className="form-label" htmlFor="plc-default-drain">
                    Default Drain Rate / sec (0-10000)
                  </label>
                  <input
                    id="plc-default-drain"
                    type="number"
                    step="any"
                    min="0"
                    max="10000"
                    className="form-input"
                    value={current.defaultAlgo.drainRatePerSec}
                    disabled={busy}
                    onChange={(e) =>
                      updateCurrent((state) => ({
                        ...state,
                        defaultAlgo: {
                          ...state.defaultAlgo,
                          drainRatePerSec: e.target.value,
                        },
                      }))
                    }
                  />
                </div>
                <div className="custom-entry-field">
                  <label className="form-label" htmlFor="plc-default-bucket">
                    Default Max Bucket Size (1-10000)
                  </label>
                  <input
                    id="plc-default-bucket"
                    type="number"
                    step="1"
                    min="1"
                    max="10000"
                    className="form-input"
                    value={current.defaultAlgo.maxBucketSize}
                    disabled={busy}
                    onChange={(e) =>
                      updateCurrent((state) => ({
                        ...state,
                        defaultAlgo: {
                          ...state.defaultAlgo,
                          maxBucketSize: e.target.value,
                        },
                      }))
                    }
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="server-form-footer">
          <button
            type="button"
            className="action-button secondary"
            disabled={busy}
            onClick={() => void handleReload()}
          >
            <RefreshCw size={16} aria-hidden="true" />
            {reloadMutation.isPending ? "Reloading…" : "Reload Live"}
          </button>
          <button type="submit" className="action-button" disabled={busy}>
            <Save size={16} aria-hidden="true" />
            {saveMutation.isPending ? "Saving…" : "Save Packet Limits"}
          </button>
        </div>
      </form>
    </div>
  );
}
