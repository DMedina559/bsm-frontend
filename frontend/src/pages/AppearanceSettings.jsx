import React, { useState } from "react";
import { Palette, RotateCcw, Trash2 } from "lucide-react";
import { callOperation } from "../api/operations";
import { queryKeys } from "../app/queryKeys";
import { useAuth } from "../contexts/AuthContext";
import { useDialog } from "../contexts/DialogContext";
import { useTheme } from "../contexts/ThemeContext";
import { useToast } from "../contexts/ToastContext";
import { usePreference } from "../app/usePreference";
import { useResourceMutation, useResourceQuery } from "../app/resourceQueries";
import { DEFAULT_METRIC_UNITS } from "../utils/metricUnits";
import {
  BUILT_IN_THEMES,
  THEME_LABELS,
  availableThemeNames,
} from "../utils/theme";
import { FONT_PRESETS, RADIUS_PRESETS } from "../utils/themeColors";
import { useThemePreviews } from "../app/useThemePreviews";
import FileUploadDropzone from "../components/FileUploadDropzone";
import TimeDisplaySettings from "../components/appearance/TimeDisplaySettings";
import MetricUnitSettings from "../components/metrics/MetricUnitSettings";
import PanoramaSettings from "../components/appearance/PanoramaSettings";
import { ToggleSwitch } from "../components/ui";
import "../styles/appearance.css";
export default function AppearanceSettings({ section = "appearance" }) {
  const { access } = useAuth();
  const { confirmAction } = useDialog();
  const [, setMetricUnits] = usePreference("metricUnits", DEFAULT_METRIC_UNITS);
  const [overwriteTheme, setOverwriteTheme] = useState(false);
  const [themeUploadError, setThemeUploadError] = useState(null);
  const {
    theme,
    activePalette,
    changeTheme,
    themeError,
    themeSaving,
    appearance,
    mode,
    updateAppearance,
    resetAppearance,
  } = useTheme();
  const { addToast } = useToast();
  const uploadThemeAccess = access?.("upload_theme")?.state;
  const deleteThemeAccess = access?.("delete_theme")?.state;
  const canUploadTheme =
    uploadThemeAccess !== "denied" && uploadThemeAccess !== "unsupported";
  const canDeleteTheme =
    deleteThemeAccess !== "denied" && deleteThemeAccess !== "unsupported";
  const uploadTheme = useResourceMutation(
    ({ file, overwrite = false }, { session, signal }) => {
      const body = new FormData();
      body.append("file", file);
      return callOperation("upload_theme", {
        body,
        ...(overwrite ? { query: { overwrite: true } } : {}),
        session,
        signal,
        timeout: 0,
      });
    },
    [queryKeys.themes()],
  );
  const deleteTheme = useResourceMutation(
    (themeName, { session, signal }) =>
      callOperation("delete_theme", {
        path: { theme_name: themeName },
        session,
        signal,
      }),
    [queryKeys.themes()],
  );
  const themesQuery = useResourceQuery("themes", undefined, {
    enabled: section === "appearance",
  });
  const availableThemes = availableThemeNames(themesQuery.data ?? [], theme);
  const themePreviews = useThemePreviews(
    section === "appearance" ? availableThemes : [],
    mode,
    appearance.density,
  );
  const themesNotice = themesQuery.error
    ? "Custom themes could not be loaded. Built-in themes are available."
    : null;
  const handleThemeChange = async (newTheme) => {
    try {
      if (await changeTheme(newTheme))
        addToast(
          `Theme changed to ${THEME_LABELS[newTheme] || newTheme}`,
          "success",
        );
    } catch (error) {
      addToast(error.message || "Theme could not be saved", "error");
    }
  };
  const handleThemeUpload = async (file) => {
    if (!file) return;
    setThemeUploadError(null);
    try {
      const uploaded = await uploadTheme.mutateAsync({
        file,
        overwrite: overwriteTheme,
      });
      addToast(
        `Uploaded custom theme "${uploaded?.theme_name || file.name}".`,
        "success",
      );
    } catch (error) {
      const message = error.message || "Theme upload failed.";
      setThemeUploadError(message);
      addToast(message, "error");
    }
  };
  const handleThemeDelete = async (themeName) => {
    const confirmed = await confirmAction({
      title: "Delete custom theme",
      message: `Delete custom theme "${themeName}" from the server? Accounts using it will revert to the default theme.`,
      confirmLabel: "Delete theme",
      variant: "danger",
    });
    if (!confirmed) {
      return;
    }
    try {
      await deleteTheme.mutateAsync(themeName);
      if (theme === themeName) {
        await changeTheme("default");
      }
      addToast(`Deleted custom theme "${themeName}".`, "success");
    } catch (error) {
      addToast(
        error.message || `Failed to delete theme "${themeName}"`,
        "error",
      );
    }
  };
  return (
    <div className="appearance-page">
      <div id="appearance" className="appearance-sections">
        {section === "appearance" && (
          <>
            <section
              className="settings-panel appearance-theme"
              aria-labelledby="appearance-theme-title"
            >
              <div className="section-heading">
                <Palette size={20} />
                <div>
                  <h2 id="appearance-theme-title">Theme</h2>
                  <p>Choose your colors. Your theme follows your account.</p>
                </div>
              </div>
              {themesNotice && <p className="form-help-text">{themesNotice}</p>}
              {themeError && (
                <div className="message message-error" role="alert">
                  {themeError}
                </div>
              )}

              {activePalette && (
                <p className="form-help-text">
                  The personal palette “{activePalette}” currently overrides
                  account theme colors. Selecting a theme below turns the
                  palette off.
                </p>
              )}
              <div
                className="theme-grid"
                role="group"
                aria-label="Account theme"
              >
                {availableThemes.map((item) => {
                  const isBuiltIn = BUILT_IN_THEMES.includes(item);
                  const showDelete = !isBuiltIn && canDeleteTheme;
                  return (
                    <div
                      className={`theme-card-wrapper${showDelete ? " has-delete" : ""}`}
                      key={item}
                    >
                      <button
                        className={`theme-card ${theme === item && !activePalette ? "selected" : ""}`}
                        aria-pressed={theme === item && !activePalette}
                        disabled={themeSaving || deleteTheme.isPending}
                        onClick={() => handleThemeChange(item)}
                        type="button"
                      >
                        <span
                          className={`theme-swatch theme-swatch-${isBuiltIn ? item : "custom"}${Object.hasOwn(themePreviews, item) ? " theme-swatch-preview" : ""}`}
                          aria-hidden="true"
                        >
                          {[0, 1, 2].map((index) => (
                            <i
                              key={index}
                              style={
                                Object.hasOwn(themePreviews, item)
                                  ? {
                                      background:
                                        themePreviews[item].colors[index],
                                    }
                                  : undefined
                              }
                            />
                          ))}
                        </span>
                        <strong>
                          {THEME_LABELS[item] || item.replace(/_/g, " ")}
                        </strong>
                        <small>
                          {theme === item && !activePalette
                            ? "Selected · "
                            : ""}
                          {isBuiltIn
                            ? themePreviews[item]?.description ||
                              "Built-in theme"
                            : "Server CSS theme"}
                        </small>
                      </button>
                      {showDelete && (
                        <button
                          className="theme-card-delete"
                          type="button"
                          aria-label={`Delete theme ${item}`}
                          title={`Delete custom theme ${item}`}
                          disabled={deleteTheme.isPending || themeSaving}
                          onClick={() => handleThemeDelete(item)}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="appearance-style-section">
                <div className="form-group">
                  <span className="form-label">Corner roundness</span>
                  <div
                    className="appearance-choice-grid"
                    role="group"
                    aria-label="Corner roundness"
                  >
                    {Object.entries(RADIUS_PRESETS).map(([key, preset]) => {
                      const selected =
                        (appearance.radius || "balanced") === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          className={`appearance-choice-card ${selected ? "selected" : ""}`}
                          aria-pressed={selected}
                          onClick={() => updateAppearance({ radius: key })}
                        >
                          <span
                            className="appearance-radius-demo"
                            style={{ borderRadius: preset.tokens.md }}
                            aria-hidden="true"
                          />
                          <strong>{preset.label}</strong>
                          <small>{preset.description}</small>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="form-group">
                  <span className="form-label">Interface font</span>
                  <div
                    className="appearance-choice-grid"
                    role="group"
                    aria-label="Interface font"
                  >
                    {Object.entries(FONT_PRESETS).map(([key, preset]) => {
                      const selected = (appearance.font || "system") === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          className={`appearance-choice-card ${selected ? "selected" : ""}`}
                          aria-pressed={selected}
                          onClick={() => updateAppearance({ font: key })}
                        >
                          <strong style={{ fontFamily: preset.value }}>
                            {preset.label}
                          </strong>
                          <small>{preset.description}</small>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
              {canUploadTheme && (
                <div className="theme-upload-panel">
                  <FileUploadDropzone
                    compact
                    accept=".css,text/css"
                    title="Upload Custom CSS Theme"
                    description="Drop a .css theme file to install it into the server's global themes directory."
                    buttonLabel="Choose CSS Theme"
                    uploadingButtonLabel="Uploading Theme…"
                    uploading={uploadTheme.isPending}
                    disabled={uploadTheme.isPending || deleteTheme.isPending}
                    onFileSelect={handleThemeUpload}
                    onInvalidFile={(file) => {
                      const msg = `Unsupported theme file "${file.name}". Upload a .css file.`;
                      setThemeUploadError(msg);
                      addToast(msg, "error");
                    }}
                  />
                  <ToggleSwitch
                    className="theme-upload-overwrite"
                    checked={overwriteTheme}
                    disabled={uploadTheme.isPending}
                    label="Overwrite existing custom theme with the same name"
                    onChange={(checked) => setOverwriteTheme(checked)}
                  />
                  {themeUploadError && (
                    <div className="message message-error" role="alert">
                      {themeUploadError}
                    </div>
                  )}
                </div>
              )}
              <details className="theme-install-help">
                <summary>How to add a CSS theme</summary>
                <p>
                  Server-installed themes appear above automatically.
                  Administrators can upload a CSS file directly here, via{" "}
                  <code>bsm-cli theme upload</code>, or by placing it in the
                  backend’s themes directory; it is listed by{" "}
                  <code>GET /api/themes</code> and served at{" "}
                  <code>/themes/NAME.css</code>.
                </p>
                <p>
                  Use the Theme Studio tab to design a custom theme without
                  writing CSS, then export or upload its CSS for installation.
                  Personal palettes are saved in this browser; server CSS themes
                  are shared through the backend and selected on your account.
                </p>
              </details>
            </section>
          </>
        )}
        {section === "display" && (
          <div className="appearance-preference-grid">
            <section
              className="settings-panel"
              aria-labelledby="appearance-display-title"
            >
              <div className="section-heading">
                <div>
                  <h2 id="appearance-display-title">Display</h2>
                  <p>Choose how the interface fits your screen.</p>
                </div>
              </div>
              <div className="form-grid appearance-controls">
                <div className="form-group">
                  <label className="form-label" htmlFor="display-mode">
                    Display mode
                  </label>
                  <select
                    className="form-input"
                    id="display-mode"
                    value={appearance.mode}
                    onChange={(event) =>
                      updateAppearance({
                        mode: event.target.value,
                      })
                    }
                  >
                    <option value="theme">Use theme default</option>
                    <option value="system">Follow system</option>
                    <option value="dark">Dark</option>
                    <option value="light">Light</option>
                  </select>
                  <small className="form-help-text">
                    Custom themes can use the same light and dark tokens.
                  </small>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="display-density">
                    Interface density
                  </label>
                  <select
                    className="form-input"
                    id="display-density"
                    value={appearance.density}
                    onChange={(event) =>
                      updateAppearance({
                        density: event.target.value,
                      })
                    }
                  >
                    <option value="comfortable">Comfortable</option>
                    <option value="compact">Compact</option>
                  </select>
                  <small className="form-help-text">
                    Adjust text sizes, cards, padding, navigation, and table
                    spacing.
                  </small>
                </div>
              </div>
            </section>
            <TimeDisplaySettings />
            <MetricUnitSettings />
          </div>
        )}
        {section === "appearance" && (
          <section
            className="settings-panel appearance-background"
            aria-labelledby="appearance-background-title"
          >
            <div className="section-heading">
              <div>
                <h2 id="appearance-background-title">Background</h2>
                <p>
                  Customize the panorama’s layout, visibility, and movement.
                </p>
              </div>
            </div>
            <div className="appearance-background-grid">
              <div className="form-group panorama-preference">
                <ToggleSwitch
                  id="panorama-background"
                  className="checkbox-wrapper"
                  checked={appearance.panorama === true}
                  label="Panorama background"
                  ariaDescribedBy="panorama-help"
                  onChange={(checked) =>
                    updateAppearance({ panorama: checked })
                  }
                />
                <p className="form-help-text" id="panorama-help">
                  Use the server’s panorama behind the interface. Disabled by
                  default and saved for this account in this browser. Theme
                  colors remain in use if the image is unavailable.
                </p>
                <div className="panorama-visibility">
                  <label className="form-label" htmlFor="panorama-visibility">
                    Panorama visibility{" "}
                    <output htmlFor="panorama-visibility">
                      {appearance.panoramaVisibility ?? 18}%
                    </output>
                  </label>
                  <input
                    id="panorama-visibility"
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    value={appearance.panoramaVisibility ?? 18}
                    disabled={!appearance.panorama}
                    aria-valuetext={`${appearance.panoramaVisibility ?? 18}% visible`}
                    aria-describedby="panorama-visibility-help"
                    onChange={(event) =>
                      updateAppearance({
                        panoramaVisibility: Number(event.target.value),
                      })
                    }
                  />
                  <small
                    id="panorama-visibility-help"
                    className="form-help-text"
                  >
                    Higher values make the image more prominent. Panel
                    backgrounds keep their theme colors.
                  </small>
                </div>
              </div>
              <div className="form-group panorama-visibility">
                <label className="form-label" htmlFor="sidebar-transparency">
                  Sidebar transparency{" "}
                  <output htmlFor="sidebar-transparency">
                    {appearance.sidebarTransparency ?? 0}%
                  </output>
                </label>
                <input
                  id="sidebar-transparency"
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={appearance.sidebarTransparency ?? 0}
                  aria-valuetext={`${appearance.sidebarTransparency ?? 0}% transparent`}
                  aria-describedby="sidebar-transparency-help"
                  onChange={(event) =>
                    updateAppearance({
                      sidebarTransparency: Number(event.target.value),
                    })
                  }
                />
                <small
                  id="sidebar-transparency-help"
                  className="form-help-text"
                >
                  Higher values reveal more of the background through the
                  sidebar. Text and controls stay opaque.
                </small>
              </div>
            </div>
            <PanoramaSettings />
          </section>
        )}
        <div className="appearance-reset">
          <p>
            Display, background, and metric preferences are saved for this
            account in this browser.
          </p>
          <button
            className="action-button secondary"
            onClick={async () => {
              try {
                if (await resetAppearance()) {
                  setMetricUnits(DEFAULT_METRIC_UNITS);
                  addToast("Appearance reset to defaults.", "success");
                }
              } catch (error) {
                addToast(
                  error.message || "Appearance could not be reset.",
                  "error",
                );
              }
            }}
            disabled={themeSaving}
            type="button"
          >
            <RotateCcw size={16} />
            Reset appearance
          </button>
        </div>
      </div>
    </div>
  );
}
