import TokenAccessNotice from "../components/auth/TokenAccessNotice";
import { getActiveInstance, subscribeInstances } from "../app/instanceProfiles";
import { queryClient } from "../app/queryClient";
import { queryKeys } from "../app/queryKeys";
import { getPreferenceIdentity } from "../app/backendIdentity";
import InstanceSwitcher from "../components/InstanceSwitcher";
import ServerSwitcher from "../components/ServerSwitcher";
import "../styles/instances.css";
import RuntimeRecordingIndicator from "../components/diagnostics/RuntimeRecordingIndicator";
import { useTimeFormat } from "../app/useTimeFormat";
import BackupAlerts from "../components/BackupAlerts";
import { useOnline } from "../app/useOnline";
import BackendCompatibility from "../components/BackendCompatibility";
import OperationsStatus from "../components/OperationsStatus";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import ActionMenu from "../components/ActionMenu";
import NotificationHistory from "../components/NotificationHistory";
import Sidebar from "../components/Sidebar";
import Footer from "../components/Footer";
import { Activity, Bell, ChevronRight, Menu, Radio, User } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useServer } from "../contexts/ServerContext";
import { useToast } from "../contexts/ToastContext";
import { useWebSocket } from "../contexts/WebSocketContext";
import {
  FLEET_GROUP,
  PAGE_INFO,
  SELECTED_SERVER_GROUP,
} from "../utils/navigation";
import { useFocusTrap } from "../utils/useFocusTrap";

const FLUID_ROUTES = new Set([
  "/logs",
  "/monitor",
  "/api-explorer",
  "/playground",
  "/backups",
  "/installed-addons",
  "/access-control",
  "/online-players",
  "/global-players",
  "/server-properties",
  "/application-monitor",
  "/plugins",
  "/content",
  "/users",
  "/credentials",
]);

const VIEWPORT_LOCKED_ROUTES = new Set(["/logs"]);

const Layout = () => {
  const instanceTitle = React.useSyncExternalStore(
    subscribeInstances,
    () => {
      const profile = getActiveInstance();
      return profile?.titleInTab ? profile.name : "";
    },
    () => "",
  );
  const { format } = useTimeFormat();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(
    () => window.matchMedia?.("(max-width: 768px)").matches ?? false,
  );
  useEffect(() => {
    const media = window.matchMedia?.("(max-width: 768px)");
    if (!media) return;
    const change = (event) => {
      setIsMobile(event.matches);
      setMobileOpen(false);
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { user, sessionGeneration } = useAuth();
  const { unreadCount = 0, markHistoryRead } = useToast() || {};
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [operationsOpen, setOperationsOpen] = useState(false);
  const identity = getPreferenceIdentity(user);
  const pluginUrl =
    pathname === "/plugin-native-view"
      ? new URLSearchParams(search).get("url")
      : null;
  const subscribePluginPages = useCallback(
    (callback) => {
      if (!pluginUrl) return () => {};
      return queryClient.getQueryCache().subscribe(callback);
    },
    [pluginUrl],
  );
  const activePluginPageTitle = React.useSyncExternalStore(
    subscribePluginPages,
    () => {
      if (!pluginUrl) return "";
      const exactKey = [
        ...queryKeys.pluginPages(),
        { identity, generation: sessionGeneration ?? 0 },
      ];
      const exact = queryClient.getQueryData(exactKey);
      const fallback = queryClient.getQueryData(queryKeys.pluginPages());
      const raw = exact ?? fallback;
      const pages = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.pages)
          ? raw.pages
          : [];
      const match = pages.find(
        (page) => page?.path === pluginUrl && typeof page.name === "string",
      );
      return match?.name || "";
    },
    () => "",
  );
  const { offlineSnapshot } = useServer();
  const online = useOnline();
  const { isConnected, isFallback } = useWebSocket();
  const [group, baseTitle] = PAGE_INFO[pathname] || [
    "Workspace",
    "Workspace",
    "",
  ];
  const isViewportLocked = VIEWPORT_LOCKED_ROUTES.has(pathname);
  const title = activePluginPageTitle || baseTitle;
  const mainRef = useRef(null);
  const navigationRef = useRef(null);
  const menuRef = useRef(null);
  const wasMobileOpenRef = useRef(false);
  useFocusTrap(navigationRef, mobileOpen, () => setMobileOpen(false));
  useEffect(() => {
    if (wasMobileOpenRef.current && !mobileOpen && isMobile) {
      menuRef.current?.focus({ preventScroll: true });
    }
    wasMobileOpenRef.current = mobileOpen;
  }, [mobileOpen, isMobile]);
  useEffect(() => {
    document.title = `${instanceTitle ? `${instanceTitle} · ` : ""}${title} · Bedrock Server Manager`;
  }, [title, instanceTitle]);
  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <div className="page-layout">
      <BackupAlerts />
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {mobileOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}
      <div
        ref={navigationRef}
        className="navigation-shell"
        inert={isMobile && !mobileOpen ? true : undefined}
      >
        <Sidebar mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
      </div>
      <div className="workspace-shell" inert={mobileOpen ? true : undefined}>
        <header className="workspace-topbar">
          <button
            ref={menuRef}
            className="icon-button mobile-menu-toggle"
            hidden={mobileOpen}
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
            aria-expanded={mobileOpen}
            aria-controls="manager-navigation"
          >
            <Menu size={20} aria-hidden="true" />
          </button>
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            {group === FLEET_GROUP ? (
              <Link className="breadcrumb-group" to="/">
                {group}
              </Link>
            ) : (
              <span className="breadcrumb-group">{group}</span>
            )}
            <ChevronRight size={12} aria-hidden="true" />
            <span aria-current="page">{title}</span>
          </nav>
          <div className="workspace-indicators">
            {group === SELECTED_SERVER_GROUP && <ServerSwitcher />}
            <InstanceSwitcher />
            {!isMobile && (
              <span
                className={`connection-indicator ${isConnected ? "connected" : "degraded"}`}
                role="status"
                aria-label={
                  isConnected
                    ? "WebSocket connected"
                    : isFallback
                      ? "WebSocket disconnected; HTTP polling active"
                      : "WebSocket disconnected"
                }
                title={
                  isConnected
                    ? "WebSocket connected"
                    : isFallback
                      ? "WebSocket disconnected; HTTP polling active"
                      : "WebSocket disconnected"
                }
              >
                <Radio size={14} aria-hidden="true" />
                <span className="connection-indicator-label">
                  {isConnected ? "Live" : "Offline"}
                </span>
              </span>
            )}
            <OperationsStatus
              open={isMobile ? operationsOpen : undefined}
              onOpenChange={isMobile ? setOperationsOpen : undefined}
              hideTrigger={isMobile}
            />
            <RuntimeRecordingIndicator />
            <NotificationHistory
              open={isMobile ? notificationsOpen : undefined}
              onOpenChange={isMobile ? setNotificationsOpen : undefined}
              hideTrigger={isMobile}
            />
            {isMobile ? (
              <ActionMenu
                label={`Account and status menu${unreadCount ? `, ${unreadCount} unread notifications` : ""}`}
                triggerClassName="account-chip account-overflow-trigger"
                menuClassName="account-overflow-menu"
                items={[
                  {
                    id: "status",
                    label: isConnected
                      ? "Live connection"
                      : isFallback
                        ? "Polling fallback"
                        : "Offline",
                    disabled: true,
                    content: (
                      <>
                        <Radio
                          size={15}
                          aria-hidden="true"
                          className={`connection-indicator ${isConnected ? "connected" : "degraded"}`}
                        />
                        <span className="account-overflow-label">
                          {isConnected
                            ? "Live connection"
                            : isFallback
                              ? "Polling fallback"
                              : "Offline"}
                        </span>
                      </>
                    ),
                  },
                  {
                    id: "notifications",
                    label: `Notifications${unreadCount ? ` (${unreadCount > 99 ? "99+" : unreadCount})` : ""}`,
                    onClick: () => {
                      setNotificationsOpen(true);
                      markHistoryRead?.();
                    },
                    content: (
                      <>
                        <Bell size={15} aria-hidden="true" />
                        <span className="account-overflow-label">
                          Notifications
                        </span>
                        {unreadCount > 0 && (
                          <span className="account-overflow-badge">
                            {unreadCount > 99 ? "99+" : unreadCount}
                          </span>
                        )}
                      </>
                    ),
                  },
                  {
                    id: "operations",
                    label: "Operations",
                    Icon: Activity,
                    onClick: () => setOperationsOpen(true),
                  },
                  {
                    id: "account",
                    label: user?.username
                      ? `Account (${user.username})`
                      : "Account",
                    Icon: User,
                    separatorBefore: true,
                    onClick: () => navigate("/account"),
                  },
                ]}
              >
                <span className="avatar">
                  {user?.username?.slice(0, 1).toUpperCase() || "U"}
                </span>
                {unreadCount > 0 && (
                  <span className="account-overflow-dot" aria-hidden="true" />
                )}
              </ActionMenu>
            ) : (
              <Link className="account-chip" to="/account">
                <span className="avatar">
                  {user?.username?.slice(0, 1).toUpperCase() || "U"}
                </span>
                <span className="account-chip-name">{user?.username}</span>
              </Link>
            )}
          </div>
        </header>
        <main
          id="main-content"
          className={`main-content${pathname === "/" ? " overview-main" : ""}${FLUID_ROUTES.has(pathname) ? " workspace-fluid" : ""}${isViewportLocked ? " workspace-viewport-locked" : ""}`}
          ref={mainRef}
          tabIndex={-1}
        >
          <TokenAccessNotice account={user} />
          {(!online || offlineSnapshot) && (
            <div className="message-box message-info" role="status">
              {offlineSnapshot
                ? `Viewing a stale fleet snapshot from ${format(offlineSnapshot.savedAt)}.`
                : "You are offline. Displayed information may be out of date."}{" "}
              Changes require a connection; requests are never queued for later.
            </div>
          )}
          <BackendCompatibility />
          <Outlet />
          {!isViewportLocked && <Footer />}
        </main>
      </div>
    </div>
  );
};
export default Layout;
