import { useServerAccess } from "../../app/useAccess";
import { memo } from "react";
import { useOnline } from "../../app/useOnline";
import { useServerSnapshot } from "../../app/useServerSnapshot";
import { useResourceQuery } from "../../app/resourceQueries";
import ServerCardMenu from "./ServerCardMenu";
import "../../styles/server-card.css";
import {
  Play,
  Square,
  RotateCcw,
  Users,
  Download,
  Terminal,
  Clock,
  HardDrive,
} from "lucide-react";
import { formatByteValue } from "../../utils/metricUnits";
import ResourceIcon from "../ResourceIcon";
import { resolveAppAssetUrl } from "../../utils/basePath";
import { formatRelativeTime, timestampDetails } from "../../utils/time";
import {
  DEFAULT_SERVER_CARD_FIELDS,
  normalizeServerCardFields,
} from "../../utils/serverCardFields";

const actionDefinitions = {
  start: {
    Icon: Play,
    label: "Start",
    title: "Start Server",
    className: "start-button",
  },
  stop: {
    Icon: Square,
    label: "Stop",
    title: "Stop Server",
    className: "danger-button",
  },
  restart: {
    Icon: RotateCcw,
    label: "Restart",
    title: "Restart Server",
    className: "warning-button",
  },
  update: {
    Icon: Download,
    label: "Update",
    title: "Update Server",
    className: "secondary",
  },
  command: {
    Icon: Terminal,
    label: "Command",
    title: "Send Command",
    className: "secondary",
  },
};

function ServerCard({
  server,
  isAdmin = false,
  canStart = true,
  canStop = true,
  canRestart = true,
  canCommand = true,
  canUpdate = true,
  cardFields = DEFAULT_SERVER_CARD_FIELDS,
  storage = null,
  busy,
  onOpen,
  onAction,
  onUpdate,
  onCommand,
}) {
  const fields = normalizeServerCardFields(cardFields);
  const online = useOnline();
  const {
    data: propertyData,
    isPending: portsPending,
    isError: portsError,
  } = useResourceQuery("properties", server.name, {
    enabled: isAdmin && fields.port,
  });
  const properties = propertyData?.properties;
  const rawPort = properties?.["server-port"];
  const port =
    rawPort != null && String(rawPort).trim() !== ""
      ? String(rawPort).trim()
      : "";
  const status = String(server.status || "unknown").toLowerCase();
  const running = status === "running";
  const unmanaged = server.unmanaged === true;
  const stable = ["running", "stopped", "installed", "updated"].includes(
    status,
  );
  const actions = [
    ...(!running ? ["start"] : []),
    ...(running ? ["stop", "restart"] : []),
    "update",
    "command",
  ];
  const performAction = (event, action) => {
    event.stopPropagation();
    if (action === "update") return onUpdate(event, server.name);
    if (action === "command") return onCommand(event, server.name);
    return onAction(event, server.name, action);
  };
  const playerNames = server.players
    ?.map((player) => player.name)
    .filter(Boolean)
    .join("\n");

  return (
    <article
      className={`server-card overview-server-card${unmanaged ? " is-unmanaged" : ""}`}
      aria-label={`${server.name} server`}
    >
      <button
        type="button"
        className="server-card-open"
        onClick={() => onOpen(server.name)}
        aria-label={`Open ${server.name} monitor`}
      />
      <div className="card-header overview-card-header">
        {fields.worldIcon && (
          <ResourceIcon
            world
            serverName={server.name}
            className="overview-world-icon"
            fallback={resolveAppAssetUrl(
              "image/icon/web-app-manifest-192x192.png",
            )}
          />
        )}
        <div className="overview-server-identity">
          <h3>{server.name}</h3>
          <div className="overview-server-status-row">
            <div className={`overview-server-status overview-status-${status}`}>
              <span className="overview-status-dot" aria-hidden="true" />
              <span>{status.toUpperCase()}</span>
            </div>
            {unmanaged && (
              <span
                className="overview-unmanaged-pill"
                title="Running outside Bedrock Server Manager — commands, live backups, bans, player tracking, and live logs are unavailable"
              >
                UNMANAGED
              </span>
            )}
          </div>
        </div>
        <ServerCardMenu serverName={server.name} onNavigate={onOpen} />
      </div>
      <div className="card-body overview-card-body">
        {fields.version && (
          <div className="overview-detail-row">
            <span>Version</span>
            <strong>{server.version || "N/A"}</strong>
          </div>
        )}
        {isAdmin && fields.port && (
          <div
            className="overview-detail-row"
            aria-label={`${server.name} port`}
          >
            <span>Port</span>
            <strong
              title={
                portsError
                  ? "Could not refresh server port"
                  : "Configured UDP port"
              }
            >
              {port || (portsPending ? "Loading…" : "Unavailable")}
            </strong>
          </div>
        )}
        <div className="overview-detail-row">
          <span className="overview-player-label">
            <Users size={15} aria-hidden="true" /> Players
          </span>
          <strong
            title={
              server.players_available === false
                ? "Player data unavailable"
                : playerNames || "No players online"
            }
          >
            {server.players_available === false
              ? "Unavailable"
              : (server.player_count ?? "—")}
          </strong>
        </div>
        {fields.lastPlayer && (
          <div className="overview-detail-row">
            <span className="overview-player-label">
              <Clock size={15} aria-hidden="true" /> Last Player
            </span>
            <strong
              title={
                (server.player_count ?? 0) > 0
                  ? "Players are currently online"
                  : server.last_player_activity_at
                    ? timestampDetails(server.last_player_activity_at)
                    : "No recorded player activity"
              }
            >
              {(server.player_count ?? 0) > 0
                ? "Active now"
                : formatRelativeTime(server.last_player_activity_at, {
                    fallback: "Never",
                  })}
            </strong>
          </div>
        )}
        {fields.storage && storage && (
          <div className="overview-detail-row">
            <span className="overview-player-label">
              <HardDrive size={15} aria-hidden="true" /> Storage
            </span>
            <strong
              title={`World: ${formatByteValue(storage.active_world_bytes ?? 0)} · Addons: ${formatByteValue(storage.addons_bytes ?? 0)} · Backups: ${formatByteValue(storage.backups_bytes ?? 0)}`}
            >
              {formatByteValue(storage.total_bytes ?? 0)}
            </strong>
          </div>
        )}
      </div>
      {fields.quickActions && (
        <div
          className="card-actions overview-card-actions"
          aria-label={`${server.name} quick actions`}
        >
          {actions.map((action) => {
            const { Icon, label, title, className } = actionDefinitions[action];
            const lifecycleAllowed = {
              start: canStart,
              stop: canStop,
              restart: canRestart,
            };
            const disabled =
              !online ||
              busy ||
              (Object.hasOwn(lifecycleAllowed, action) &&
                !lifecycleAllowed[action]) ||
              (action === "command" && (!canCommand || !running)) ||
              (action === "update" && (!canUpdate || !stable));
            return (
              <button
                key={action}
                type="button"
                className={`action-button ${className}`}
                title={title}
                aria-label={
                  action === "command"
                    ? `Send command to ${server.name}`
                    : `${label} ${server.name}`
                }
                disabled={disabled}
                onClick={(event) => performAction(event, action)}
              >
                <Icon size={14} aria-hidden="true" /> <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}
    </article>
  );
}

const MemoServerCard = memo(ServerCard);
export const ConnectedServerCard = memo(function ConnectedServerCard({
  serverName,
  ...props
}) {
  const server = useServerSnapshot(serverName);
  const {
    canStart,
    canStop,
    canRestart,
    canCommand,
    canUpdate,
    canReadProperties,
  } = useServerAccess(serverName);
  return server ? (
    <MemoServerCard
      server={server}
      {...props}
      isAdmin={canReadProperties}
      canStart={canStart}
      canStop={canStop}
      canRestart={canRestart}
      canCommand={canCommand}
      canUpdate={canUpdate}
    />
  ) : null;
});
export default MemoServerCard;
