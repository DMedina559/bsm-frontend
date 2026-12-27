import { callOperation, resolveOperationUrl } from "../api/operations";
import { useResourceMutation } from "../app/resourceQueries";
import { queryKeys } from "../app/queryKeys";
import { getBackendIdentity } from "../app/backendIdentity";
import { usePreference } from "../app/usePreference";
import React, {
  createContext,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useState,
} from "react";
import { useAuth } from "./AuthContext";
import { resolveApiUrl } from "../api/transport";
import { resolveAppAssetUrl } from "../utils/basePath";
import {
  DEFAULT_APPEARANCE,
  BUILT_IN_THEMES,
  normalizeAppearance,
  resolveMode,
  themeStylesheetUrl,
} from "../utils/theme";

import {
  DEFAULT_PALETTE,
  validatePalette,
  paletteCss,
} from "../utils/palettes";
import { FONT_PRESETS, RADIUS_PRESETS } from "../utils/themeColors";

const ThemeContext = createContext();
export const useTheme = () => use(ThemeContext);

export const ThemeProvider = ({ children }) => {
  const { user, updateAccount, sessionGeneration } = useAuth();
  const [backendVersion, setBackendVersion] = useState(0);
  useEffect(() => {
    const refresh = () => setBackendVersion((v) => v + 1);
    window.addEventListener("bsm:connection-changed", refresh);
    window.addEventListener("bsm:instances-changed", refresh);
    return () => {
      window.removeEventListener("bsm:connection-changed", refresh);
      window.removeEventListener("bsm:instances-changed", refresh);
    };
  }, []);
  const backendIdentity = useMemo(
    () => getBackendIdentity(),
    // Recompute when connection or session generation changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [backendVersion, sessionGeneration],
  );
  const theme = user?.theme || "default";
  const themeWrite = useResourceMutation(
    async (newTheme, { session, assertCurrent }) => {
      await callOperation("update_account_theme", {
        body: { theme: newTheme },
        session,
      });
      assertCurrent();
      await updateAccount({ theme: newTheme });
    },
    [queryKeys.account()],
  );
  const [paletteState, setPaletteState] = usePreference("palettes", {
    palettes: [],
    active: null,
  });
  const [storedAppearance, setAppearance] = usePreference(
    "appearance",
    DEFAULT_APPEARANCE,
  );
  const appearance = useMemo(
    () => normalizeAppearance(storedAppearance),
    [storedAppearance],
  );
  const [systemReducedMotion, setSystemReducedMotion] = useState(
    () =>
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  );
  const reducedMotion =
    appearance.reducedMotion === "reduce" ||
    (appearance.reducedMotion === "system" && systemReducedMotion);
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true,
  );
  const [themeError, setThemeError] = useState(null);
  const [themeSaving, setThemeSaving] = useState(false);
  const [studioState, setStudioState] = useState(() => ({
    draft: { ...DEFAULT_PALETTE, name: "" },
    previewActive: false,
    previewMode: "dark",
    sourceServerTheme: null,
    importWarnings: [],
  }));
  const savingRef = useRef(false);
  const mode = resolveMode(theme, appearance.mode, systemDark);

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!media) return;
    const change = (event) => setSystemDark(event.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const change = (event) => setSystemReducedMotion(event.matches);
    media?.addEventListener("change", change);
    return () => media?.removeEventListener("change", change);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.reducedMotion = String(reducedMotion);
    return () => {
      delete root.dataset.reducedMotion;
    };
  }, [reducedMotion]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.mode = mode;
    document.documentElement.dataset.density = appearance.density;
    document.documentElement.style.colorScheme = mode;
  }, [theme, mode, appearance.density]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.panorama = String(appearance.panorama);
    root.dataset.panoramaMotion =
      appearance.panoramaAttachment === "parallax"
        ? "none"
        : appearance.panoramaMotion;
    root.style.setProperty(
      "--bsm-panorama-size",
      appearance.panoramaSize === "custom"
        ? `${appearance.panoramaScale}% auto`
        : appearance.panoramaSize,
    );
    root.style.setProperty(
      "--bsm-panorama-position",
      appearance.panoramaPosition,
    );
    root.style.setProperty("--bsm-panorama-repeat", appearance.panoramaRepeat);
    root.style.setProperty(
      "--bsm-panorama-attachment",
      reducedMotion
        ? "scroll"
        : appearance.panoramaAttachment === "parallax"
          ? "fixed"
          : appearance.panoramaAttachment,
    );
    root.style.setProperty(
      "--bsm-panorama-duration",
      `${appearance.panoramaDuration}s`,
    );
    root.style.setProperty(
      "--bsm-panorama-overlay",
      `${100 - appearance.panoramaVisibility}%`,
    );
    if (appearance.panorama) {
      root.style.setProperty(
        "--bsm-panorama-image",
        `url(${JSON.stringify(resolveApiUrl(resolveOperationUrl("get_panorama")))})`,
      );
    } else root.style.removeProperty("--bsm-panorama-image");
    return () => {
      delete root.dataset.panorama;
      delete root.dataset.panoramaMotion;
      for (const name of [
        "size",
        "position",
        "repeat",
        "attachment",
        "duration",
      ])
        root.style.removeProperty(`--bsm-panorama-${name}`);
      root.style.removeProperty("--bsm-panorama-overlay");
      root.style.removeProperty("--bsm-panorama-image");
    };
  }, [appearance, reducedMotion, backendIdentity]);

  useEffect(() => {
    if (
      !appearance.panorama ||
      reducedMotion ||
      appearance.panoramaAttachment !== "parallax"
    )
      return;
    const root = document.documentElement;
    let frame = null;
    let scrollTop = window.scrollY;
    const paint = () => {
      frame = null;
      const positions = {
        center: ["50%", "50%"],
        top: ["50%", "0%"],
        bottom: ["50%", "100%"],
        left: ["0%", "50%"],
        right: ["100%", "50%"],
      };
      const [x, y] = positions[appearance.panoramaPosition];
      const offset = Math.min(
        120,
        (Math.max(0, scrollTop) * appearance.panoramaScrollStrength) / 100,
      );
      root.style.setProperty(
        "--bsm-panorama-position",
        `${x} calc(${y} + ${offset}px)`,
      );
    };
    const scroll = (event) => {
      if (event.target === document || event.target === window)
        scrollTop = window.scrollY;
      else if (
        event.target instanceof Element &&
        event.target.closest(".main-content")
      )
        scrollTop = event.target.scrollTop;
      else return;
      if (frame === null) frame = window.requestAnimationFrame(paint);
    };
    paint();
    window.addEventListener("scroll", scroll, { capture: true, passive: true });
    return () => {
      window.removeEventListener("scroll", scroll, true);
      if (frame !== null) window.cancelAnimationFrame(frame);
      if (root.dataset.panorama === "true") {
        root.style.setProperty(
          "--bsm-panorama-position",
          appearance.panoramaPosition,
        );
      } else {
        root.style.removeProperty("--bsm-panorama-position");
      }
    };
  }, [appearance, reducedMotion]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty(
      "--bsm-sidebar-opacity",
      `${100 - appearance.sidebarTransparency}%`,
    );
    return () => root.style.removeProperty("--bsm-sidebar-opacity");
  }, [appearance.sidebarTransparency]);

  useEffect(() => {
    const root = document.documentElement;
    const radiusPreset = RADIUS_PRESETS[appearance.radius];
    if (radiusPreset && appearance.radius !== "balanced") {
      root.style.setProperty("--bsm-radius-sm", radiusPreset.tokens.sm);
      root.style.setProperty("--bsm-radius-md", radiusPreset.tokens.md);
      root.style.setProperty("--bsm-radius-lg", radiusPreset.tokens.lg);
      root.style.setProperty("--bsm-radius-xl", radiusPreset.tokens.xl);
    } else {
      root.style.removeProperty("--bsm-radius-sm");
      root.style.removeProperty("--bsm-radius-md");
      root.style.removeProperty("--bsm-radius-lg");
      root.style.removeProperty("--bsm-radius-xl");
    }
    const fontPreset = FONT_PRESETS[appearance.font];
    if (fontPreset && appearance.font !== "system") {
      root.style.setProperty("--bsm-font", fontPreset.value);
    } else {
      root.style.removeProperty("--bsm-font");
    }
    return () => {
      root.style.removeProperty("--bsm-radius-sm");
      root.style.removeProperty("--bsm-radius-md");
      root.style.removeProperty("--bsm-radius-lg");
      root.style.removeProperty("--bsm-radius-xl");
      root.style.removeProperty("--bsm-font");
    };
  }, [appearance.radius, appearance.font]);

  useEffect(() => {
    let link = document.getElementById("theme-stylesheet");
    if (!link) {
      link = document.createElement("link");
      link.id = "theme-stylesheet";
      link.rel = "stylesheet";
      document.head.appendChild(link);
    }
    setThemeError(null);
    link.onload = () => setThemeError(null);
    link.onerror = () =>
      setThemeError(
        `The ${theme} stylesheet could not be loaded. Base styling is in use.`,
      );
    try {
      const stylesheet = themeStylesheetUrl(theme, "./", __THEME_REVISION__);
      link.href = BUILT_IN_THEMES.includes(theme)
        ? resolveAppAssetUrl(stylesheet)
        : resolveApiUrl(stylesheet);
    } catch {
      link.removeAttribute("href");
      setThemeError("The theme URL was rejected. Base styling is in use.");
    }
    return () => {
      link.onload = null;
      link.onerror = null;
    };
  }, [theme, backendIdentity]);

  useEffect(() => {
    const style = document.createElement("style");
    style.id = "personal-palette";
    const active = paletteState.palettes.find(
      (p) => p.name === paletteState.active,
    );
    style.textContent = active ? paletteCss(active) : "";
    document.head.appendChild(style);
    return () => style.remove();
  }, [paletteState, theme]);

  useEffect(() => {
    if (!studioState.previewActive || !studioState.draft) return undefined;
    const style = document.createElement("style");
    style.id = "theme-studio-preview";
    try {
      const previewPalette = {
        ...studioState.draft,
        name: studioState.draft.name?.trim() || "Live preview",
      };
      style.textContent = paletteCss(previewPalette);
    } catch {
      style.textContent = "";
    }
    document.head.appendChild(style);

    const root = document.documentElement;
    if (studioState.draft.dualMode) {
      root.dataset.mode = studioState.previewMode;
      root.style.colorScheme = studioState.previewMode;
    }

    return () => {
      style.remove();
      if (studioState.draft.dualMode) {
        root.dataset.mode = mode;
        root.style.colorScheme = mode;
      }
    };
  }, [
    studioState.previewActive,
    studioState.draft,
    studioState.previewMode,
    mode,
    paletteState,
    theme,
  ]);

  const setStudioDraft = useCallback((updater) => {
    setStudioState((prev) => ({
      ...prev,
      draft: typeof updater === "function" ? updater(prev.draft) : updater,
    }));
  }, []);

  const openInStudio = useCallback(
    (palette, { sourceServerTheme = null, warnings = [] } = {}) => {
      setStudioState((prev) => ({
        ...prev,
        draft: palette,
        sourceServerTheme,
        importWarnings: warnings,
        previewMode: "dark",
      }));
    },
    [],
  );

  const setStudioPreviewActive = useCallback((active) => {
    setStudioState((prev) => ({
      ...prev,
      previewActive:
        typeof active === "function"
          ? active(prev.previewActive)
          : Boolean(active),
    }));
  }, []);

  const setStudioPreviewMode = useCallback((nextMode) => {
    setStudioState((prev) => ({
      ...prev,
      previewMode: nextMode === "light" ? "light" : "dark",
    }));
  }, []);

  const setStudioImportWarnings = useCallback((warnings) => {
    setStudioState((prev) => ({
      ...prev,
      importWarnings: Array.isArray(warnings) ? warnings : [],
    }));
  }, []);
  const storePalettes = useCallback(
    (next) => {
      if (!setPaletteState(next))
        throw new Error("This browser could not save your palette.");
    },
    [setPaletteState],
  );
  const savePalette = useCallback(
    (value) => {
      const palette = validatePalette(value);
      const others = paletteState.palettes.filter(
        (p) => p.name !== palette.name,
      );
      if (others.length >= 30)
        throw new Error("Remove a palette before adding another (maximum 30).");
      storePalettes({ palettes: [...others, palette], active: palette.name });
    },
    [paletteState.palettes, storePalettes],
  );
  const selectPalette = useCallback(
    (name) => storePalettes({ ...paletteState, active: name }),
    [paletteState, storePalettes],
  );
  const removePalette = useCallback(
    (name) =>
      storePalettes({
        palettes: paletteState.palettes.filter((p) => p.name !== name),
        active: paletteState.active === name ? null : paletteState.active,
      }),
    [paletteState, storePalettes],
  );

  const updateAppearance = useCallback(
    (patch) => {
      const next = normalizeAppearance({ ...appearance, ...patch });
      if (!setAppearance(next)) {
        setThemeError(
          "Appearance was applied, but this browser could not save it for your next visit.",
        );
      }
    },
    [appearance, setAppearance],
  );

  const themeMutateRef = useRef(themeWrite.mutateAsync);
  const selectPaletteRef = useRef(selectPalette);
  useLayoutEffect(() => {
    themeMutateRef.current = themeWrite.mutateAsync;
    selectPaletteRef.current = selectPalette;
  }, [themeWrite.mutateAsync, selectPalette]);

  const changeTheme = useCallback(async (newTheme) => {
    if (savingRef.current) return false;
    savingRef.current = true;
    setThemeSaving(true);
    setThemeError(null);
    try {
      await themeMutateRef.current(newTheme);
      selectPaletteRef.current(null);

      return true;
    } catch (error) {
      setThemeError(error.message || "Theme preference could not be saved.");
      throw error;
    } finally {
      savingRef.current = false;
      setThemeSaving(false);
    }
  }, []);

  const resetAppearance = useCallback(async () => {
    if (!(await changeTheme("default"))) return false;
    updateAppearance(DEFAULT_APPEARANCE);
    return true;
  }, [changeTheme, updateAppearance]);

  const value = useMemo(
    () => ({
      palettes: paletteState.palettes,
      activePalette: paletteState.active,
      savePalette,
      selectPalette,
      removePalette,
      theme,
      changeTheme,
      themeSaving,
      themeError,
      appearance,
      reducedMotion,
      mode,
      updateAppearance,
      resetAppearance,
      studioState,
      setStudioDraft,
      openInStudio,
      setStudioPreviewActive,
      setStudioPreviewMode,
      setStudioImportWarnings,
    }),
    [
      paletteState.palettes,
      paletteState.active,
      savePalette,
      selectPalette,
      removePalette,
      theme,
      changeTheme,
      themeSaving,
      themeError,
      appearance,
      reducedMotion,
      mode,
      updateAppearance,
      resetAppearance,
      studioState,
      setStudioDraft,
      openInStudio,
      setStudioPreviewActive,
      setStudioPreviewMode,
      setStudioImportWarnings,
    ],
  );

  return <ThemeContext value={value}>{children}</ThemeContext>;
};
