import React, { useState } from "react";
import {
  FONT_PRESETS,
  RADIUS_PRESETS,
  deriveTokens,
} from "../utils/themeColors";

const PREVIEW_VIEWS = [
  { id: "workspace", label: "Workspace" },
  { id: "logs", label: "Console & Logs" },
  { id: "forms", label: "Forms & Toasts" },
];

export default function ThemeStudioPreview({
  core,
  overrides,
  radius = "balanced",
  font = "system",
  modeLabel,
}) {
  const [view, setView] = useState("workspace");
  const { resolved, onAccent } = deriveTokens(core, overrides);
  const radiusTokens = (RADIUS_PRESETS[radius] || RADIUS_PRESETS.balanced)
    .tokens;
  const fontStack = (FONT_PRESETS[font] || FONT_PRESETS.system).value;

  const previewStyle = {
    "--ts-page": core.page,
    "--ts-surface": core.surface,
    "--ts-surface-raised": resolved.surfaceRaised,
    "--ts-input": resolved.input,
    "--ts-text": core.text,
    "--ts-muted": core.muted,
    "--ts-border": resolved.border,
    "--ts-accent": core.accent,
    "--ts-accent-strong": resolved.accentStrong,
    "--ts-accent-soft": resolved.accentSoft,
    "--ts-on-accent": onAccent,
    "--ts-sidebar": resolved.sidebarBg,
    "--ts-success": resolved.success,
    "--ts-warning": resolved.warning,
    "--ts-danger": resolved.danger,
    "--ts-danger-solid": resolved.dangerSolid,
    "--ts-info": resolved.info,
    "--ts-console": resolved.console,
    "--ts-console-text": resolved.consoleText,
    "--ts-chart-1": resolved.chart1,
    "--ts-chart-2": resolved.chart2,
    "--ts-chart-3": resolved.chart3,
    "--ts-radius-sm": radiusTokens.sm,
    "--ts-radius-md": radiusTokens.md,
    "--ts-radius-lg": radiusTokens.lg,
    "--ts-font": fontStack,
  };

  return (
    <div className="ts-preview-wrapper">
      <div className="ts-preview-header">
        <span className="ts-preview-heading">Interactive preview</span>
        <div
          className="ts-segmented"
          role="tablist"
          aria-label="Preview screen"
        >
          {PREVIEW_VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={view === item.id}
              className={view === item.id ? "active" : ""}
              onClick={() => setView(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div
        className="ts-preview"
        style={previewStyle}
        aria-label="Palette preview"
      >
        <div className="ts-preview-shell">
          <aside className="ts-preview-sidebar" aria-hidden="true">
            <div className="ts-preview-brand">
              <span className="ts-preview-dot" />
              <strong>BSM</strong>
            </div>
            <div
              className={`ts-preview-nav-item ${view === "workspace" ? "active" : ""}`}
            >
              Overview
            </div>
            <div
              className={`ts-preview-nav-item ${view === "logs" ? "active" : ""}`}
            >
              Logs
            </div>
            <div
              className={`ts-preview-nav-item ${view === "forms" ? "active" : ""}`}
            >
              Settings
            </div>
          </aside>

          <div className="ts-preview-main">
            <div className="ts-preview-topbar">
              <div>
                <strong>
                  {view === "workspace"
                    ? "Server workspace"
                    : view === "logs"
                      ? "Log explorer & console"
                      : "Forms & notifications"}
                </strong>
                <p>
                  {view === "workspace"
                    ? "Secondary text and panel preview"
                    : view === "logs"
                      ? "Structured log entries and live console output"
                      : "Inputs, validation states, and toast alerts"}
                </p>
              </div>
              {modeLabel && (
                <span className="ts-preview-mode-chip">{modeLabel}</span>
              )}
            </div>

            {view === "workspace" && (
              <div className="ts-preview-card">
                <div className="ts-preview-card-head">
                  <div>
                    <div className="ts-preview-title">Survival-01</div>
                    <div className="ts-preview-sub">
                      Bedrock 1.21 · 4/10 players
                    </div>
                  </div>
                  <div className="ts-preview-badges">
                    <span className="ts-badge ts-badge-success">Running</span>
                    <span className="ts-badge ts-badge-warning">
                      Backup due
                    </span>
                    <span className="ts-badge ts-badge-info">v1.21</span>
                    <span className="ts-badge ts-badge-danger">Alert</span>
                  </div>
                </div>
                <div className="ts-preview-controls">
                  <div className="ts-preview-input" aria-hidden="true">
                    say Welcome to Bedrock!
                  </div>
                  <span className="ts-btn ts-btn-primary">Start</span>
                  <span className="ts-btn ts-btn-secondary">Restart</span>
                  <span className="ts-btn ts-btn-danger">Stop</span>
                </div>
                <div className="ts-preview-bottom">
                  <div className="ts-preview-console" aria-hidden="true">
                    <div>[INFO] Server started on 19132</div>
                    <div>[INFO] Player Alex connected</div>
                  </div>
                  <div className="ts-preview-chart" aria-hidden="true">
                    <span className="ts-bar ts-bar-1" />
                    <span className="ts-bar ts-bar-2" />
                    <span className="ts-bar ts-bar-3" />
                  </div>
                </div>
              </div>
            )}

            {view === "logs" && (
              <div className="ts-preview-card">
                <div className="ts-preview-controls">
                  <div className="ts-preview-input" aria-hidden="true">
                    Filter logs by message or logger…
                  </div>
                  <span className="ts-btn ts-btn-primary">Live</span>
                  <span className="ts-btn ts-btn-secondary">Refresh</span>
                </div>
                <div className="ts-preview-log-list" aria-hidden="true">
                  <div className="ts-preview-log-row">
                    <div className="ts-preview-log-meta">
                      <span className="ts-badge ts-badge-info">INFO</span>
                      <span>14:22:08 · server</span>
                    </div>
                    <div className="ts-preview-log-msg">
                      Server Telemetry is currently not enabled.
                    </div>
                  </div>
                  <div className="ts-preview-log-row">
                    <div className="ts-preview-log-meta">
                      <span className="ts-badge ts-badge-warning">WARN</span>
                      <span>14:22:14 · backup</span>
                    </div>
                    <div className="ts-preview-log-msg">
                      Backup retention threshold reached; pruning oldest
                      archive.
                    </div>
                  </div>
                  <div className="ts-preview-log-row">
                    <div className="ts-preview-log-meta">
                      <span className="ts-badge ts-badge-danger">ERROR</span>
                      <span>14:22:19 · network</span>
                    </div>
                    <div className="ts-preview-log-msg">
                      UDP port 19132 probe timed out; retrying in 5s.
                    </div>
                  </div>
                </div>
              </div>
            )}

            {view === "forms" && (
              <div className="ts-preview-card">
                <div className="ts-preview-form-row" aria-hidden="true">
                  <div className="ts-preview-field">
                    <span>Server port</span>
                    <div className="ts-preview-input">19132</div>
                  </div>
                  <div className="ts-preview-field">
                    <span>Max players (invalid)</span>
                    <div className="ts-preview-input ts-preview-input-invalid">
                      -5
                    </div>
                    <small className="ts-preview-error-text">
                      Must be at least 1
                    </small>
                  </div>
                </div>
                <div className="ts-preview-toasts" aria-hidden="true">
                  <div className="ts-toast ts-toast-success">
                    Backup completed for Survival-01
                  </div>
                  <div className="ts-toast ts-toast-warning">
                    Update 1.21.60 available
                  </div>
                  <div className="ts-toast ts-toast-danger">
                    Failed to connect to WebSocket
                  </div>
                  <div className="ts-toast ts-toast-info">
                    Live preview active across pages
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
