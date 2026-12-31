import DraftConflictNotice from "../components/DraftConflictNotice";
import { callOperation } from "../api/operations";
import { queryKeys } from "../app/queryKeys";
import QueryStatus from "../components/QueryStatus";
import { useResourceQuery, useResourceMutation } from "../app/resourceQueries";
import { useEditableDraft } from "../app/useEditableDraft";
import EmptyServerState from "../components/EmptyServerState";
import { useDialog } from "../contexts/DialogContext";
import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useServer } from "../contexts/ServerContext";
import { useToast } from "../contexts/ToastContext";
import { useMetricFormat } from "../app/useMetricFormat";
import ResourceIcon from "../components/ResourceIcon";
import { EmptyState, LoadingState, ToggleSwitch } from "../components/ui";
import {
  AlertTriangle,
  ArrowUpToLine,
  Check,
  CheckCircle2,
  Copy,
  Layers,
  Package,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import DraggableList from "../components/DraggableList";
import "./InstalledAddons.css";

const EMPTY_ADDONS = { behavior_packs: [], resource_packs: [] };

const addonOrder = (addons) =>
  Object.fromEntries(
    Object.entries(addons ?? EMPTY_ADDONS).map(([key, packs]) => [
      key,
      packs
        .filter((pack) => pack.status === "ACTIVE" && pack.uuid)
        .map((pack) => pack.uuid),
    ]),
  );

const ordersEqual = (left = [], right = []) =>
  left.length === right.length &&
  left.every((value, index) => value === right[index]);

const matchesAddonSearch = (pack, query) => {
  if (!query) return true;
  const needle = query.toLowerCase();
  if ((pack.name || "").toLowerCase().includes(needle)) return true;
  if ((pack.uuid || "").toLowerCase().includes(needle)) return true;
  if (
    Array.isArray(pack.subpacks) &&
    pack.subpacks.some(
      (sp) =>
        (sp.name || "").toLowerCase().includes(needle) ||
        (sp.folder_name || "").toLowerCase().includes(needle),
    )
  ) {
    return true;
  }
  return false;
};

const formatUuidPreview = (uuid) => {
  if (!uuid) return "No UUID";
  return uuid.length > 18 ? `${uuid.slice(0, 8)}…${uuid.slice(-6)}` : uuid;
};

const InstalledAddons = () => {
  const { confirmAction } = useDialog();
  const { selectedServer } = useServer();
  const { addToast } = useToast();
  const { bytes: formatBytes } = useMetricFormat();

  const [packTab, setPackTab] = useState("behavior");
  const [addonSearch, setAddonSearch] = useState("");
  const [addonStatusFilter, setAddonStatusFilter] = useState("all");
  const [copiedUuid, setCopiedUuid] = useState(null);
  const [selectedPackUuids, setSelectedPackUuids] = useState([]);
  const [stopStartServer, setStopStartServer] = useState(false);

  const addonsQuery = useResourceQuery("installedAddons", selectedServer, {
    enabled: Boolean(selectedServer),
  });
  const liveAddons = addonsQuery.data ?? EMPTY_ADDONS;
  const savedOrder = useMemo(
    () =>
      addonsQuery.data === undefined ? undefined : addonOrder(addonsQuery.data),
    [addonsQuery.data],
  );
  const addonDraft = useEditableDraft(
    `addon-order:${selectedServer}`,
    savedOrder,
    EMPTY_ADDONS,
  );
  const orderChanged = addonDraft.dirty;

  const installedAddons = useMemo(() => {
    const buildTabGroups = (key) => {
      const packs = liveAddons[key] ?? [];
      const order = addonDraft.value[key] ?? [];
      const active = packs
        .filter((pack) => pack.status === "ACTIVE")
        .sort((a, b) => {
          const position = (pack) => {
            const index = order.indexOf(pack.uuid);
            return index < 0 ? order.length : index;
          };
          return position(a) - position(b);
        });
      const inactive = packs.filter((pack) => pack.status !== "ACTIVE");
      return { active, inactive, total: packs.length };
    };
    return {
      behavior_packs: buildTabGroups("behavior_packs"),
      resource_packs: buildTabGroups("resource_packs"),
    };
  }, [liveAddons, addonDraft.value]);

  const behaviorOrderDirty = useMemo(
    () =>
      !ordersEqual(
        addonDraft.value.behavior_packs,
        savedOrder?.behavior_packs ?? [],
      ),
    [addonDraft.value.behavior_packs, savedOrder],
  );
  const resourceOrderDirty = useMemo(
    () =>
      !ordersEqual(
        addonDraft.value.resource_packs,
        savedOrder?.resource_packs ?? [],
      ),
    [addonDraft.value.resource_packs, savedOrder],
  );

  const addonsLoading = addonsQuery.isFetching;
  const write = useResourceMutation(
    ({ id, options }, { session }) =>
      callOperation(id, { ...options, session }),
    [
      queryKeys.content(),
      queryKeys.servers(),
      queryKeys.serverAddons(selectedServer),
    ],
  );
  /** @type {typeof callOperation} */
  const writeOperation = (id, ...args) =>
    write.mutateAsync({ id, options: args[0] });
  const actionLoading = write.isPending;

  const handleDiscardAddonOrder = () => {
    if (savedOrder) {
      addonDraft.setValue(savedOrder);
      addToast("Reverted unsaved addon order.", "info");
    }
  };

  const handleReorderAddons = (newActiveItems, type) => {
    const key = type === "behavior" ? "behavior_packs" : "resource_packs";
    addonDraft.setValue((prev) => ({
      ...prev,
      [key]: newActiveItems
        .map((pack) => pack.uuid)
        .filter((uuid) => Boolean(uuid)),
    }));
  };

  const handleSaveAddonOrder = async () => {
    if (!selectedServer || addonDraft.conflicted) return;
    const baseOrder = savedOrder ?? EMPTY_ADDONS;
    const committed = { ...baseOrder };
    /** @type {Array<{ key: "behavior_packs" | "resource_packs", packType: "behavior" | "resource" }>} */
    const packTypes = [
      { key: "behavior_packs", packType: "behavior" },
      { key: "resource_packs", packType: "resource" },
    ];
    let submitted = 0;

    try {
      for (const { key, packType } of packTypes) {
        const nextOrder = addonDraft.value[key] ?? [];
        const previousOrder = baseOrder[key] ?? [];
        if (ordersEqual(nextOrder, previousOrder)) continue;
        const activeUuids = installedAddons[key].active
          .filter((p) => p.uuid)
          .map((p) => p.uuid);
        if (activeUuids.length > 0) {
          await writeOperation("reorder_addons", {
            path: { server_name: selectedServer },
            body: {
              pack_type: packType,
              uuids: activeUuids,
              ...(stopStartServer ? { stop_start_server: true } : {}),
            },
          });
          submitted += 1;
          committed[key] = activeUuids;
        }
      }
      if (submitted === 0) {
        addToast("No active addons to reorder.", "info");
        return;
      }
      addonDraft.markSaved(committed);
      addToast("Addon order saved.", "success");
    } catch (error) {
      if (submitted > 0) addonDraft.markSaved(committed);
      addToast(error.message || "Failed to save order", "error");
    }
  };

  /** @param {{uuid: string, name?: string}} pack @param {"behavior" | "resource"} packType @param {"enable" | "disable" | "uninstall"} action */
  const handleAddonAction = async (pack, packType, action) => {
    const restartNotice = stopStartServer ? " Server will restart." : "";
    if (
      action === "uninstall" &&
      !(await confirmAction({
        title: "Uninstall addon",
        message: `Are you sure you want to uninstall ${pack.name || "this addon"}?${restartNotice}`,
        confirmLabel: "Uninstall",
        variant: "danger",
      }))
    )
      return;

    try {
      const payload = {
        addons: [{ pack_uuid: pack.uuid, pack_type: packType }],
        stop_start_server: stopStartServer,
      };
      if (action === "uninstall") {
        await writeOperation("uninstall_addon", {
          path: { server_name: selectedServer },
          body: payload,
        });
      } else {
        await writeOperation(
          /** @type {const} */ ({
            enable: "enable_addon",
            disable: "disable_addon",
          })[action],
          {
            path: { server_name: selectedServer },
            body: payload,
          },
        );
      }
      addToast(`${action} successful.`, "success");
    } catch (error) {
      addToast(error.message || `Failed to ${action} addon`, "error");
    }
  };

  /** @param {"enable" | "disable" | "uninstall"} action */
  const handleBatchAddonAction = async (action) => {
    if (selectedCurrentTabPacks.length === 0) return;
    const count = selectedCurrentTabPacks.length;
    const restartNotice = stopStartServer ? " Server will restart." : "";
    if (
      action === "uninstall" &&
      !(await confirmAction({
        title: "Uninstall selected addons",
        message: `Are you sure you want to uninstall ${count} selected addon${count === 1 ? "" : "s"}?${restartNotice}`,
        confirmLabel: `Uninstall ${count}`,
        variant: "danger",
      }))
    )
      return;

    try {
      const payload = {
        addons: selectedCurrentTabPacks.map((pack) => ({
          pack_uuid: pack.uuid,
          pack_type: /** @type {"behavior" | "resource"} */ (packTab),
        })),
        stop_start_server: stopStartServer,
      };
      if (action === "uninstall") {
        await writeOperation("uninstall_addon", {
          path: { server_name: selectedServer },
          body: payload,
        });
      } else {
        await writeOperation(
          /** @type {const} */ ({
            enable: "enable_addon",
            disable: "disable_addon",
          })[action],
          {
            path: { server_name: selectedServer },
            body: payload,
          },
        );
      }
      setSelectedPackUuids([]);
      addToast(
        `${action} started for ${count} addon${count === 1 ? "" : "s"}.`,
        "success",
      );
    } catch (error) {
      addToast(error.message || `Failed to ${action} selected addons`, "error");
    }
  };

  const handleSubpackChange = async (pack, packType, newSubpackFolderName) => {
    try {
      await writeOperation("update_addon_subpack", {
        path: { server_name: selectedServer },
        body: {
          pack_uuid: pack.uuid,
          pack_type: packType,
          subpack_name: newSubpackFolderName,
          ...(stopStartServer ? { stop_start_server: true } : {}),
        },
      });
      addToast("Subpack updated.", "success");
    } catch (error) {
      addToast(error.message || "Failed to update subpack", "error");
    }
  };

  const handleCopyUuid = async (uuid) => {
    if (!uuid) return;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(uuid);
      setCopiedUuid(uuid);
      addToast("Copied pack UUID.", "success");
      window.setTimeout(() => {
        setCopiedUuid((current) => (current === uuid ? null : current));
      }, 1800);
    } catch {
      addToast("Unable to copy UUID.", "error");
    }
  };

  const handlePackTabKeyDown = (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      setPackTab((prev) => (prev === "behavior" ? "resource" : "behavior"));
      setSelectedPackUuids([]);
    }
  };

  const currentPackKey =
    packTab === "behavior" ? "behavior_packs" : "resource_packs";
  const currentPackGroup = installedAddons[currentPackKey];
  const savedTabOrder = savedOrder?.[currentPackKey] ?? [];
  const trimmedAddonSearch = addonSearch.trim();
  const hasAddonSearch = Boolean(trimmedAddonSearch);

  const filteredActivePacks = useMemo(
    () =>
      currentPackGroup.active.filter((pack) =>
        matchesAddonSearch(pack, trimmedAddonSearch),
      ),
    [currentPackGroup.active, trimmedAddonSearch],
  );
  const filteredInactivePacks = useMemo(
    () =>
      currentPackGroup.inactive.filter((pack) =>
        matchesAddonSearch(pack, trimmedAddonSearch),
      ),
    [currentPackGroup.inactive, trimmedAddonSearch],
  );

  const showActiveSection =
    addonStatusFilter !== "inactive" &&
    (filteredActivePacks.length > 0 || addonStatusFilter === "active");
  const showInactiveSection =
    addonStatusFilter !== "active" &&
    (filteredInactivePacks.length > 0 || addonStatusFilter === "inactive");
  const hasAnyVisiblePack =
    (showActiveSection && filteredActivePacks.length > 0) ||
    (showInactiveSection && filteredInactivePacks.length > 0);
  const totalInstalledAllTabs =
    installedAddons.behavior_packs.total + installedAddons.resource_packs.total;

  const visiblePacks = useMemo(() => {
    const packs = [];
    if (showActiveSection) packs.push(...filteredActivePacks);
    if (showInactiveSection) packs.push(...filteredInactivePacks);
    return packs.filter((pack) => Boolean(pack.uuid));
  }, [
    showActiveSection,
    showInactiveSection,
    filteredActivePacks,
    filteredInactivePacks,
  ]);

  const selectedSet = new Set(selectedPackUuids);
  const selectedCurrentTabPacks = [
    ...currentPackGroup.active,
    ...currentPackGroup.inactive,
  ].filter((pack) => pack.uuid && selectedSet.has(pack.uuid));

  const allVisiblePacksSelected =
    visiblePacks.length > 0 &&
    visiblePacks.every((pack) => selectedPackUuids.includes(pack.uuid));

  const hasSelectedActive = selectedCurrentTabPacks.some(
    (pack) => pack.status === "ACTIVE",
  );
  const hasSelectedInactive = selectedCurrentTabPacks.some(
    (pack) => pack.status !== "ACTIVE",
  );

  const toggleSelectPack = (uuid) => {
    if (!uuid) return;
    setSelectedPackUuids((prev) =>
      prev.includes(uuid) ? prev.filter((id) => id !== uuid) : [...prev, uuid],
    );
  };

  const toggleSelectAllVisiblePacks = () => {
    const visibleIds = visiblePacks.map((pack) => pack.uuid);
    if (allVisiblePacksSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedPackUuids((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedPackUuids((prev) =>
        Array.from(new Set([...prev, ...visibleIds])),
      );
    }
  };

  const unsavedLabel = useMemo(() => {
    if (behaviorOrderDirty && resourceOrderDirty) {
      return "Unsaved order (Behavior & Resource)";
    }
    if (behaviorOrderDirty) return "Unsaved order (Behavior Packs)";
    if (resourceOrderDirty) return "Unsaved order (Resource Packs)";
    return "Unsaved load order changes";
  }, [behaviorOrderDirty, resourceOrderDirty]);

  const renderAddonCard = (item, packType, options = {}) => {
    const { priorityIndex = null, totalActive = 0, controls = null } = options;
    const isActive = item.status === "ACTIVE";
    const isOrphaned = item.status === "ORPHANED";
    const versionStr = Array.isArray(item.version)
      ? item.version.join(".")
      : "Unknown";
    const subpacks = item.subpacks || [];
    const hasSubpacks = subpacks.length > 0;

    let activeSubpack = item.active_subpack;
    if (
      !activeSubpack ||
      !subpacks.find((sp) => sp.folder_name === activeSubpack)
    ) {
      activeSubpack = hasSubpacks ? subpacks[0].folder_name : "";
    }

    const savedIndex = isActive ? savedTabOrder.indexOf(item.uuid) : -1;
    const positionChanged =
      isActive &&
      priorityIndex !== null &&
      savedIndex >= 0 &&
      savedIndex !== priorityIndex;

    const statusClass = isActive
      ? "is-active"
      : isOrphaned
        ? "is-orphaned"
        : "is-inactive";
    const statusLabel = isActive
      ? "Active"
      : isOrphaned
        ? "Orphaned"
        : "Inactive";
    const subpackId = `subpack-${packType}-${item.uuid}`;

    return (
      <div
        className={`addon-card ${!isActive ? "is-inactive" : ""} ${isOrphaned ? "is-orphaned" : ""}`.trim()}
      >
        <div className="addon-card-main">
          {item.uuid && (
            <input
              type="checkbox"
              className="addon-select-checkbox"
              checked={selectedPackUuids.includes(item.uuid)}
              onChange={() => toggleSelectPack(item.uuid)}
              disabled={actionLoading}
              aria-label={`Select ${item.name || "pack"}`}
            />
          )}
          {item.icon ? (
            <ResourceIcon
              serverName={selectedServer}
              packType={packType}
              uuid={item.uuid}
              name={item.name}
            />
          ) : (
            <div className="addon-icon-fallback" aria-hidden="true">
              <Layers size={22} />
            </div>
          )}
          <div className="addon-card-details">
            <div className="addon-card-title-row">
              {isActive && priorityIndex !== null && (
                <span
                  className={`addon-priority-badge ${positionChanged ? "is-moved" : ""}`.trim()}
                  title={
                    positionChanged
                      ? `Moved from #${savedIndex + 1} to #${priorityIndex + 1}`
                      : `Load priority #${priorityIndex + 1}`
                  }
                >
                  #{priorityIndex + 1}
                </span>
              )}
              <h4 className="addon-card-title">
                {item.name || "Unknown Pack"}
              </h4>
              {isActive &&
                controls &&
                !controls.disabled &&
                totalActive > 2 &&
                !controls.isFirst && (
                  <button
                    type="button"
                    className="addon-top-button"
                    onClick={controls.moveToTop}
                    aria-label={`Move ${item.name || "pack"} to top`}
                    title="Move to highest priority (#1)"
                  >
                    <ArrowUpToLine size={12} aria-hidden="true" />
                    Top
                  </button>
                )}
            </div>

            <div className="addon-card-meta">
              <span className="addon-version-pill">v{versionStr}</span>
              {typeof item.size_bytes === "number" && (
                <span
                  className="addon-version-pill"
                  title="Installed pack disk usage"
                >
                  {formatBytes(item.size_bytes)}
                </span>
              )}
              <span
                className={`addon-status-pill ${statusClass}`}
                title={
                  isOrphaned
                    ? "Pack entry is referenced in world configuration without matching files"
                    : undefined
                }
              >
                {isOrphaned ? (
                  <AlertTriangle size={12} aria-hidden="true" />
                ) : (
                  <span className="addon-status-dot" aria-hidden="true" />
                )}
                {statusLabel}
              </span>
              {item.uuid && (
                <button
                  type="button"
                  className="addon-uuid-button"
                  onClick={() => handleCopyUuid(item.uuid)}
                  title={`Copy UUID: ${item.uuid}`}
                  aria-label={`Copy UUID for ${item.name || "pack"}`}
                >
                  <span>{formatUuidPreview(item.uuid)}</span>
                  {copiedUuid === item.uuid ? (
                    <Check size={12} aria-hidden="true" />
                  ) : (
                    <Copy size={12} aria-hidden="true" />
                  )}
                </button>
              )}
            </div>

            {isActive && hasSubpacks && (
              <div className="addon-subpack-row">
                <label className="addon-subpack-label" htmlFor={subpackId}>
                  Subpack
                </label>
                <select
                  id={subpackId}
                  className="form-input addon-subpack-select"
                  value={activeSubpack}
                  onChange={(e) =>
                    handleSubpackChange(item, packType, e.target.value)
                  }
                  disabled={actionLoading}
                  title="Active Subpack"
                >
                  {subpacks.map((sp) => (
                    <option key={sp.folder_name} value={sp.folder_name}>
                      {sp.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        <div className="addon-card-actions">
          {isActive ? (
            <button
              className="action-button warning-button addon-card-action-btn"
              onClick={() => handleAddonAction(item, packType, "disable")}
              disabled={actionLoading}
              type="button"
            >
              <XCircle size={14} aria-hidden="true" /> Disable
            </button>
          ) : (
            <button
              className="action-button success-button addon-card-action-btn"
              onClick={() => handleAddonAction(item, packType, "enable")}
              disabled={actionLoading}
              type="button"
            >
              <CheckCircle2 size={14} aria-hidden="true" /> Enable
            </button>
          )}
          <button
            className="action-button danger-button addon-card-action-btn"
            onClick={() => handleAddonAction(item, packType, "uninstall")}
            disabled={actionLoading}
            type="button"
          >
            <Trash2 size={14} aria-hidden="true" /> Uninstall
          </button>
        </div>
      </div>
    );
  };

  if (!selectedServer) {
    return <EmptyServerState message="Please select a server." />;
  }

  return (
    <div className="container installed-addons-page">
      <QueryStatus query={addonsQuery} />
      <div className="header">
        <h1>Installed Addons: {selectedServer}</h1>
        <div className="header-actions">
          <Link to="/content" className="action-button secondary">
            <Package size={16} aria-hidden="true" />
            Content Library
          </Link>
          <button
            className="action-button secondary"
            disabled={actionLoading || addonsLoading}
            onClick={() =>
              addonDraft.refresh(async () => {
                const result = await addonsQuery.refetch();
                return { ...result, data: addonOrder(result.data) };
              })
            }
            type="button"
          >
            <RefreshCw
              size={15}
              className={addonsLoading ? "spin" : ""}
              aria-hidden="true"
            />
            Reload add-ons
          </button>
        </div>
      </div>

      <DraftConflictNotice draft={addonDraft} />

      <div className="addons-controls-panel">
        <div
          className="addons-pack-tabs"
          role="tablist"
          aria-label="Installed pack types"
          onKeyDown={handlePackTabKeyDown}
        >
          <button
            id="addons-tab-behavior"
            role="tab"
            aria-selected={packTab === "behavior"}
            aria-controls="addons-panel-behavior"
            tabIndex={packTab === "behavior" ? 0 : -1}
            className={`addons-pack-tab ${packTab === "behavior" ? "active" : ""}`}
            onClick={() => {
              setPackTab("behavior");
              setSelectedPackUuids([]);
            }}
            type="button"
          >
            <span>Behavior Packs</span>
            <span className="addons-tab-badge">
              {installedAddons.behavior_packs.active.length}/
              {installedAddons.behavior_packs.total} active
            </span>
            {behaviorOrderDirty && (
              <span
                className="addons-tab-dirty-dot"
                title="Unsaved behavior pack order"
                aria-label="Unsaved changes"
              />
            )}
          </button>
          <button
            id="addons-tab-resource"
            role="tab"
            aria-selected={packTab === "resource"}
            aria-controls="addons-panel-resource"
            tabIndex={packTab === "resource" ? 0 : -1}
            className={`addons-pack-tab ${packTab === "resource" ? "active" : ""}`}
            onClick={() => {
              setPackTab("resource");
              setSelectedPackUuids([]);
            }}
            type="button"
          >
            <span>Resource Packs</span>
            <span className="addons-tab-badge">
              {installedAddons.resource_packs.active.length}/
              {installedAddons.resource_packs.total} active
            </span>
            {resourceOrderDirty && (
              <span
                className="addons-tab-dirty-dot"
                title="Unsaved resource pack order"
                aria-label="Unsaved changes"
              />
            )}
          </button>
        </div>

        <div className="addons-filter-bar">
          <div className="addons-search-box">
            <Search
              size={15}
              className="addons-search-icon"
              aria-hidden="true"
            />
            <input
              type="text"
              className="form-input addons-search-input"
              value={addonSearch}
              onChange={(e) => setAddonSearch(e.target.value)}
              placeholder="Search by pack name, UUID, or subpack…"
              aria-label="Filter installed addons"
            />
            {addonSearch && (
              <button
                type="button"
                className="addons-search-clear"
                onClick={() => setAddonSearch("")}
                aria-label="Clear addon search"
                title="Clear search"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            className="addons-status-filters"
            role="group"
            aria-label="Filter by addon status"
          >
            <button
              type="button"
              className={`addons-filter-pill ${addonStatusFilter === "all" ? "active" : ""}`}
              aria-pressed={addonStatusFilter === "all"}
              onClick={() => setAddonStatusFilter("all")}
            >
              All ({currentPackGroup.total})
            </button>
            <button
              type="button"
              className={`addons-filter-pill ${addonStatusFilter === "active" ? "active" : ""}`}
              aria-pressed={addonStatusFilter === "active"}
              onClick={() => setAddonStatusFilter("active")}
            >
              Active ({currentPackGroup.active.length})
            </button>
            <button
              type="button"
              className={`addons-filter-pill ${addonStatusFilter === "inactive" ? "active" : ""}`}
              aria-pressed={addonStatusFilter === "inactive"}
              onClick={() => setAddonStatusFilter("inactive")}
            >
              Inactive ({currentPackGroup.inactive.length})
            </button>
          </div>
        </div>

        <div className="addons-batch-bar">
          <div className="addons-batch-left">
            <label className="addons-select-all-toggle">
              <input
                type="checkbox"
                checked={allVisiblePacksSelected}
                onChange={toggleSelectAllVisiblePacks}
                disabled={visiblePacks.length === 0 || actionLoading}
                aria-label="Select all visible addons"
              />
              <span>Select all</span>
            </label>
            {selectedCurrentTabPacks.length > 0 && (
              <div className="addons-batch-actions">
                <span className="addons-count-pill">
                  {selectedCurrentTabPacks.length} selected
                </span>
                <button
                  type="button"
                  className="action-button success-button addons-batch-btn"
                  onClick={() => handleBatchAddonAction("enable")}
                  disabled={actionLoading || !hasSelectedInactive}
                >
                  <CheckCircle2 size={14} aria-hidden="true" /> Enable Selected
                </button>
                <button
                  type="button"
                  className="action-button warning-button addons-batch-btn"
                  onClick={() => handleBatchAddonAction("disable")}
                  disabled={actionLoading || !hasSelectedActive}
                >
                  <XCircle size={14} aria-hidden="true" /> Disable Selected
                </button>
                <button
                  type="button"
                  className="action-button danger-button addons-batch-btn"
                  onClick={() => handleBatchAddonAction("uninstall")}
                  disabled={actionLoading}
                >
                  <Trash2 size={14} aria-hidden="true" /> Uninstall Selected
                </button>
                <button
                  type="button"
                  className="action-button secondary addons-batch-btn"
                  onClick={() => setSelectedPackUuids([])}
                  disabled={actionLoading}
                >
                  Clear
                </button>
              </div>
            )}
          </div>
          <ToggleSwitch
            className="addons-restart-toggle"
            checked={stopStartServer}
            disabled={actionLoading}
            label="Stop and restart server"
            onChange={(checked) => setStopStartServer(checked)}
          />
        </div>
      </div>

      {addonsLoading && totalInstalledAllTabs === 0 ? (
        <LoadingState label="Loading addons…" />
      ) : currentPackGroup.total === 0 ? (
        <EmptyState
          icon={<Layers size={22} />}
          title={`No ${packTab === "behavior" ? "behavior" : "resource"} packs installed.`}
          action={
            <Link to="/content" className="action-button secondary">
              <Package size={15} aria-hidden="true" />
              Upload or Install from Content Library
            </Link>
          }
        />
      ) : !hasAnyVisiblePack ? (
        <EmptyState
          compact
          title="No packs match your current filter."
          action={
            <button
              type="button"
              className="action-button secondary"
              onClick={() => {
                setAddonSearch("");
                setAddonStatusFilter("all");
              }}
            >
              Reset filters
            </button>
          }
        />
      ) : (
        <>
          {hasAddonSearch && currentPackGroup.active.length > 1 && (
            <div className="addons-reorder-hint">
              <span>
                Reordering is paused while search is active so load order stays
                accurate.
              </span>
              <button
                type="button"
                className="addons-link-button"
                onClick={() => setAddonSearch("")}
              >
                Clear search
              </button>
            </div>
          )}

          {showActiveSection && (
            <section
              className="addons-section"
              aria-label="Active packs load order"
            >
              <div className="addons-section-header">
                <div className="addons-section-title-group">
                  <h2 className="addons-section-title">Active Load Order</h2>
                  <span className="addons-count-pill">
                    {filteredActivePacks.length}
                  </span>
                </div>
                <span className="addons-section-hint">
                  Top pack (#1) takes highest priority. Use arrows or drag to
                  reorder.
                </span>
              </div>

              {filteredActivePacks.length > 0 ? (
                <DraggableList
                  items={filteredActivePacks}
                  onReorder={(reordered) =>
                    handleReorderAddons(reordered, packTab)
                  }
                  disabled={actionLoading || hasAddonSearch}
                  showMoveButtons
                  getItemId={(pack) => pack.uuid}
                  getItemLabel={(pack) => pack.name || "Unknown Pack"}
                  renderItem={(item, _visibleIndex, controls) => {
                    const realIndex = currentPackGroup.active.findIndex(
                      (pack) => pack.uuid === item.uuid,
                    );
                    return renderAddonCard(item, packTab, {
                      priorityIndex: realIndex >= 0 ? realIndex : _visibleIndex,
                      totalActive: currentPackGroup.active.length,
                      controls,
                    });
                  }}
                />
              ) : (
                <div className="addons-empty-state">
                  <p>
                    No active {packTab === "behavior" ? "behavior" : "resource"}{" "}
                    packs.
                  </p>
                </div>
              )}
            </section>
          )}

          {showInactiveSection && (
            <section className="addons-section" aria-label="Inactive packs">
              <div className="addons-section-header">
                <div className="addons-section-title-group">
                  <h2 className="addons-section-title">Inactive Packs</h2>
                  <span className="addons-count-pill">
                    {filteredInactivePacks.length}
                  </span>
                </div>
                <span className="addons-section-hint">
                  Enable a pack to add it to the active load order.
                </span>
              </div>

              {filteredInactivePacks.length > 0 ? (
                <div className="addons-inactive-list">
                  {filteredInactivePacks.map((item) => (
                    <React.Fragment key={item.uuid}>
                      {renderAddonCard(item, packTab)}
                    </React.Fragment>
                  ))}
                </div>
              ) : (
                <div className="addons-empty-state">
                  <p>
                    No inactive{" "}
                    {packTab === "behavior" ? "behavior" : "resource"} packs.
                  </p>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {orderChanged && (
        <div className="addons-save-bar is-dirty">
          <div className="addons-save-bar-status">
            <span className="addons-unsaved-badge">{unsavedLabel}</span>
          </div>
          <div className="addons-save-bar-actions">
            <button
              className="action-button secondary"
              onClick={handleDiscardAddonOrder}
              disabled={actionLoading}
              type="button"
            >
              <RotateCcw size={14} aria-hidden="true" />
              Discard
            </button>
            <button
              className="action-button primary-button"
              onClick={handleSaveAddonOrder}
              disabled={actionLoading || addonDraft.conflicted}
              type="button"
            >
              <Save size={14} aria-hidden="true" />
              Save Order
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default InstalledAddons;
