import React from "react";
import { RotateCcw, Save } from "lucide-react";

export default function StickySaveBar({
  dirty,
  saving = false,
  disabled = false,
  message = "You have unsaved changes",
  saveLabel = "Save Changes",
  discardLabel = "Discard",
  formId,
  onSave,
  onDiscard,
}) {
  if (!dirty) return null;
  return (
    <div
      className="ui-sticky-save-bar"
      role="region"
      aria-label="Unsaved changes actions"
    >
      <span className="ui-sticky-save-message" role="status">
        <span className="ui-sticky-save-dot" aria-hidden="true" />
        {message}
      </span>
      <div className="ui-sticky-save-actions">
        {onDiscard && (
          <button
            type="button"
            className="action-button secondary"
            onClick={onDiscard}
            disabled={saving}
          >
            <RotateCcw size={15} aria-hidden="true" />
            {discardLabel}
          </button>
        )}
        <button
          type={formId ? "submit" : "button"}
          form={formId}
          className="action-button primary-button"
          onClick={formId ? undefined : onSave}
          disabled={disabled || saving}
        >
          <Save size={15} aria-hidden="true" />
          {saving ? "Saving…" : saveLabel}
        </button>
      </div>
    </div>
  );
}
