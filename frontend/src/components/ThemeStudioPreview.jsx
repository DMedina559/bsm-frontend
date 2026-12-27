import React from "react";
import {
  FONT_PRESETS,
  RADIUS_PRESETS,
  deriveTokens,
} from "../utils/themeColors";

export default function ThemeStudioPreview({
  core,
  overrides,
  radius = "balanced",
  font = "system",
  modeLabel,
}) {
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
          <div className="ts-preview-nav-item active">Overview</div>
          <div className="ts-preview-nav-item">Servers</div>
          <div className="ts-preview-nav-item">Backups</div>
        </aside>
        <div className="ts-preview-main">
          <div className="ts-preview-topbar">
            <div>
              <strong>Server workspace</strong>
              <p>Secondary text and panel preview</p>
            </div>
            {modeLabel && (
              <span className="ts-preview-mode-chip">{modeLabel}</span>
            )}
          </div>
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
                <span className="ts-badge ts-badge-warning">Backup due</span>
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
        </div>
      </div>
    </div>
  );
}
