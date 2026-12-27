import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Check, Eye, Moon, Sun, Wand2, X } from "lucide-react";
import { useTheme } from "../contexts/ThemeContext";
import { useToast } from "../contexts/ToastContext";

export default function ThemePreviewBanner() {
  const { studioState, setStudioPreviewActive, setStudioPreviewMode } =
    useTheme() || {};
  const { addToast } = useToast() || {};
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  if (!studioState?.previewActive) return null;

  const isOnStudio =
    pathname === "/frontend-settings" &&
    new URLSearchParams(search).get("tab") === "studio";
  const draftName = studioState.draft?.name?.trim() || "Untitled theme";

  const handleSaveInStudio = () => {
    const focusNameField = () => {
      const input = document.getElementById("palette-name");
      if (input) {
        input.scrollIntoView({ behavior: "smooth", block: "center" });
        input.focus();
      }
    };

    if (!isOnStudio) {
      navigate("/frontend-settings?tab=studio");
      window.setTimeout(focusNameField, 120);
    } else {
      focusNameField();
    }

    addToast?.(
      "Review the palette name, description, and metadata in Theme Studio, then click Save and apply palette.",
      "info",
    );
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
          onClick={handleSaveInStudio}
        >
          <Check size={14} aria-hidden="true" />
          Save in Studio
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
