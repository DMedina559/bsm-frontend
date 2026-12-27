import { keyedItems } from "../utils/keyedItems";
import React, { useMemo, useRef, useState } from "react";
import themePreviews from "../utils/themePreviews.json";
import ThemeStudioPreview from "./ThemeStudioPreview";
import { ToggleSwitch } from "./ui";
import {
  Code2,
  Copy,
  Eye,
  EyeOff,
  FileCode2,
  Moon,
  Palette,
  Pencil,
  Plus,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { callOperation } from "../api/operations";
import { queryKeys } from "../app/queryKeys";
import { useResourceMutation } from "../app/resourceQueries";
import { useAuth } from "../contexts/AuthContext";
import { useDialog } from "../contexts/DialogContext";
import { useTheme } from "../contexts/ThemeContext";
import {
  DEFAULT_LIGHT_PALETTE,
  DEFAULT_PALETTE,
  PALETTE_FIELDS,
  duplicatePaletteName,
  exportPaletteJson,
  importPaletteJson,
  paletteCss,
  paletteThemeName,
} from "../utils/palettes";
import {
  CUSTOM_CSS_SNIPPETS,
  FONT_PRESETS,
  OVERRIDE_TOKEN_META,
  RADIUS_PRESETS,
  THEME_PRESETS,
  autoFixAllContrast,
  autoFixContrastPair,
  checkPaletteContrast,
  deriveTokens,
  generatePaletteFromAccent,
  normalizeHex,
} from "../utils/themeColors";
import { importThemeCss } from "../utils/themeCssImport";
import { triggerBlobDownload } from "../utils/download";
import "../styles/theme-studio.css";

function download(name, content, type) {
  triggerBlobDownload(new Blob([content], { type }), name);
}

const STUDIO_TABS = [
  { id: "core", label: "Core" },
  { id: "surfaces", label: "Surfaces & Accent" },
  { id: "status", label: "Status & Semantics" },
  { id: "console", label: "Console & Charts" },
  { id: "style", label: "Shape & Type" },
  { id: "advanced", label: "Advanced CSS" },
];

const PRESET_GROUPS = [...new Set(THEME_PRESETS.map((p) => p.group))];

function ColorHexField({
  id,
  label,
  description,
  value,
  isCustom,
  showAutoBadge = false,
  onChange,
  onReset,
}) {
  const [textValue, setTextValue] = useState(value);
  const [editing, setEditing] = useState(false);

  const displayedText = editing ? textValue : value;

  return (
    <div className="ts-color-field">
      <div className="ts-color-field-head">
        <label htmlFor={id}>{label}</label>
        <div className="inline-controls">
          {showAutoBadge && (
            <span className={`ts-token-chip ${isCustom ? "custom" : ""}`}>
              {isCustom ? "Custom" : "Auto"}
            </span>
          )}
          {showAutoBadge && isCustom && onReset && (
            <button
              type="button"
              className="ts-reset-link"
              onClick={onReset}
              aria-label={`Reset ${label} to auto`}
            >
              Reset
            </button>
          )}
        </div>
      </div>
      {description && <p className="ts-color-field-desc">{description}</p>}
      <div className="ts-color-inputs">
        <input
          id={id}
          type="color"
          value={value}
          onChange={(e) => {
            const next = e.target.value.toLowerCase();
            setTextValue(next);
            onChange(next);
          }}
        />
        <input
          type="text"
          className="form-input ts-hex-input"
          aria-label={`${label} hex`}
          value={displayedText}
          maxLength={7}
          spellCheck={false}
          onFocus={() => {
            setEditing(true);
            setTextValue(value);
          }}
          onChange={(e) => {
            const nextRaw = e.target.value;
            setTextValue(nextRaw);
            const normalized = normalizeHex(nextRaw);
            if (normalized) {
              onChange(normalized);
            }
          }}
          onBlur={() => {
            setEditing(false);
            const normalized = normalizeHex(textValue);
            if (normalized) {
              onChange(normalized);
              setTextValue(normalized);
            } else {
              setTextValue(value);
            }
          }}
        />
      </div>
    </div>
  );
}

/**
 * view:
 * - "cards": Saved personal palettes section (used on Appearance tab). Clicking Create/Edit invokes onOpenStudio().
 * - "studio": Full-width inline Theme Studio workspace (used on dedicated Theme Studio tab).
 * - "full": Combined cards + toggleable inline studio (default for standalone usage/tests).
 */
export default function PaletteEditor({ view = "full", onOpenStudio }) {
  const { access } = useAuth();
  const dialog = useDialog();
  const {
    theme,
    palettes = [],
    activePalette,
    savePalette,
    selectPalette,
    removePalette,
    studioState,
    setStudioDraft,
    openInStudio,
    setStudioPreviewActive,
    setStudioPreviewMode,
    setStudioImportWarnings,
  } = useTheme();

  // Fallback local state if ThemeContext is mocked without studioState in isolated tests
  const [localDraft, setLocalDraft] = useState({
    ...DEFAULT_PALETTE,
    name: "",
  });
  const [localPreview, setLocalPreview] = useState(false);
  const [localPreviewMode, setLocalPreviewMode] = useState("dark");
  const [localWarnings, setLocalWarnings] = useState([]);
  const [inlineOpen, setInlineOpen] = useState(view === "studio");

  const draft = studioState?.draft ?? localDraft;
  const setDraft = setStudioDraft ?? setLocalDraft;
  const livePreview = studioState?.previewActive ?? localPreview;
  const setLivePreview = setStudioPreviewActive ?? setLocalPreview;
  const editMode = studioState?.previewMode ?? localPreviewMode;
  const setEditMode = setStudioPreviewMode ?? setLocalPreviewMode;
  const sourceServerTheme = studioState?.sourceServerTheme ?? null;
  const importWarnings = studioState?.importWarnings ?? localWarnings;
  const setImportWarnings = setStudioImportWarnings ?? setLocalWarnings;

  const [activeTab, setActiveTab] = useState("core");
  const [accentGenColor, setAccentGenColor] = useState("#00ed95");
  const [accentGenMode, setAccentGenMode] = useState("dark");
  const [accentGenTint, setAccentGenTint] = useState("tinted");
  const [cssImportOpen, setCssImportOpen] = useState(false);
  const [cssImportText, setCssImportText] = useState("");
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const inputRef = useRef(null);
  const cssFileRef = useRef(null);

  const uploadAccessState = access?.("upload_theme")?.state;
  const canUploadTheme =
    Boolean(access) &&
    uploadAccessState !== "denied" &&
    uploadAccessState !== "unsupported";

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

  const isEditingLight = Boolean(draft.dualMode) && editMode === "light";
  const activeCore = useMemo(() => {
    const src = isEditingLight ? draft.light || DEFAULT_LIGHT_PALETTE : draft;
    return {
      accent: src.accent,
      page: src.page,
      surface: src.surface,
      text: src.text,
      muted: src.muted,
    };
  }, [draft, isEditingLight]);

  const activeOverrides = useMemo(
    () =>
      isEditingLight ? draft.light?.overrides || {} : draft.overrides || {},
    [draft, isEditingLight],
  );

  const { resolved } = useMemo(
    () => deriveTokens(activeCore, activeOverrides),
    [activeCore, activeOverrides],
  );

  const contrastChecks = useMemo(
    () => checkPaletteContrast(activeCore, activeOverrides),
    [activeCore, activeOverrides],
  );
  const failingChecks = contrastChecks.filter((c) => !c.passes);
  const lowContrast = failingChecks.length > 0;

  const launchStudio = (palette, opts = {}) => {
    if (openInStudio) {
      openInStudio(palette, opts);
    } else {
      setLocalDraft(palette);
      setLocalWarnings(opts.warnings || []);
      setLocalPreviewMode("dark");
    }
    setActiveTab("core");
    setCssImportOpen(false);
    setError(null);
    if (onOpenStudio) {
      onOpenStudio();
    } else {
      setInlineOpen(true);
    }
  };

  const updateActiveCore = (patch) => {
    setDraft((prev) => {
      if (prev.dualMode && editMode === "light") {
        return {
          ...prev,
          light: {
            ...(prev.light || DEFAULT_LIGHT_PALETTE),
            ...patch,
          },
        };
      }
      return { ...prev, ...patch };
    });
  };

  const updateActiveOverride = (key, hexOrNull) => {
    setDraft((prev) => {
      const targetOverrides =
        prev.dualMode && editMode === "light"
          ? { ...(prev.light?.overrides || {}) }
          : { ...(prev.overrides || {}) };
      if (!hexOrNull) {
        delete targetOverrides[key];
      } else {
        targetOverrides[key] = hexOrNull;
      }
      const cleaned =
        Object.keys(targetOverrides).length > 0 ? targetOverrides : undefined;
      if (prev.dualMode && editMode === "light") {
        return {
          ...prev,
          light: {
            ...(prev.light || DEFAULT_LIGHT_PALETTE),
            overrides: cleaned,
          },
        };
      }
      return { ...prev, overrides: cleaned };
    });
  };

  const handleToggleDualMode = (enabled) => {
    setDraft((prev) => {
      if (!enabled) {
        setEditMode("dark");
        const next = { ...prev, dualMode: false };
        delete next.light;
        return next;
      }
      const light =
        prev.light ||
        generatePaletteFromAccent(prev.accent, {
          mode: "light",
          tint: "tinted",
        });
      return { ...prev, dualMode: true, light };
    });
  };

  const handleApplyPreset = (presetId) => {
    const preset = THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setDraft((prev) => ({
      name: prev.name?.trim() ? prev.name : preset.name,
      description: preset.description || "",
      accent: preset.accent,
      page: preset.page,
      surface: preset.surface,
      text: preset.text,
      muted: preset.muted,
      ...(preset.overrides ? { overrides: { ...preset.overrides } } : {}),
      ...(preset.dualMode && preset.light
        ? { dualMode: true, light: { ...preset.light } }
        : { dualMode: false }),
      ...(prev.radius ? { radius: prev.radius } : {}),
      ...(prev.font ? { font: prev.font } : {}),
      ...(prev.customCss ? { customCss: prev.customCss } : {}),
    }));
    setAccentGenColor(preset.accent);
    setEditMode("dark");
    setError(null);
  };

  const handleGenerateFromAccent = () => {
    const generated = generatePaletteFromAccent(accentGenColor, {
      mode: accentGenMode,
      tint: accentGenTint,
    });
    if (draft.dualMode) {
      const darkGen = generatePaletteFromAccent(accentGenColor, {
        mode: "dark",
        tint: accentGenTint,
      });
      const lightGen = generatePaletteFromAccent(accentGenColor, {
        mode: "light",
        tint: accentGenTint,
      });
      setDraft((prev) => ({
        ...prev,
        ...darkGen,
        overrides: undefined,
        light: { ...lightGen },
      }));
    } else {
      setDraft((prev) => ({
        ...prev,
        ...generated,
        overrides: undefined,
      }));
    }
    setError(null);
  };

  const handleAutoFixPair = (pairId) => {
    const fixed = autoFixContrastPair(pairId, activeCore, activeOverrides);
    setDraft((prev) => {
      const cleanedOverrides =
        Object.keys(fixed.overrides || {}).length > 0
          ? fixed.overrides
          : undefined;
      if (prev.dualMode && editMode === "light") {
        return {
          ...prev,
          light: {
            ...(prev.light || DEFAULT_LIGHT_PALETTE),
            ...fixed.core,
            overrides: cleanedOverrides,
          },
        };
      }
      return { ...prev, ...fixed.core, overrides: cleanedOverrides };
    });
  };

  const handleAutoFixAll = () => {
    const fixed = autoFixAllContrast(activeCore, activeOverrides);
    setDraft((prev) => {
      const cleanedOverrides =
        Object.keys(fixed.overrides || {}).length > 0
          ? fixed.overrides
          : undefined;
      if (prev.dualMode && editMode === "light") {
        return {
          ...prev,
          light: {
            ...(prev.light || DEFAULT_LIGHT_PALETTE),
            ...fixed.core,
            overrides: cleanedOverrides,
          },
        };
      }
      return { ...prev, ...fixed.core, overrides: cleanedOverrides };
    });
  };

  const handleAppendSnippet = (snippetCss) => {
    setDraft((prev) => {
      const existing = (prev.customCss || "").trim();
      return {
        ...prev,
        customCss: existing ? `${existing}\n\n${snippetCss}` : snippetCss,
      };
    });
  };

  const handleApplyCssImport = (rawCss, fileName) => {
    try {
      const { palette, warnings } = importThemeCss(rawCss, {
        name: fileName || draft.name || "Imported theme",
      });
      setDraft(palette);
      setImportWarnings(warnings);
      setCssImportOpen(false);
      setCssImportText("");
      setEditMode("dark");
      setError(null);
    } catch (e) {
      setError(e.message || "Could not import CSS theme.");
    }
  };

  const handleCssFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 512 * 1024) {
        throw new Error("Choose a CSS theme file smaller than 512 KB.");
      }
      const text = await file.text();
      handleApplyCssImport(text, file.name);
    } catch (e) {
      setError(e.message || "Could not read CSS theme file.");
    }
    event.target.value = "";
  };

  const handleUploadToServer = async () => {
    setError(null);
    try {
      const themeName = paletteThemeName(draft.name);
      const css = paletteCss(draft, { themeName });
      const file = new File([css], `${themeName}.css`, { type: "text/css" });
      await uploadTheme.mutateAsync({ file, overwrite: true });
      setLivePreview(false);
      setNotice(
        `Uploaded server theme "${themeName}". You can select it in Appearance.`,
      );
    } catch (e) {
      setError(e.message || "Could not upload palette as a server theme.");
    }
  };

  const run = (action) => {
    try {
      action();
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  };

  const handleDuplicate = (palette) => {
    const copyName = duplicatePaletteName(
      palette.name,
      palettes.map((p) => p.name),
    );
    run(() => {
      savePalette({ ...palette, name: copyName });
      setNotice(`Duplicated "${palette.name}" as "${copyName}".`);
    });
  };

  const handleRemove = async (paletteName) => {
    if (dialog?.confirmAction) {
      const confirmed = await dialog.confirmAction({
        title: "Remove personal palette",
        message: `Remove "${paletteName}" from this browser? This cannot be undone.`,
        confirmLabel: "Remove palette",
        variant: "danger",
      });
      if (!confirmed) return;
    }
    run(() => {
      removePalette(paletteName);
      setNotice(`Removed personal palette "${paletteName}".`);
    });
  };

  const importPalette = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 80000)
        throw new Error("Choose a palette JSON file smaller than 80 KB.");
      const palette = importPaletteJson(await file.text());
      launchStudio(palette);
      setNotice("Palette imported. Review the colors, then save to apply.");
    } catch (e) {
      setError(e.message || "This palette file could not be imported.");
    }
    event.target.value = "";
  };

  const countSectionOverrides = (section) =>
    Object.entries(OVERRIDE_TOKEN_META).filter(
      ([key, meta]) =>
        meta.section === section && Boolean(activeOverrides[key]),
    ).length;

  const renderOverrideSection = (section) => {
    const entries = Object.entries(OVERRIDE_TOKEN_META).filter(
      ([, meta]) => meta.section === section,
    );
    return (
      <div className="ts-color-grid">
        {entries.map(([key, meta]) => {
          const isCustom = Boolean(activeOverrides[key]);
          return (
            <ColorHexField
              key={key}
              id={`palette-override-${key}`}
              label={meta.label}
              description={meta.description}
              value={resolved[key]}
              isCustom={isCustom}
              showAutoBadge
              onChange={(hex) => updateActiveOverride(key, hex)}
              onReset={() => updateActiveOverride(key, null)}
            />
          );
        })}
      </div>
    );
  };

  const showCards = view === "cards" || view === "full" || view === "studio";
  const showStudio = view === "studio" || (view === "full" && inlineOpen);

  return (
    <div className="ts-root">
      {showCards && (
        <section className="settings-panel palette-editor">
          <div className="palette-section-header">
            <div className="section-heading">
              <Palette size={20} />
              <div>
                <h2>Personal palettes</h2>
                <p>
                  Saved in this browser. Select a palette to override your
                  account theme colors, or customize one in Theme Studio.
                </p>
              </div>
            </div>
            <div className="inline-controls">
              <button
                type="button"
                className="action-button secondary"
                onClick={() => inputRef.current.click()}
              >
                Import palette
              </button>
              <button
                type="button"
                className="action-button primary-button"
                onClick={() => launchStudio({ ...DEFAULT_PALETTE, name: "" })}
              >
                <Plus size={16} />
                Create palette
              </button>
            </div>
          </div>
          {notice && (
            <p className="form-help-text" role="status">
              {notice}
            </p>
          )}
          {!showStudio && error && (
            <p className="message message-error" role="alert">
              {error}
            </p>
          )}
          <div className="theme-grid" role="group" aria-label="Saved palettes">
            <button
              className={`theme-card ${!activePalette ? "selected" : ""}`}
              aria-pressed={!activePalette}
              onClick={() => run(() => selectPalette(null))}
              type="button"
            >
              <span
                className="theme-swatch theme-swatch-default"
                aria-hidden="true"
              >
                {keyedItems(
                  (themePreviews[theme] || themePreviews.default).colors,
                ).map(({ item: color, key }) => (
                  <i key={key} style={{ background: color }} />
                ))}
              </span>
              <strong>Use account theme</strong>
              <small>
                {!activePalette ? "Selected" : "Restore account colors"}
              </small>
            </button>
            {palettes.map((p) => (
              <div className="personal-palette-card" key={p.name}>
                <button
                  type="button"
                  className={`theme-card ${activePalette === p.name ? "selected" : ""}`}
                  aria-pressed={activePalette === p.name}
                  onClick={() => run(() => selectPalette(p.name))}
                >
                  <span className="theme-swatch" aria-hidden="true">
                    <i style={{ background: p.page }} />
                    <i style={{ background: p.surface }} />
                    <i style={{ background: p.accent }} />
                  </span>
                  <strong>
                    {p.name}
                    {p.dualMode && (
                      <span className="ts-dual-pill">Dark + Light</span>
                    )}
                  </strong>
                  <small>
                    {activePalette === p.name ? "Selected · " : ""}
                    {p.description || "Personal palette"}
                  </small>
                </button>
                <div className="palette-card-actions">
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={`Edit ${p.name}`}
                    title="Edit in Theme Studio"
                    onClick={() => launchStudio(p)}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={`Duplicate ${p.name}`}
                    title="Duplicate palette"
                    onClick={() => handleDuplicate(p)}
                  >
                    <Copy size={14} />
                  </button>
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={`Remove ${p.name}`}
                    title="Remove palette"
                    onClick={() => handleRemove(p.name)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {showStudio && (
        <section
          className="settings-panel ts-studio-panel"
          aria-labelledby="theme-studio-heading"
        >
          <div className="palette-section-header">
            <div className="section-heading">
              <Wand2 size={20} />
              <div>
                <h2 id="theme-studio-heading">Theme Studio</h2>
                <p>
                  Build personal palettes or shareable server CSS themes. Turn
                  on Live preview to browse any page in BSM while editing.
                </p>
              </div>
            </div>
            <div className="ts-header-controls">
              <button
                type="button"
                className={`action-button ${livePreview ? "primary-button" : "secondary"}`}
                aria-pressed={livePreview}
                onClick={() => setLivePreview((v) => !v)}
              >
                {livePreview ? (
                  <EyeOff size={15} aria-hidden="true" />
                ) : (
                  <Eye size={15} aria-hidden="true" />
                )}
                {livePreview ? "Exit live preview" : "Live preview"}
              </button>
              <button
                type="button"
                className="action-button secondary"
                aria-expanded={cssImportOpen}
                onClick={() => setCssImportOpen((v) => !v)}
              >
                <FileCode2 size={15} aria-hidden="true" />
                Import CSS
              </button>
              {view === "studio" && (
                <button
                  type="button"
                  className="action-button secondary"
                  onClick={() => inputRef.current.click()}
                >
                  Import JSON
                </button>
              )}
            </div>
          </div>

          {notice && view === "studio" && (
            <p className="form-help-text" role="status">
              {notice}
            </p>
          )}
          {error && (
            <p className="message message-error" role="alert">
              {error}
            </p>
          )}
          {sourceServerTheme && (
            <p className="form-help-text" role="status">
              Editing server theme <strong>{sourceServerTheme}</strong>.{" "}
              {canUploadTheme
                ? "Upload to server to overwrite it, or save as a personal palette."
                : "Save to keep your customized copy as a personal palette in this browser."}
            </p>
          )}
          {importWarnings.length > 0 && (
            <div className="ts-warnings">
              {importWarnings.map((warning) => (
                <p className="message message-warning" key={warning}>
                  {warning}
                </p>
              ))}
            </div>
          )}

          {cssImportOpen && (
            <div className="ts-css-import-panel">
              <div className="inline-controls">
                <button
                  type="button"
                  className="action-button secondary"
                  onClick={() => cssFileRef.current?.click()}
                >
                  Choose .css file
                </button>
                <span className="form-help-text">
                  Or paste BSM theme CSS below. Tokens and custom CSS effects
                  (such as gradients and animations) are preserved safely.
                </span>
              </div>
              <textarea
                className="form-input"
                aria-label="Paste CSS theme"
                placeholder=":root { --bsm-accent: #00ed95; --bsm-page: #030b0d; ... }"
                value={cssImportText}
                onChange={(e) => setCssImportText(e.target.value)}
              />
              <div className="inline-controls">
                <button
                  type="button"
                  className="action-button primary-button"
                  disabled={!cssImportText.trim()}
                  onClick={() => handleApplyCssImport(cssImportText)}
                >
                  Apply CSS tokens
                </button>
                <button
                  type="button"
                  className="action-button secondary"
                  onClick={() => setCssImportOpen(false)}
                >
                  Close
                </button>
              </div>
            </div>
          )}

          <div className="ts-toolbar">
            <div className="ts-toolbar-row">
              {view === "studio" && palettes.length > 0 && (
                <div className="ts-toolbar-group">
                  <label htmlFor="ts-load-saved">Load saved palette</label>
                  <select
                    id="ts-load-saved"
                    className="form-input ts-preset-select"
                    defaultValue=""
                    onChange={(e) => {
                      const found = palettes.find(
                        (p) => p.name === e.target.value,
                      );
                      if (found) {
                        launchStudio(found);
                        e.target.value = "";
                      }
                    }}
                  >
                    <option value="">Choose saved…</option>
                    {palettes.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="ts-toolbar-group">
                <label htmlFor="ts-preset-select">Starter preset</label>
                <select
                  id="ts-preset-select"
                  className="form-input ts-preset-select"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      handleApplyPreset(e.target.value);
                      e.target.value = "";
                    }
                  }}
                >
                  <option value="">Choose a preset…</option>
                  {PRESET_GROUPS.map((group) => (
                    <optgroup label={group} key={group}>
                      {THEME_PRESETS.filter((p) => p.group === group).map(
                        (p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                            {p.dualMode ? " (Dark + Light)" : ""}
                          </option>
                        ),
                      )}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div className="ts-toolbar-group">
                <label htmlFor="ts-accent-gen-color">
                  Generate from accent
                </label>
                <div className="ts-accent-gen">
                  <input
                    id="ts-accent-gen-color"
                    type="color"
                    aria-label="Generator accent color"
                    value={accentGenColor}
                    onChange={(e) => setAccentGenColor(e.target.value)}
                  />
                  {!draft.dualMode && (
                    <select
                      className="form-input"
                      aria-label="Generator base mode"
                      value={accentGenMode}
                      onChange={(e) => setAccentGenMode(e.target.value)}
                    >
                      <option value="dark">Dark</option>
                      <option value="light">Light</option>
                    </select>
                  )}
                  <select
                    className="form-input"
                    aria-label="Generator tint strength"
                    value={accentGenTint}
                    onChange={(e) => setAccentGenTint(e.target.value)}
                  >
                    <option value="neutral">Neutral</option>
                    <option value="tinted">Tinted</option>
                    <option value="vibrant">Vibrant</option>
                  </select>
                  <button
                    type="button"
                    className="action-button secondary"
                    onClick={handleGenerateFromAccent}
                  >
                    <Sparkles size={14} aria-hidden="true" />
                    Generate
                  </button>
                </div>
              </div>
            </div>

            <div className="ts-mode-bar">
              <ToggleSwitch
                id="ts-dual-mode"
                checked={Boolean(draft.dualMode)}
                label="Dual-mode theme (separate Dark and Light palettes)"
                onChange={handleToggleDualMode}
              />
              {draft.dualMode && (
                <div
                  className="ts-segmented"
                  role="group"
                  aria-label="Editing mode"
                >
                  <button
                    type="button"
                    className={editMode === "dark" ? "active" : ""}
                    aria-pressed={editMode === "dark"}
                    onClick={() => setEditMode("dark")}
                  >
                    <Moon size={13} aria-hidden="true" /> Dark
                  </button>
                  <button
                    type="button"
                    className={editMode === "light" ? "active" : ""}
                    aria-pressed={editMode === "light"}
                    onClick={() => setEditMode("light")}
                  >
                    <Sun size={13} aria-hidden="true" /> Light
                  </button>
                </div>
              )}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(() => {
                savePalette(draft);
                setLivePreview(false);
                setNotice("Palette saved and applied in this browser.");
                if (view === "full") setInlineOpen(false);
              });
            }}
          >
            <div className="ts-meta-grid">
              <div className="form-group">
                <label className="form-label" htmlFor="palette-name">
                  Palette name
                </label>
                <input
                  id="palette-name"
                  className="form-input"
                  required
                  maxLength={60}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
                <small className="form-help-text">
                  Saving an existing name updates that palette.
                </small>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="palette-description">
                  Description (optional)
                </label>
                <input
                  id="palette-description"
                  className="form-input"
                  maxLength={160}
                  value={draft.description || ""}
                  placeholder="e.g. Soft purple with warm highlights"
                  onChange={(event) =>
                    setDraft({ ...draft, description: event.target.value })
                  }
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="palette-author">
                  Author (optional)
                </label>
                <input
                  id="palette-author"
                  className="form-input"
                  maxLength={60}
                  value={draft.author || ""}
                  placeholder="e.g. Your name or handle"
                  onChange={(event) =>
                    setDraft({ ...draft, author: event.target.value })
                  }
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="palette-version">
                  Version (optional)
                </label>
                <input
                  id="palette-version"
                  className="form-input"
                  maxLength={32}
                  value={draft.version || ""}
                  placeholder="e.g. 1.0.0"
                  onChange={(event) =>
                    setDraft({ ...draft, version: event.target.value })
                  }
                />
                <small className="form-help-text">
                  Saved in the CSS header comment on export and upload.
                </small>
              </div>
            </div>

            <div
              className="ts-tabs"
              role="tablist"
              aria-label="Theme Studio sections"
            >
              {STUDIO_TABS.map((tab) => {
                const customCount =
                  tab.id === "surfaces" ||
                  tab.id === "status" ||
                  tab.id === "console"
                    ? countSectionOverrides(tab.id)
                    : tab.id === "advanced" && draft.customCss?.trim()
                      ? 1
                      : 0;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    className={`ts-tab ${activeTab === tab.id ? "active" : ""}`}
                    onClick={() => setActiveTab(tab.id)}
                  >
                    {tab.id === "advanced" && (
                      <Code2 size={13} aria-hidden="true" />
                    )}
                    {tab.label}
                    {customCount > 0 && (
                      <span className="ts-tab-badge">{customCount}</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="ts-studio-grid">
              <div>
                {activeTab === "core" && (
                  <>
                    <div className="ts-color-grid">
                      {Object.entries(PALETTE_FIELDS).map(([key, label]) => (
                        <ColorHexField
                          key={key}
                          id={`palette-${key}`}
                          label={label}
                          value={activeCore[key]}
                          onChange={(hex) => updateActiveCore({ [key]: hex })}
                        />
                      ))}
                    </div>

                    <div className="ts-contrast-panel">
                      <div className="ts-contrast-head">
                        <h3>WCAG Contrast</h3>
                        {lowContrast && (
                          <button
                            type="button"
                            className="action-button secondary"
                            onClick={handleAutoFixAll}
                          >
                            <Wand2 size={13} aria-hidden="true" />
                            Fix all
                          </button>
                        )}
                      </div>
                      <div className="ts-contrast-list">
                        {contrastChecks.map((check) => (
                          <div className="ts-contrast-row" key={check.id}>
                            <span className="ts-contrast-pair">
                              <span
                                className="ts-contrast-swatch"
                                style={{
                                  background: check.bg,
                                  color: check.fg,
                                }}
                                aria-hidden="true"
                              >
                                Aa
                              </span>
                              <span>{check.label}</span>
                            </span>
                            <span className="ts-contrast-meta">
                              <span>{check.ratio.toFixed(1)}:1</span>
                              <span
                                className={`ts-contrast-badge ${check.rating.toLowerCase()}`}
                              >
                                {check.rating}
                              </span>
                              {!check.passes && (
                                <button
                                  type="button"
                                  className="ts-reset-link"
                                  onClick={() => handleAutoFixPair(check.id)}
                                >
                                  Auto-fix
                                </button>
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {activeTab === "surfaces" && renderOverrideSection("surfaces")}
                {activeTab === "status" && renderOverrideSection("status")}
                {activeTab === "console" && renderOverrideSection("console")}

                {activeTab === "style" && (
                  <>
                    <div className="form-group">
                      <span className="form-label">Corner roundness</span>
                      <div
                        className="ts-preset-cards"
                        role="group"
                        aria-label="Corner roundness"
                      >
                        {Object.entries(RADIUS_PRESETS).map(([key, preset]) => {
                          const selected = (draft.radius || "balanced") === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              className={`ts-choice-card ${selected ? "selected" : ""}`}
                              aria-pressed={selected}
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  radius: key === "balanced" ? undefined : key,
                                })
                              }
                            >
                              <span
                                className="ts-radius-demo"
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
                        className="ts-preset-cards"
                        role="group"
                        aria-label="Interface font"
                      >
                        {Object.entries(FONT_PRESETS).map(([key, preset]) => {
                          const selected = (draft.font || "system") === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              className={`ts-choice-card ${selected ? "selected" : ""}`}
                              aria-pressed={selected}
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  font: key === "system" ? undefined : key,
                                })
                              }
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
                  </>
                )}

                {activeTab === "advanced" && (
                  <div className="ts-advanced-panel">
                    <p className="form-help-text">
                      Add custom CSS rules, gradients, or{" "}
                      <code>@keyframes</code> animations (like animated borders
                      or rainbow trims). Rules are applied to personal palettes
                      and automatically scoped when exported or uploaded as a
                      server theme. Turn on <strong>Live preview</strong> to see
                      custom CSS effects live across BSM.
                    </p>
                    <div className="ts-snippet-list">
                      {CUSTOM_CSS_SNIPPETS.map((snippet) => (
                        <button
                          key={snippet.id}
                          type="button"
                          className="ts-choice-card"
                          onClick={() => handleAppendSnippet(snippet.css)}
                        >
                          <strong>+ {snippet.label}</strong>
                          <small>{snippet.description}</small>
                        </button>
                      ))}
                    </div>
                    <div className="form-group">
                      <div className="ts-color-field-head">
                        <label
                          className="form-label"
                          htmlFor="palette-custom-css"
                        >
                          Custom CSS rules (optional)
                        </label>
                        {draft.customCss && (
                          <button
                            type="button"
                            className="ts-reset-link"
                            onClick={() =>
                              setDraft({ ...draft, customCss: undefined })
                            }
                          >
                            Clear CSS
                          </button>
                        )}
                      </div>
                      <textarea
                        id="palette-custom-css"
                        className="form-input ts-css-editor"
                        rows={10}
                        spellCheck={false}
                        placeholder=":root[data-theme] .server-card { ... }"
                        value={draft.customCss || ""}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            customCss: e.target.value || undefined,
                          })
                        }
                      />
                      <small className="form-help-text">
                        External <code>@import</code> and{" "}
                        <code>http/https</code> URLs are blocked to keep BSM
                        self-contained.
                      </small>
                    </div>
                  </div>
                )}

                {lowContrast && (
                  <p className="message message-warning">
                    Some text colors are below the recommended 4.5:1 contrast
                    ratio. Adjust them or use Auto-fix before sharing this
                    palette.
                  </p>
                )}
              </div>

              <ThemeStudioPreview
                core={activeCore}
                overrides={activeOverrides}
                radius={draft.radius || "balanced"}
                font={draft.font || "system"}
                modeLabel={
                  draft.dualMode
                    ? editMode === "light"
                      ? "Light mode"
                      : "Dark mode"
                    : undefined
                }
              />
            </div>

            <div className="form-actions">
              <button className="action-button primary-button" type="submit">
                Save and apply palette
              </button>
              <button
                className="action-button secondary"
                type="button"
                onClick={() =>
                  run(() =>
                    download(
                      "bedrock-palette.json",
                      exportPaletteJson(draft),
                      "application/json",
                    ),
                  )
                }
              >
                Export palette
              </button>
              <button
                className="action-button secondary"
                type="button"
                onClick={() =>
                  run(() => {
                    const themeName = paletteThemeName(draft.name);
                    download(
                      `${themeName}.css`,
                      paletteCss(draft, { themeName }),
                      "text/css",
                    );
                  })
                }
              >
                Export CSS theme
              </button>
              {canUploadTheme && (
                <button
                  className="action-button secondary"
                  type="button"
                  disabled={uploadTheme.isPending}
                  onClick={handleUploadToServer}
                >
                  <Upload size={15} aria-hidden="true" />{" "}
                  {uploadTheme.isPending ? "Uploading…" : "Upload to server"}
                </button>
              )}
              {view === "full" && (
                <button
                  className="action-button secondary"
                  type="button"
                  onClick={() => {
                    setLivePreview(false);
                    setInlineOpen(false);
                  }}
                >
                  Close studio
                </button>
              )}
            </div>
          </form>
        </section>
      )}

      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        aria-label="Import palette JSON"
        hidden
        onChange={importPalette}
      />
      <input
        ref={cssFileRef}
        type="file"
        accept=".css,text/css"
        aria-label="Import CSS theme file"
        hidden
        onChange={handleCssFileChange}
      />
    </div>
  );
}
