import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Check, Eye, Moon, Sun, Wand2, X } from "lucide-react";
import { useTheme } from "../contexts/ThemeContext";
import { useToast } from "../contexts/ToastContext";

export default function ThemePreviewBanner() {
  const {
    studioState,
    savePalette,
    setStudioPreviewActive,
    setStudioPreviewMode,
  } = useTheme() || {};
  const { addToast } = useToast() || {};
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  if (!studioState?.previewActive) return null;

  const isOnStudio =
    pathname === "/frontend-settings" &&
    new URLSearchParams(search).get("tab") === "studio";
  const draftName = studioState.draft?.name?.trim() || "Untitled theme";

  const handleSave = () => {
    try {
      savePalette?.({
        ...studioState.draft,
        name: draftName,
      });
      setStudioPreviewActive?.(false);
      addToast?.(`Saved and applied "${draftName}".`, "success");
    } catch (error) {
      addToast?.(
        error.message || "Enter a valid palette name in Theme Studio to save.",
        "error",
      );
      if (!isOnStudio) {
        navigate("/frontend-settings?tab=studio");
      }
    }
  };

  return (
    <div
      className="ts-live-banner"
      role="region"
      aria-label="Theme Studio live preview"
    >
      <span className="ts-live-banner-label">
        <Eye size={15} aria-hidden="true" />
        <span>
          Live previewing <strong>{draftName}</strong>
        </span>
      </span>

      <div className="ts-live-banner-actions">
        {studioState.draft?.dualMode && (
          <div className="ts-segmented" role="group" aria-label="Preview mode">
            <button
              type="button"
              className={studioState.previewMode === "dark" ? "active" : ""}
              aria-pressed={studioState.previewMode === "dark"}
              onClick={() => setStudioPreviewMode?.("dark")}
            >
              <Moon size={12} aria-hidden="true" /> Dark
            </button>
            <button
              type="button"
              className={studioState.previewMode === "light" ? "active" : ""}
              aria-pressed={studioState.previewMode === "light"}
              onClick={() => setStudioPreviewMode?.("light")}
            >
              <Sun size={12} aria-hidden="true" /> Light
            </button>
          </div>
        )}

        {!isOnStudio && (
          <button
            type="button"
            className="action-button secondary"
            onClick={() => navigate("/frontend-settings?tab=studio")}
          >
            <Wand2 size={14} aria-hidden="true" />
            Back to Studio
          </button>
        )}

        <button
          type="button"
          className="action-button primary-button"
          onClick={handleSave}
        >
          <Check size={14} aria-hidden="true" />
          Save &amp; apply
        </button>

        <button
          type="button"
          className="action-button secondary"
          onClick={() => setStudioPreviewActive?.(false)}
          aria-label="Exit live preview"
        >
          <X size={14} aria-hidden="true" />
          Exit preview
        </button>
      </div>
    </div>
  );
}
