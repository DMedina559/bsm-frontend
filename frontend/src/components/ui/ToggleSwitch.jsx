import React from "react";

export default function ToggleSwitch({
  id,
  checked,
  onChange,
  label,
  stateLabel,
  disabled = false,
  ariaDescribedBy,
  ariaLabel,
  className = "",
}) {
  const input = (
    <span className="switch">
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={Boolean(checked)}
        disabled={disabled}
        aria-checked={Boolean(checked)}
        aria-describedby={ariaDescribedBy}
        aria-label={ariaLabel}
        onChange={(event) => onChange(event.target.checked, event)}
      />
      <span className="slider round" aria-hidden="true" />
    </span>
  );

  if (label) {
    return (
      <label
        className={`ui-toggle-switch${disabled ? " is-disabled" : ""}${className ? ` ${className}` : ""}`}
        htmlFor={id}
      >
        {input}
        <span className="ui-toggle-switch-label">{label}</span>
        {stateLabel && (
          <span className="ui-toggle-switch-state">{stateLabel}</span>
        )}
      </label>
    );
  }

  return (
    <div
      className={`switch-wrapper ui-toggle-switch-row${disabled ? " is-disabled" : ""}${className ? ` ${className}` : ""}`}
    >
      {input}
      {stateLabel && <span className="switch-label-text">{stateLabel}</span>}
    </div>
  );
}
