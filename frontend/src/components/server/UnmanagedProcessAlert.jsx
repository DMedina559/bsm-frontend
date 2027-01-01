import React from "react";
import { AlertOctagon, RotateCw, Square } from "lucide-react";

export default function UnmanagedProcessAlert({
  servers,
  canStop,
  canRestart,
  isServerPending,
  onStopProcess,
  onRestartManaged,
}) {
  if (!servers || servers.length === 0) return null;

  const isSingle = servers.length === 1;
  const heading = isSingle
    ? `Critical: "${servers[0].name}" is running outside Bedrock Server Manager`
    : `Critical: ${servers.length} servers are running outside Bedrock Server Manager`;

  return (
    <section
      className="overview-unmanaged-alert"
      role="alert"
      aria-labelledby="unmanaged-process-alert-title"
    >
      <div className="overview-unmanaged-alert-header">
        <AlertOctagon
          size={20}
          className="overview-unmanaged-alert-icon"
          aria-hidden="true"
        />
        <h2
          id="unmanaged-process-alert-title"
          className="overview-unmanaged-alert-title"
        >
          {heading}
        </h2>
      </div>

      <p className="overview-unmanaged-alert-copy">
        Bedrock Server Manager did not start{" "}
        {isSingle ? "this server process" : "these server processes"} and has no
        console control channel attached.{" "}
        <strong>
          Console commands, live backups (save hold/resume), ban &amp; kick
          enforcement, live player tracking, and real-time logs will not work
        </strong>{" "}
        until the external process is stopped and started through BSM.
      </p>

      <p className="overview-unmanaged-alert-guidance">
        If {isSingle ? "this server was" : "these servers were"} launched by
        another tool or service (such as <code>systemd</code>, <code>tmux</code>
        /<code>screen</code>, Docker, or a separate terminal), stop or disable
        it there first so it does not automatically restart outside BSM.
      </p>

      <ul className="overview-unmanaged-list">
        {servers.map((server) => {
          const pending = isServerPending(server.name);
          return (
            <li key={server.name} className="overview-unmanaged-item">
              <div className="overview-unmanaged-server">
                <strong>{server.name}</strong>
                <span className="overview-unmanaged-pill">Unmanaged</span>
              </div>
              <div className="overview-unmanaged-actions">
                {canStop ? (
                  <>
                    <button
                      type="button"
                      className="action-button danger-button compact"
                      disabled={pending}
                      onClick={() => onStopProcess(server.name)}
                    >
                      <Square size={14} aria-hidden="true" />
                      {pending ? "Working…" : "Stop Process"}
                    </button>
                    {canRestart && (
                      <button
                        type="button"
                        className="action-button secondary compact"
                        disabled={pending}
                        onClick={() => onRestartManaged(server.name)}
                      >
                        <RotateCw size={14} aria-hidden="true" />
                        Restart under BSM
                      </button>
                    )}
                  </>
                ) : (
                  <span className="overview-unmanaged-readonly">
                    Ask an administrator to stop the external process.
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
