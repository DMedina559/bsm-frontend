import { FLEET_GROUP, SELECTED_SERVER_GROUP } from "../utils/navigation";
import { navigationLabel } from "../utils/navigationLabel";
import { useAccess } from "../app/useAccess";
import { sessionSettings } from "../app/browserStorage";
import { useResourceQuery } from "../app/resourceQueries";
import { usePreference } from "../app/usePreference";
import React, { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useServer } from "../contexts/ServerContext";
import { useToast } from "../contexts/ToastContext";
import { resolveAppAssetUrl } from "../utils/basePath";
import {
  LayoutDashboard,
  Activity,
  Monitor,
  SlidersHorizontal,
  Wrench,
  Puzzle,
  CalendarClock,
  Users,
  Settings,
  Database,
  Server,
  ScrollText,
  LogOut,
  Package,
  Layers,
  User,
  Plug,
  Shield,
  KeyRound,
  RefreshCw,
  PlusSquare,
  Gamepad2,
  ChevronLeft,
  UserCheck,
  ChevronRight,
  Settings2,
  Code,
  Search,
  Store,
} from "lucide-react";
import "../styles/sidebar.css";
const Sidebar = ({ mobileOpen, setMobileOpen }) => {
  const location = useLocation();
  const { can, loading: accessLoading, error: accessError } = useAccess();
  const { logout } = useAuth();
  const { addToast } = useToast();
  const {
    servers,
    selectedServer,
    setSelectedServer,
    refreshServers,
    loading,
  } = useServer();
  const pluginQuery = useResourceQuery("pluginPages", undefined, {
    enabled: can("get_plugin_pages"),
  });
  const infoQuery = useResourceQuery("applicationInfo");
  const pluginPages = pluginQuery.data ?? [];
  const [isCollapsed, setIsCollapsed] = usePreference(
    "sidebarCollapsed",
    false,
  );
  const appVersion = infoQuery.data?.app_version || "Unknown";
  const splashText = infoQuery.data?.splash_text || "";
  const showHidden = sessionSettings.getItem("show_hidden_flag") === "true";
  const marketplaceQuery = useResourceQuery("marketplaceCatalog", undefined, {
    enabled: can("get_marketplace_catalog"),
    staleTime: 5 * 60 * 1000,
  });
  const pluginUpdatesCount = (marketplaceQuery.data?.plugins ?? []).filter(
    (entry) => entry.update_available,
  ).length;
  const [query, setQuery] = useState("");
  const effectiveCollapsed = isCollapsed && !mobileOpen;
  const toggleSidebar = () => setIsCollapsed(!isCollapsed);
  const handleNavClick = () => {
    if (mobileOpen) setMobileOpen?.(false);
  };
  const refresh = async () => {
    if (await refreshServers()) addToast("Server list refreshed", "success");
    else addToast("Server list could not be refreshed", "error");
  };
  const canViewLogs =
    can("list_log_files", undefined, { query: { scope: "app" } }) ||
    can("get_log_history", undefined, { query: { topic: "app_log" } }) ||
    (Array.isArray(servers) &&
      servers.some(
        (srv) =>
          can("list_log_files", srv.name, { query: { scope: "server" } }) ||
          can("get_log_history", srv.name, {
            query: { topic: `server_log:${srv.name}` },
          }),
      ));
  const groups = [
    {
      label: FLEET_GROUP,
      items: [
        {
          path: "/",
          label: "Overview",
          icon: LayoutDashboard,
          end: true,
        },
        {
          path: "/global-players",
          label: "Players",
          icon: Gamepad2,
          badge:
            servers.reduce(
              (sum, srv) => sum + (srv.running ? srv.players?.length || 0 : 0),
              0,
            ) || null,
        },
        ...(can("install_server")
          ? [
              {
                path: "/server-install",
                label: "Install Server",
                icon: PlusSquare,
              },
            ]
          : []),
        {
          path: "/application-monitor",
          label: "Application Monitor",
          icon: Activity,
        },
        ...(canViewLogs
          ? [
              {
                path: "/logs",
                label: "Logs",
                icon: ScrollText,
              },
            ]
          : []),
      ],
    },
    {
      label: SELECTED_SERVER_GROUP,
      items: [
        {
          path: "/monitor",
          label: "Monitor",
          icon: Monitor,
          server: true,
        },
        {
          path: "/online-players",
          label: "Online Players",
          icon: UserCheck,
          server: true,
        },
        {
          path: "/server-config",
          label: "Settings",
          icon: SlidersHorizontal,
          server: true,
        },
        {
          path: "/server-properties",
          label: "Properties",
          icon: Server,
          server: true,
        },
        {
          path: "/access-control",
          label: "Access Control",
          icon: Shield,
          server: true,
        },
        {
          path: "/backups",
          label: "Backups",
          icon: Database,
          server: true,
        },
        {
          path: "/content",
          label: "Content",
          icon: Package,
          server: true,
        },
        {
          path: "/installed-addons",
          label: "Installed Addons",
          icon: Layers,
          server: true,
        },
      ],
    },
    {
      label: "Global",
      items: [
        {
          path: "/bsm-settings",
          label: "Settings",
          icon: Settings,
        },
        {
          path: "/marketplace",
          label: "BSM Marketplace",
          icon: Store,
          badge: pluginUpdatesCount > 0 ? pluginUpdatesCount : null,
        },
      ],
    },
    ...(showHidden
      ? [
          {
            label: "Experimental",
            items: [
              { path: "/api-explorer", label: "API Explorer", icon: Code },
              { path: "/playground", label: "Playground", icon: Code },
            ],
          },
        ]
      : []),
    {
      label: "Administration",
      items: [
        ...(can("list_schedules")
          ? [{ path: "/scheduler", label: "Scheduler", icon: CalendarClock }]
          : []),
        {
          path: "/users",
          label: "Users",
          icon: Users,
        },
        {
          path: "/credentials",
          label: "Credentials",
          icon: KeyRound,
        },
      ],
    },
    {
      label: "Plugins",
      items: [
        { path: "/plugins", label: "Manage", icon: Plug },
        { path: "/plugin-settings", label: "Settings", icon: Wrench },
        ...pluginPages.map((page) => ({
          path: `/plugin-native-view?url=${encodeURIComponent(page.path)}`,
          label: page.name,
          icon: Puzzle,
          pluginPath: page.path,
        })),
      ],
    },
  ].map((group) => ({
    ...group,
    label: navigationLabel(group.label),
    items: group.items.map((item) => ({
      ...item,
      label: item.pluginPath ? item.label : navigationLabel(item.label),
    })),
  }));
  const required = {
    "/application-monitor": [
      "get_application_metrics",
      "get_application_diagnostics",
      "list_tasks",
      "list_audit_logs",
    ],
    "/server-install": "install_server",
    "/monitor": "get_server_process_info",
    "/online-players": "get_server_process_info",
    "/server-config": "get_server_settings",
    "/server-properties": "get_properties",
    "/access-control": ["get_allowlist", "get_permissions", "get_server_bans"],
    "/backups": "list_server_snapshots",
    "/content": "list_available_worlds",
    "/installed-addons": "list_server_addons",
    "/global-players": "list_players",
    "/bsm-settings": "get_settings",
    "/scheduler": "list_schedules",
    "/users": "list_users",
    "/credentials": ["list_host_credentials", "list_plugin_credentials"],
    "/plugins": "list_plugins",
    "/marketplace": "get_marketplace_catalog",
    "/plugin-settings": "list_plugins",
  };
  const filtered = groups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          (!required[item.path] ||
            [required[item.path]]
              .flat()
              .some((id) =>
                can(id, item.server ? selectedServer : undefined),
              )) &&
          `${group.label} ${item.label}`
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      ),
    }))
    .filter((group) => group.items.length);
  return (
    <aside
      id="manager-navigation"
      aria-label="Main navigation"
      className={`sidebar-nav ${effectiveCollapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}
    >
      <header className="sidebar-header">
        <img
          className="sidebar-brand-icon"
          src={resolveAppAssetUrl("image/icon/web-app-manifest-512x512.png")}
          alt="Bedrock Server Manager"
        />
        {!effectiveCollapsed && (
          <div className="sidebar-brand">
            <strong>
              Bedrock<span>Server Manager</span>
            </strong>
            <small className="workspace-brand-version">
              Version {appVersion}
            </small>
          </div>
        )}
        <button
          className="icon-button sidebar-collapse"
          onClick={() => {
            if (mobileOpen) setMobileOpen?.(false);
            else toggleSidebar();
          }}
          aria-label={
            mobileOpen
              ? "Close Sidebar"
              : effectiveCollapsed
                ? "Expand Sidebar"
                : "Collapse Sidebar"
          }
          type="button"
        >
          {effectiveCollapsed ? (
            <ChevronRight size={16} />
          ) : (
            <ChevronLeft size={16} />
          )}
        </button>
      </header>
      {accessLoading && (
        <p className="sidebar-status" role="status">
          Loading access permissions…
        </p>
      )}
      {accessError && (
        <p className="sidebar-status sidebar-status-error" role="status">
          Access permissions could not be loaded. Protected controls are
          unavailable.
        </p>
      )}
      {!effectiveCollapsed && (
        <>
          {splashText && <p className="sidebar-splash">{splashText}</p>}
          <div className="sidebar-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              className="form-input"
              placeholder="Find a page…"
              aria-label="Search navigation"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="sidebar-server-picker">
            <label className="form-label" htmlFor="server-select">
              Server workspace
            </label>
            <div className="inline-controls">
              <select
                id="server-select"
                className="form-input"
                value={selectedServer || ""}
                onChange={(event) => setSelectedServer(event.target.value)}
                disabled={loading || !servers.length}
              >
                <option value="" disabled>
                  {loading ? "Loading servers…" : "Select a server"}
                </option>
                {servers.map((server) => (
                  <option key={server.name} value={server.name}>
                    {server.name}
                  </option>
                ))}
              </select>
              <button
                className="icon-button"
                title="Refresh Server List"
                aria-label="Refresh Server List"
                onClick={refresh}
                disabled={loading}
                type="button"
              >
                <RefreshCw size={16} className={loading ? "spin" : ""} />
              </button>
            </div>
          </div>
        </>
      )}
      <nav aria-label="Application pages">
        {filtered.map((group) => (
          <div className="nav-group" key={group.label}>
            {!effectiveCollapsed && (
              <h2 className="nav-section-label">{group.label}</h2>
            )}
            {group.items.map((item) => {
              const disabled = item.server && !selectedServer;
              const Icon = item.icon;
              const pluginActive =
                item.pluginPath &&
                location.pathname === "/plugin-native-view" &&
                new URLSearchParams(location.search).get("url") ===
                  item.pluginPath;
              return (
                <NavLink
                  key={item.path}
                  to={disabled ? "#" : item.path}
                  end={item.end}
                  aria-disabled={disabled || undefined}
                  tabIndex={disabled ? -1 : undefined}
                  className={({ isActive }) =>
                    `nav-link ${!disabled && (item.pluginPath ? pluginActive : isActive) ? "active" : ""} ${disabled ? "disabled" : ""}`
                  }
                  title={
                    disabled
                      ? "Select a server to open this page"
                      : effectiveCollapsed
                        ? item.label
                        : undefined
                  }
                  onClick={(event) => {
                    if (disabled) event.preventDefault();
                    else handleNavClick();
                  }}
                >
                  <Icon size={18} aria-hidden="true" />
                  {effectiveCollapsed ? (
                    <span className="sr-only">{item.label}</span>
                  ) : (
                    <>
                      <span className="nav-label">{item.label}</span>
                      {item.badge != null && (
                        <span
                          className="nav-badge"
                          aria-label={`${item.badge} updates available`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
        {!filtered.length && (
          <p className="navigation-empty">No matching pages.</p>
        )}
      </nav>
      <div className="footer-nav">
        <NavLink
          to="/frontend-settings"
          className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
          onClick={handleNavClick}
          title={
            effectiveCollapsed
              ? navigationLabel("Frontend settings")
              : undefined
          }
        >
          <Settings2 size={18} aria-hidden="true" />
          {effectiveCollapsed ? (
            <span className="sr-only">
              {navigationLabel("Frontend settings")}
            </span>
          ) : (
            <span>{navigationLabel("Frontend settings")}</span>
          )}
        </NavLink>
        <NavLink
          to="/my-player"
          className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
          onClick={handleNavClick}
          title={effectiveCollapsed ? "My Player" : undefined}
        >
          <User size={18} aria-hidden="true" />
          {effectiveCollapsed ? (
            <span className="sr-only">My Player</span>
          ) : (
            <span>My Player</span>
          )}
        </NavLink>
        <NavLink
          to="/account"
          className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
          onClick={handleNavClick}
          title={effectiveCollapsed ? "Account" : undefined}
        >
          <User size={18} aria-hidden="true" />
          {effectiveCollapsed ? (
            <span className="sr-only">Account</span>
          ) : (
            <span>Account</span>
          )}
        </NavLink>
        <button
          className="nav-link logout-button"
          onClick={() => {
            handleNavClick();
            logout();
          }}
          title={effectiveCollapsed ? "Logout" : undefined}
          type="button"
        >
          <LogOut size={18} aria-hidden="true" />
          {effectiveCollapsed ? (
            <span className="sr-only">Logout</span>
          ) : (
            <span>Logout</span>
          )}
        </button>
        {!effectiveCollapsed && (
          <div className="sidebar-version">
            <span>Frontend {__APP_VERSION__}</span>
          </div>
        )}
      </div>
    </aside>
  );
};
export default Sidebar;
