import React, { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  Download,
  FolderOpen,
  GitBranch,
  Globe,
  KeyRound,
  Palette,
  Pencil,
  Plug,
  Plus,
  Power,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { callOperation } from "../../api/operations";
import { queryKeys } from "../../app/queryKeys";
import {
  useResourceMutation,
  useResourceQuery,
} from "../../app/resourceQueries";
import {
  EmptyState,
  LoadingState,
  Tabs,
  ToggleSwitch,
} from "../../components/ui";
import Modal from "../../components/Modal";
import QueryStatus from "../../components/QueryStatus";
import Timestamp from "../../components/Timestamp";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { getScopeCategory } from "../../utils/scopeCategory";

const CATEGORY_LABELS = {
  "custom-ui": "Custom UI",
  "api-routes": "API Routes",
  "scheduled-tasks": "Scheduled Tasks",
  "background-tasks": "Background Tasks",
  events: "Events",
  settings: "Settings",
  credentials: "Credentials",
  diagnostics: "Diagnostics",
  "data-provider": "Data Provider",
  administration: "Administration",
  automation: "Automation",
  players: "Players",
  utility: "Utility",
  developer: "Developer",
  theme: "Theme",
  "light-mode": "Light Mode",
  "dark-mode": "Dark Mode",
};

const formatCategoryLabel = (slug) =>
  CATEGORY_LABELS[slug] ||
  slug
    .split(/[-_]+/)
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
    .join(" ");

const safeExternalUrl = (raw) => {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (
      (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
      parsed.username ||
      parsed.password
    ) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
};

const EMPTY_FORM = {
  name: "",
  source_type: "local",
  mode: "catalog",
  location: "",
  ref: "",
  enabled: true,
  allow_insecure: false,
  token: "",
  clear_token: false,
};

const VALID_TABS = new Set(["plugins", "themes", "installed", "updates"]);

const MarketplaceView = () => {
  const [params, setParams] = useSearchParams();
  const tabParam = params.get("tab") || "plugins";
  const activeTab = VALID_TABS.has(tabParam) ? tabParam : "plugins";

  const { access } = useAuth();
  const { addToast } = useToast();

  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [enableOnInstall, setEnableOnInstall] = useState(false);

  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [manageSourcesOpen, setManageSourcesOpen] = useState(false);
  const [editingSource, setEditingSource] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState(null);
  const [deleteSourceTarget, setDeleteSourceTarget] = useState(null);
  const [activeInstallKey, setActiveInstallKey] = useState(null);

  const manageState = access?.("create_marketplace_source")?.state;
  const canManageSources =
    manageState !== "denied" && manageState !== "unsupported";

  const deleteSourceState = access?.("delete_marketplace_source")?.state;
  const canDeleteSources =
    deleteSourceState !== "denied" && deleteSourceState !== "unsupported";

  const pluginInstallState = access?.("install_marketplace_item", {
    query: { kind: "plugin" },
  })?.state;
  const canInstallPlugins =
    pluginInstallState !== "denied" && pluginInstallState !== "unsupported";

  const themeInstallState = access?.("install_marketplace_item", {
    query: { kind: "theme" },
  })?.state;
  const canInstallThemes =
    themeInstallState !== "denied" && themeInstallState !== "unsupported";

  const sourcesQuery = useResourceQuery("marketplaceSources", undefined);
  const marketplaceQuery = useResourceQuery("marketplaceCatalog", undefined);

  const sources = useMemo(() => sourcesQuery.data ?? [], [sourcesQuery.data]);
  const allItems = useMemo(
    () => marketplaceQuery.data?.plugins ?? [],
    [marketplaceQuery.data],
  );
  const bsmVersion = marketplaceQuery.data?.bsm_version || "";

  const counts = useMemo(() => {
    let plugins = 0;
    let themes = 0;
    let installed = 0;
    let updates = 0;
    for (const item of allItems) {
      if ((item.kind || "plugin") === "theme") themes += 1;
      else plugins += 1;
      if (item.installed) installed += 1;
      if (item.update_available) updates += 1;
    }
    return { plugins, themes, installed, updates };
  }, [allItems]);

  const sourceErrorsCount = useMemo(
    () => sources.filter((s) => Boolean(s.last_error)).length,
    [sources],
  );

  const selectTab = (nextTab) => {
    setCategoryFilter("all");
    if (nextTab === "plugins") {
      setParams({});
    } else {
      setParams({ tab: nextTab });
    }
  };

  const invalidateAll = [
    queryKeys.marketplaceSources(),
    queryKeys.marketplaceCatalog(),
    queryKeys.plugins(),
    queryKeys.themes(),
  ];

  const createSource = useResourceMutation(
    (body, { session, signal }) =>
      callOperation("create_marketplace_source", { body, session, signal }),
    invalidateAll,
  );
  const updateSource = useResourceMutation(
    ({ sourceId, body }, { session, signal }) =>
      callOperation("update_marketplace_source", {
        path: { source_id: sourceId },
        body,
        session,
        signal,
      }),
    invalidateAll,
  );
  const deleteSource = useResourceMutation(
    (sourceId, { session, signal }) =>
      callOperation("delete_marketplace_source", {
        path: { source_id: sourceId },
        session,
        signal,
      }),
    invalidateAll,
  );
  const syncSource = useResourceMutation(
    (sourceId, { session, signal }) =>
      callOperation("sync_marketplace_source", {
        path: { source_id: sourceId },
        session,
        signal,
      }),
    invalidateAll,
  );
  const syncAllSources = useResourceMutation(
    (_unused, { session, signal }) =>
      callOperation("sync_all_marketplace_sources", { session, signal }),
    invalidateAll,
  );
  const installItem = useResourceMutation(
    (body, { session, signal }) =>
      callOperation("install_marketplace_item", {
        body,
        session,
        signal,
        timeout: 0,
      }),
    invalidateAll,
  );
  const upgradeItem = useResourceMutation(
    ({ pluginName, kind = "plugin", force = false }, { session, signal }) =>
      callOperation("upgrade_marketplace_item", {
        path: { item_id: pluginName },
        body: { kind: kind === "theme" ? "theme" : "plugin", force },
        session,
        signal,
        timeout: 0,
      }),
    invalidateAll,
  );

  const busy =
    createSource.isPending ||
    updateSource.isPending ||
    deleteSource.isPending ||
    syncSource.isPending ||
    syncAllSources.isPending ||
    installItem.isPending ||
    upgradeItem.isPending;

  const openAddModal = () => {
    setEditingSource(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setSourceModalOpen(true);
  };

  const openEditModal = (source) => {
    setEditingSource(source);
    setForm({
      name: source.name || "",
      source_type: source.source_type || "local",
      mode: source.mode || "catalog",
      location: source.location || "",
      ref: source.ref || "",
      enabled: Boolean(source.enabled),
      allow_insecure: Boolean(source.allow_insecure),
      token: "",
      clear_token: false,
    });
    setFormError(null);
    setSourceModalOpen(true);
  };

  const closeSourceModal = () => {
    if (createSource.isPending || updateSource.isPending) return;
    setSourceModalOpen(false);
    setEditingSource(null);
    setFormError(null);
  };

  const handleSaveSource = async (event) => {
    event.preventDefault();
    setFormError(null);
    try {
      if (editingSource) {
        const body = {
          name: form.name.trim(),
          ...(editingSource.is_default
            ? {}
            : {
                mode: form.mode,
                location: form.location.trim(),
              }),
          enabled: form.enabled,
          ...(editingSource.source_type === "http_catalog"
            ? { allow_insecure: form.allow_insecure }
            : {}),
          ...(editingSource.source_type === "github"
            ? form.ref.trim()
              ? { ref: form.ref.trim() }
              : { clear_ref: true }
            : {}),
          ...((editingSource.source_type === "github" ||
            editingSource.source_type === "http_catalog") &&
          form.clear_token
            ? { clear_token: true }
            : (editingSource.source_type === "github" ||
                  editingSource.source_type === "http_catalog") &&
                form.token.trim()
              ? { token: form.token.trim() }
              : {}),
        };
        const res = await updateSource.mutateAsync({
          sourceId: editingSource.id,
          body,
        });
        addToast(res?.message || "BSM Marketplace source updated.", "success");
      } else {
        const body = {
          name: form.name.trim(),
          source_type: form.source_type,
          mode: form.mode,
          location: form.location.trim(),
          enabled: form.enabled,
          sync_immediately: true,
          ...(form.source_type === "http_catalog"
            ? { allow_insecure: form.allow_insecure }
            : {}),
          ...(form.source_type === "github" && form.ref.trim()
            ? { ref: form.ref.trim() }
            : {}),
          ...((form.source_type === "github" ||
            form.source_type === "http_catalog") &&
          form.token.trim()
            ? { token: form.token.trim() }
            : {}),
        };
        const res = await createSource.mutateAsync(body);
        addToast(res?.message || "BSM Marketplace source added.", "success");
      }
      setSourceModalOpen(false);
      setEditingSource(null);
    } catch (error) {
      const msg = error.message || "Failed to save BSM Marketplace source.";
      setFormError(msg);
      addToast(msg, "error");
    }
  };

  const handleConfirmDeleteSource = async (event) => {
    event.preventDefault();
    if (!deleteSourceTarget) return;
    try {
      await deleteSource.mutateAsync(deleteSourceTarget.id);
      addToast(`Deleted source "${deleteSourceTarget.name}".`, "success");
      if (sourceFilter === deleteSourceTarget.id) setSourceFilter("all");
      setDeleteSourceTarget(null);
    } catch (error) {
      addToast(error.message || "Failed to delete source.", "error");
    }
  };

  const handleToggleSourceEnabled = async (source) => {
    const nextEnabled = !source.enabled;
    try {
      await updateSource.mutateAsync({
        sourceId: source.id,
        body: { enabled: nextEnabled },
      });
      addToast(
        `${nextEnabled ? "Enabled" : "Disabled"} source "${source.name}".`,
        "success",
      );
    } catch (error) {
      addToast(
        error.message ||
          `Failed to ${nextEnabled ? "enable" : "disable"} source "${source.name}".`,
        "error",
      );
    }
  };

  const handleSyncSource = async (source) => {
    try {
      await syncSource.mutateAsync(source.id);
      addToast(`Synced source "${source.name}".`, "success");
    } catch (error) {
      addToast(
        error.message || `Failed to sync source "${source.name}".`,
        "error",
      );
    }
  };

  const handleSyncAll = async () => {
    try {
      await syncAllSources.mutateAsync(undefined);
      addToast("Synced all enabled BSM Marketplace sources.", "success");
    } catch (error) {
      addToast(error.message || "Failed to sync sources.", "error");
    }
  };

  const handleInstallOrUpgrade = async (entry, { force = false } = {}) => {
    const itemKind = entry.kind || "plugin";
    const key = `${entry.source_id}:${itemKind}:${entry.plugin_id}`;
    setActiveInstallKey(key);
    try {
      if (
        entry.installed &&
        entry.installed_from_this_source &&
        entry.update_available
      ) {
        const res = await upgradeItem.mutateAsync({
          pluginName: entry.plugin_id,
          kind: itemKind,
          force,
        });
        addToast(
          res?.message || `Upgraded ${entry.plugin_id} to v${entry.version}.`,
          "success",
        );
      } else {
        const res = await installItem.mutateAsync({
          source_id: entry.source_id,
          plugin_id: entry.plugin_id,
          kind: itemKind,
          overwrite: Boolean(entry.installed),
          force,
          enable: itemKind === "plugin" && !entry.installed && enableOnInstall,
        });
        const suffix =
          itemKind === "theme"
            ? ""
            : res?.enabled
              ? " (enabled)"
              : " (disabled until enabled)";
        addToast(
          `Installed ${itemKind} ${res?.plugin_name || entry.plugin_id} v${res?.version || entry.version}${suffix}.`,
          "success",
        );
      }
    } catch (error) {
      addToast(error.message || `Failed to install "${entry.name}".`, "error");
    } finally {
      setActiveInstallKey(null);
    }
  };

  const tabItems = useMemo(() => {
    return allItems.filter((entry) => {
      const itemKind = entry.kind || "plugin";
      if (activeTab === "plugins") return itemKind === "plugin";
      if (activeTab === "themes") return itemKind === "theme";
      if (activeTab === "installed") return Boolean(entry.installed);
      if (activeTab === "updates") return Boolean(entry.update_available);
      return true;
    });
  }, [allItems, activeTab]);

  const availableCategories = useMemo(() => {
    const set = new Set();
    for (const entry of tabItems) {
      for (const cat of entry.categories ?? []) {
        if (cat && cat !== "theme") set.add(cat);
      }
    }
    return Array.from(set).sort();
  }, [tabItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tabItems.filter((entry) => {
      const itemKind = entry.kind || "plugin";
      if (sourceFilter !== "all" && entry.source_id !== sourceFilter) {
        return false;
      }
      if (
        categoryFilter !== "all" &&
        !(entry.categories ?? []).includes(categoryFilter)
      ) {
        return false;
      }
      if (!q) return true;
      const hay =
        `${itemKind} ${entry.name} ${entry.plugin_id} ${entry.description} ${entry.author} ${entry.source_name} ${entry.license || ""} ${(entry.categories ?? []).join(" ")} ${(entry.tags ?? []).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [tabItems, search, sourceFilter, categoryFilter]);

  return (
    <div className="plugin-marketplace">
      <QueryStatus query={marketplaceQuery} />

      <div className="header">
        <h1>BSM Marketplace</h1>
        <div className="header-actions">
          {canManageSources && (
            <>
              <button
                type="button"
                className="action-button secondary"
                onClick={handleSyncAll}
                disabled={busy || sources.length === 0}
              >
                <RefreshCw
                  size={16}
                  className={syncAllSources.isPending ? "spin" : ""}
                  aria-hidden="true"
                />
                Sync All
              </button>
              <button
                type="button"
                className="action-button secondary"
                onClick={() => setManageSourcesOpen(true)}
                disabled={busy}
              >
                <FolderOpen size={16} aria-hidden="true" />
                Manage Sources ({sources.length})
                {sourceErrorsCount > 0 && (
                  <AlertTriangle
                    size={14}
                    className="plugin-source-error-icon"
                    aria-label={`${sourceErrorsCount} source errors`}
                  />
                )}
              </button>
            </>
          )}
          <Link className="action-button secondary" to="/plugins">
            <Plug size={16} aria-hidden="true" /> Installed Plugins
          </Link>
        </div>
      </div>

      {sourceErrorsCount > 0 && (
        <div className="message message-error" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />{" "}
          {sourceErrorsCount === 1
            ? "1 BSM Marketplace source failed to sync."
            : `${sourceErrorsCount} BSM Marketplace sources failed to sync.`}{" "}
          {canManageSources && (
            <button
              type="button"
              className="link-button"
              onClick={() => setManageSourcesOpen(true)}
            >
              Inspect sources
            </button>
          )}
        </div>
      )}

      <Tabs
        idPrefix="marketplace"
        ariaLabel="BSM Marketplace sections"
        activeTab={activeTab}
        onChange={selectTab}
        tabs={[
          {
            id: "plugins",
            label: `Plugins (${counts.plugins})`,
            icon: <Plug size={16} />,
          },
          {
            id: "themes",
            label: `Themes (${counts.themes})`,
            icon: <Palette size={16} />,
          },
          {
            id: "installed",
            label: `Installed (${counts.installed})`,
            icon: <CheckCircle2 size={16} />,
          },
          {
            id: "updates",
            label: `Updates (${counts.updates})`,
            icon: <ArrowUpCircle size={16} />,
          },
        ]}
      />

      <div className="plugin-toolbar">
        <label className="plugin-search">
          <Search size={18} aria-hidden="true" />
          <input
            className="form-input"
            aria-label="Search BSM Marketplace"
            type="search"
            placeholder={
              activeTab === "themes"
                ? "Search themes…"
                : activeTab === "plugins"
                  ? "Search plugins…"
                  : "Search BSM Marketplace…"
            }
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        {sources.length > 1 && (
          <select
            className="form-input"
            aria-label="Filter by source"
            value={sourceFilter}
            onChange={(event) => setSourceFilter(event.target.value)}
          >
            <option value="all">All sources</option>
            {sources.map((src) => (
              <option key={src.id} value={src.id}>
                {src.name}
              </option>
            ))}
          </select>
        )}
        {availableCategories.length > 0 && (
          <select
            className="form-input"
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
          >
            <option value="all">All categories</option>
            {availableCategories.map((cat) => (
              <option key={cat} value={cat}>
                {formatCategoryLabel(cat)}
              </option>
            ))}
          </select>
        )}
        {canInstallPlugins && activeTab === "plugins" && (
          <ToggleSwitch
            className="plugin-upload-overwrite"
            checked={enableOnInstall}
            label="Enable after install"
            onChange={(checked) => setEnableOnInstall(checked)}
          />
        )}
      </div>

      {marketplaceQuery.isPending && (
        <LoadingState label="Loading BSM Marketplace catalog…" />
      )}

      <div className="marketplace-grid" role="tabpanel">
        {filteredItems.map((entry) => {
          const itemKind = entry.kind || "plugin";
          const isTheme = itemKind === "theme";
          const cardKey = `${entry.source_id}:${itemKind}:${entry.plugin_id}`;
          const isInstallingThis = activeInstallKey === cardKey;
          const previewModes = isTheme
            ? Object.entries(entry.preview_colors || {}).filter(
                ([, colors]) => Array.isArray(colors) && colors.length > 0,
              )
            : [];
          const visibleCategories = (entry.categories ?? []).filter((cat) => {
            if (cat === "theme") return false;
            if (
              isTheme &&
              previewModes.length > 0 &&
              (cat === "dark-mode" || cat === "light-mode")
            ) {
              return false;
            }
            return true;
          });
          const visibleTags = entry.tags ?? [];
          const safeLicenseUrl = safeExternalUrl(entry.license_url);
          const canInstallEntry = isTheme
            ? canInstallThemes
            : canInstallPlugins;
          return (
            <article className="marketplace-card" key={cardKey}>
              <div className="marketplace-card-header">
                <div className="marketplace-card-title-group">
                  <span className="marketplace-card-icon">
                    {isTheme ? (
                      <Palette size={16} aria-hidden="true" />
                    ) : (
                      <Plug size={16} aria-hidden="true" />
                    )}
                  </span>
                  <div className="marketplace-card-titles">
                    <h3 title={entry.name}>{entry.name}</h3>
                    <div className="marketplace-card-meta">
                      <span>v{entry.version}</span>
                      <span>·</span>
                      <span>{entry.author || "Unknown"}</span>
                      <span>·</span>
                      <span>{entry.source_name}</span>
                      {entry.license && (
                        <>
                          <span>·</span>
                          {safeLicenseUrl ? (
                            <a
                              href={safeLicenseUrl}
                              target="_blank"
                              rel="noreferrer"
                              title={`License: ${entry.license}`}
                            >
                              {entry.license}
                            </a>
                          ) : (
                            <span title={`License: ${entry.license}`}>
                              {entry.license}
                            </span>
                          )}
                        </>
                      )}
                      {entry.sha256 && (
                        <span
                          className="marketplace-card-verified"
                          title={`SHA-256 verified: ${entry.sha256}`}
                        >
                          <ShieldCheck size={12} aria-hidden="true" />
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {!isTheme && entry.api_compatibility === "incompatible" ? (
                  <span
                    className="marketplace-card-badge plugin-runtime-error"
                    title={
                      entry.api_compatibility_message ||
                      `Incompatible Plugin API (${entry.plugin_api_version || "unsupported"})`
                    }
                  >
                    <AlertTriangle size={11} aria-hidden="true" /> Plugin API{" "}
                    {entry.plugin_api_version || "Incompatible"}
                  </span>
                ) : !entry.compatible ? (
                  <span
                    className="marketplace-card-badge plugin-runtime-error"
                    title={`Current BSM version: ${bsmVersion}`}
                  >
                    <AlertTriangle size={11} aria-hidden="true" /> BSM{" "}
                    {entry.min_bsm_version}+
                  </span>
                ) : entry.update_available ? (
                  <span
                    className="marketplace-card-badge plugin-origin-override"
                    title={`Installed v${entry.installed_version || "?"} → v${entry.version}`}
                  >
                    <ArrowUpCircle size={11} aria-hidden="true" /> Update
                  </span>
                ) : entry.installed ? (
                  <span className="marketplace-card-badge plugin-runtime-loaded">
                    <CheckCircle2 size={11} aria-hidden="true" /> Installed
                  </span>
                ) : (activeTab === "installed" || activeTab === "updates") &&
                  isTheme ? (
                  <span className="marketplace-card-badge">Theme</span>
                ) : null}
              </div>

              {previewModes.length > 0 && (
                <div
                  className="marketplace-palette-preview"
                  aria-label={`${entry.name} color palette preview`}
                >
                  {previewModes.map(([mode, colors]) => (
                    <div className="marketplace-palette-mode" key={mode}>
                      <div className="marketplace-palette-bar">
                        {colors
                          .reduce((acc, hex) => {
                            const count =
                              acc.filter((item) => item.hex === hex).length + 1;
                            acc.push({ hex, key: `${mode}-${hex}-${count}` });
                            return acc;
                          }, [])
                          .map((swatch) => (
                            <span
                              key={swatch.key}
                              className="marketplace-palette-swatch"
                              style={{ backgroundColor: swatch.hex }}
                              title={`${mode}: ${swatch.hex}`}
                            />
                          ))}
                      </div>
                      {previewModes.length > 1 && (
                        <span className="marketplace-palette-label">
                          {mode}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <p
                className="marketplace-card-description"
                title={entry.description || undefined}
              >
                {entry.description || "No description provided."}
              </p>

              {!isTheme &&
                entry.api_compatibility === "incompatible" &&
                entry.api_compatibility_message && (
                  <p
                    className="plugin-compat-notice plugin-compat-notice-error"
                    role="alert"
                  >
                    {entry.api_compatibility_message}
                  </p>
                )}

              {(visibleCategories.length > 0 || visibleTags.length > 0) && (
                <div className="marketplace-card-tags">
                  {visibleCategories.map((cat) => (
                    <span className="plugin-scope-badge" key={`cat-${cat}`}>
                      {formatCategoryLabel(cat)}
                    </span>
                  ))}
                  {visibleTags.map((tag) => (
                    <span className="plugin-scope-badge" key={`tag-${tag}`}>
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              {!isTheme && (entry.permissions?.length ?? 0) > 0 && (
                <details className="marketplace-card-details">
                  <summary>Permissions ({entry.permissions.length})</summary>
                  <ul className="plugin-permission-list">
                    {entry.permissions.map((permission) => (
                      <li
                        key={permission}
                        data-scope={permission}
                        data-category={getScopeCategory(permission)}
                      >
                        <code>{permission}</code>
                      </li>
                    ))}
                  </ul>
                </details>
              )}

              {entry.release_notes && (
                <details className="marketplace-card-details">
                  <summary>Release notes</summary>
                  <p className="form-help-text">{entry.release_notes}</p>
                </details>
              )}

              <div className="marketplace-card-actions">
                {entry.installed && isTheme && (
                  <Link
                    className="action-button secondary"
                    to="/frontend-settings?tab=appearance"
                  >
                    <Palette size={14} aria-hidden="true" /> Appearance
                  </Link>
                )}
                {entry.installed && entry.has_settings && (
                  <Link
                    className="action-button secondary"
                    to={`/plugin-settings?plugin=${encodeURIComponent(entry.plugin_id)}`}
                  >
                    <Settings size={14} aria-hidden="true" /> Settings
                  </Link>
                )}
                {entry.installed && entry.has_credentials && (
                  <Link
                    className="action-button secondary"
                    to={`/credentials?tab=plugins&plugin=${encodeURIComponent(entry.plugin_id)}`}
                  >
                    <KeyRound size={14} aria-hidden="true" /> Credentials
                  </Link>
                )}
                {canInstallEntry && (
                  <div className="marketplace-card-actions-primary">
                    {entry.update_available ? (
                      <button
                        type="button"
                        className="action-button"
                        disabled={
                          busy ||
                          (!isTheme &&
                            entry.api_compatibility === "incompatible")
                        }
                        title={
                          !isTheme && entry.api_compatibility === "incompatible"
                            ? entry.api_compatibility_message ||
                              "Incompatible with this Plugin API version"
                            : undefined
                        }
                        onClick={() =>
                          handleInstallOrUpgrade(entry, {
                            force: !entry.compatible,
                          })
                        }
                      >
                        <ArrowUpCircle size={14} aria-hidden="true" />{" "}
                        {isInstallingThis
                          ? "Upgrading…"
                          : !isTheme &&
                              entry.api_compatibility === "incompatible"
                            ? "Incompatible"
                            : !entry.compatible
                              ? "Upgrade Anyway"
                              : "Upgrade"}
                      </button>
                    ) : entry.installed ? (
                      <button
                        type="button"
                        className="action-button secondary"
                        disabled={
                          busy ||
                          (!isTheme &&
                            entry.api_compatibility === "incompatible")
                        }
                        title={
                          !isTheme && entry.api_compatibility === "incompatible"
                            ? entry.api_compatibility_message ||
                              "Incompatible with this Plugin API version"
                            : undefined
                        }
                        onClick={() =>
                          handleInstallOrUpgrade(entry, {
                            force: !entry.compatible,
                          })
                        }
                      >
                        <Download size={14} aria-hidden="true" />{" "}
                        {isInstallingThis ? "Reinstalling…" : "Reinstall"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="action-button"
                        disabled={
                          busy ||
                          (!isTheme &&
                            entry.api_compatibility === "incompatible")
                        }
                        title={
                          !isTheme && entry.api_compatibility === "incompatible"
                            ? entry.api_compatibility_message ||
                              "Incompatible with this Plugin API version"
                            : undefined
                        }
                        onClick={() =>
                          handleInstallOrUpgrade(entry, {
                            force: !entry.compatible,
                          })
                        }
                      >
                        <Download size={14} aria-hidden="true" />{" "}
                        {isInstallingThis
                          ? "Installing…"
                          : !isTheme &&
                              entry.api_compatibility === "incompatible"
                            ? "Incompatible"
                            : !entry.compatible
                              ? "Install Anyway"
                              : !isTheme && enableOnInstall
                                ? "Install & Enable"
                                : "Install"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {!marketplaceQuery.isPending &&
        !marketplaceQuery.error &&
        filteredItems.length === 0 && (
          <EmptyState
            icon={
              activeTab === "themes" ? (
                <Palette size={22} />
              ) : (
                <Plug size={22} />
              )
            }
            description={
              sources.length === 0
                ? "No BSM Marketplace sources configured yet. Add a local folder, GitHub repository, or HTTPS catalog to browse plugins and themes."
                : tabItems.length > 0
                  ? "No items match your search or filters."
                  : activeTab === "updates"
                    ? "All installed plugins and themes are up to date."
                    : activeTab === "installed"
                      ? "No BSM Marketplace items are installed yet."
                      : `No ${activeTab} available from enabled sources yet.`
            }
            action={
              sources.length === 0 && canManageSources ? (
                <button
                  type="button"
                  className="action-button primary-button"
                  onClick={openAddModal}
                  disabled={busy}
                >
                  <Plus size={16} aria-hidden="true" /> Add Source
                </button>
              ) : null
            }
          />
        )}

      {manageSourcesOpen && (
        <Modal
          title={`BSM Marketplace Sources (${sources.length})`}
          onClose={() => {
            if (!busy) setManageSourcesOpen(false);
          }}
          closeDisabled={busy}
        >
          <div className="plugin-sources-modal">
            <div className="plugin-sources-header">
              <p className="form-help-text">
                Configure local folders, public/private GitHub repositories, or
                HTTP/HTTPS catalog URLs.
              </p>
              {canManageSources && (
                <div className="plugin-sources-actions">
                  <button
                    type="button"
                    className="action-button secondary"
                    onClick={handleSyncAll}
                    disabled={busy || sources.length === 0}
                  >
                    <RefreshCw
                      size={15}
                      className={syncAllSources.isPending ? "spin" : ""}
                      aria-hidden="true"
                    />
                    Sync All
                  </button>
                  <button
                    type="button"
                    className="action-button"
                    onClick={openAddModal}
                    disabled={busy}
                    data-autofocus
                  >
                    <Plus size={15} aria-hidden="true" /> Add Source
                  </button>
                </div>
              )}
            </div>

            {sources.length === 0 ? (
              <div className="plugin-empty-state plugin-sources-empty">
                <FolderOpen size={24} aria-hidden="true" />
                <p>No BSM Marketplace sources configured yet.</p>
              </div>
            ) : (
              <div className="plugin-sources-list">
                {sources.map((src) => (
                  <div className="plugin-source-row" key={src.id}>
                    <div className="plugin-source-info">
                      <div className="plugin-source-title">
                        <span className="plugin-card-icon">
                          {src.source_type === "github" ? (
                            <GitBranch size={16} aria-hidden="true" />
                          ) : src.source_type === "http_catalog" ? (
                            <Globe size={16} aria-hidden="true" />
                          ) : (
                            <FolderOpen size={16} aria-hidden="true" />
                          )}
                        </span>
                        <strong>{src.name}</strong>
                        {src.is_default && (
                          <span
                            className="plugin-state plugin-origin-builtin"
                            title="Built-in official BSM Marketplace catalog"
                          >
                            Default
                          </span>
                        )}
                        <span className="plugin-state">
                          {src.source_type === "github"
                            ? "GitHub"
                            : src.source_type === "http_catalog"
                              ? "HTTPS Catalog"
                              : "Local"}
                        </span>
                        <span className="plugin-state">{src.mode}</span>
                        {!src.enabled && (
                          <span className="plugin-state">Disabled</span>
                        )}
                        {src.source_type === "http_catalog" &&
                          (src.allow_insecure ||
                            src.location.startsWith("http://")) && (
                            <span
                              className="plugin-state plugin-origin-override"
                              title="Allows HTTP / local network URLs"
                            >
                              HTTP / LAN
                            </span>
                          )}
                        {src.has_credentials && (
                          <span
                            className="plugin-state plugin-origin-user"
                            title="Authentication token stored"
                          >
                            <KeyRound size={12} aria-hidden="true" /> Token
                          </span>
                        )}
                      </div>
                      <div className="plugin-source-meta">
                        <code>{src.location}</code>
                        {src.ref && <span>@{src.ref}</span>}
                        <span>
                          {src.plugin_count}{" "}
                          {src.plugin_count === 1 ? "item" : "items"}
                        </span>
                        {src.last_synced_at && (
                          <span>
                            Synced <Timestamp value={src.last_synced_at} />
                          </span>
                        )}
                      </div>
                      {src.last_error && (
                        <div className="plugin-source-error" role="alert">
                          <AlertTriangle size={14} aria-hidden="true" />{" "}
                          {src.last_error}
                        </div>
                      )}
                    </div>
                    {(canManageSources || canDeleteSources) && (
                      <div className="plugin-source-row-actions">
                        {canManageSources && (
                          <>
                            <button
                              type="button"
                              className="action-button secondary"
                              onClick={() => handleToggleSourceEnabled(src)}
                              disabled={busy}
                              title={
                                src.enabled ? "Disable source" : "Enable source"
                              }
                            >
                              <Power size={15} aria-hidden="true" />{" "}
                              {src.enabled ? "Disable" : "Enable"}
                            </button>
                            <button
                              type="button"
                              className="action-button secondary"
                              onClick={() => handleSyncSource(src)}
                              disabled={busy || !src.enabled}
                              title="Sync source"
                            >
                              <RefreshCw size={15} aria-hidden="true" /> Sync
                            </button>
                            <button
                              type="button"
                              className="action-button secondary"
                              onClick={() => openEditModal(src)}
                              disabled={busy}
                              title="Edit source"
                            >
                              <Pencil size={15} aria-hidden="true" /> Edit
                            </button>
                          </>
                        )}
                        {canDeleteSources && !src.is_default && (
                          <button
                            type="button"
                            className="action-button secondary danger-button"
                            onClick={() => setDeleteSourceTarget(src)}
                            disabled={busy}
                            title="Delete source"
                          >
                            <Trash2 size={15} aria-hidden="true" /> Delete
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </Modal>
      )}

      {sourceModalOpen && (
        <Modal
          title={
            editingSource
              ? `Edit Source "${editingSource.name}"`
              : "Add BSM Marketplace Source"
          }
          onClose={closeSourceModal}
          closeDisabled={createSource.isPending || updateSource.isPending}
        >
          <form className="plugin-source-form" onSubmit={handleSaveSource}>
            <div className="form-group">
              <label htmlFor="plugin-source-name">Name</label>
              <input
                id="plugin-source-name"
                className="form-input"
                type="text"
                required
                placeholder="e.g. Local BSM Marketplace or Private Repo"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                data-autofocus
              />
            </div>

            {!editingSource && (
              <div className="form-group">
                <label htmlFor="plugin-source-type">Source Type</label>
                <select
                  id="plugin-source-type"
                  className="form-input"
                  value={form.source_type}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      source_type: e.target.value,
                      mode:
                        e.target.value === "http_catalog"
                          ? "catalog"
                          : form.mode,
                    })
                  }
                >
                  <option value="local">Local Directory</option>
                  <option value="github">GitHub Repository</option>
                  <option value="http_catalog">HTTPS Catalog URL</option>
                </select>
              </div>
            )}

            {form.source_type !== "http_catalog" && (
              <div className="form-group">
                <label htmlFor="plugin-source-mode">Source Mode</label>
                <select
                  id="plugin-source-mode"
                  className="form-input"
                  value={form.mode}
                  disabled={Boolean(editingSource?.is_default)}
                  onChange={(e) => setForm({ ...form, mode: e.target.value })}
                >
                  <option value="catalog">
                    Catalog (multi-item directory or catalog.json)
                  </option>
                  <option value="repo">
                    Direct Repo (single-plugin repo or plugin.json)
                  </option>
                </select>
              </div>
            )}

            <div className="form-group">
              <label htmlFor="plugin-source-location">
                {form.source_type === "github"
                  ? "GitHub Repository"
                  : form.source_type === "http_catalog"
                    ? "Catalog URL"
                    : "Local Directory Path"}
              </label>
              <input
                id="plugin-source-location"
                className="form-input"
                type="text"
                required
                disabled={Boolean(editingSource?.is_default)}
                placeholder={
                  form.source_type === "github"
                    ? "owner/repo or https://github.com/owner/repo"
                    : form.source_type === "http_catalog"
                      ? "https://example.com/catalog.json"
                      : "/path/to/bsm-market"
                }
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              />
            </div>

            {form.source_type === "http_catalog" && (
              <ToggleSwitch
                className="plugin-upload-overwrite"
                checked={form.allow_insecure}
                label="Allow HTTP and local network (LAN) URLs for self-hosted catalogs"
                onChange={(checked) =>
                  setForm({ ...form, allow_insecure: checked })
                }
              />
            )}

            {form.source_type === "github" && (
              <div className="form-group">
                <label htmlFor="plugin-source-ref">
                  Branch / Tag Pin (optional)
                </label>
                <input
                  id="plugin-source-ref"
                  className="form-input"
                  type="text"
                  placeholder="Leave blank to prefer GitHub Releases"
                  value={form.ref}
                  onChange={(e) => setForm({ ...form, ref: e.target.value })}
                />
              </div>
            )}

            {(form.source_type === "github" ||
              form.source_type === "http_catalog") && (
              <div className="form-group">
                <label htmlFor="plugin-source-token">
                  {form.source_type === "github"
                    ? "GitHub Personal Access Token (optional, for private repos)"
                    : "Bearer Token (optional, for authenticated catalogs)"}
                </label>
                <input
                  id="plugin-source-token"
                  className="form-input"
                  type="password"
                  autoComplete="new-password"
                  placeholder={
                    editingSource?.has_credentials
                      ? "Leave blank to keep stored token"
                      : form.source_type === "github"
                        ? "ghp_..."
                        : "Bearer token"
                  }
                  value={form.token}
                  disabled={form.clear_token}
                  onChange={(e) => setForm({ ...form, token: e.target.value })}
                />
                <p className="form-help-text">
                  Stored in private server credential storage and never returned
                  in API responses.
                </p>
                {form.source_type === "http_catalog" &&
                  form.location.trim().startsWith("http://") &&
                  form.token.trim() && (
                    <div className="plugin-source-error" role="alert">
                      <AlertTriangle size={14} aria-hidden="true" /> Sending a
                      Bearer token over unencrypted HTTP is only recommended on
                      trusted local networks.
                    </div>
                  )}
                {editingSource?.has_credentials && (
                  <ToggleSwitch
                    className="plugin-upload-overwrite"
                    checked={form.clear_token}
                    label="Remove stored authentication token"
                    onChange={(checked) =>
                      setForm({
                        ...form,
                        clear_token: checked,
                        token: checked ? "" : form.token,
                      })
                    }
                  />
                )}
              </div>
            )}

            <ToggleSwitch
              className="plugin-upload-overwrite"
              checked={form.enabled}
              label="Enable this source"
              onChange={(checked) => setForm({ ...form, enabled: checked })}
            />

            {formError && (
              <div className="message message-error" role="alert">
                {formError}
              </div>
            )}

            <div className="form-actions">
              <button
                type="button"
                className="action-button secondary"
                onClick={closeSourceModal}
                disabled={createSource.isPending || updateSource.isPending}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="action-button"
                disabled={createSource.isPending || updateSource.isPending}
              >
                {createSource.isPending
                  ? "Validating & adding…"
                  : updateSource.isPending
                    ? "Saving…"
                    : editingSource
                      ? "Save Changes"
                      : "Add Source"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleteSourceTarget && (
        <Modal
          title={`Delete Source "${deleteSourceTarget.name}"`}
          onClose={() => {
            if (!deleteSource.isPending) setDeleteSourceTarget(null);
          }}
          closeDisabled={deleteSource.isPending}
        >
          <form onSubmit={handleConfirmDeleteSource}>
            <p className="dialog-message">
              Delete BSM Marketplace source &ldquo;{deleteSourceTarget.name}
              &rdquo;? Already-installed items will remain installed, and any
              stored authentication token for this source will be permanently
              deleted.
            </p>
            <div className="form-actions">
              <button
                type="button"
                className="action-button secondary"
                disabled={deleteSource.isPending}
                onClick={() => setDeleteSourceTarget(null)}
                data-autofocus
              >
                Cancel
              </button>
              <button
                type="submit"
                className="action-button danger-button"
                disabled={deleteSource.isPending}
              >
                {deleteSource.isPending ? "Deleting…" : "Delete Source"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default MarketplaceView;
