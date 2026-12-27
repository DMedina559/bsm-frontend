import React from "react";

export default function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
  className = "",
}) {
  return (
    <div
      className={`ui-empty-state${compact ? " ui-empty-state-compact" : ""}${className ? ` ${className}` : ""}`}
    >
      {icon && (
        <div className="ui-empty-state-icon" aria-hidden="true">
          {icon}
        </div>
      )}
      {title && <h3 className="ui-empty-state-title">{title}</h3>}
      {description && (
        <p className="ui-empty-state-description">{description}</p>
      )}
      {action && <div className="ui-empty-state-action">{action}</div>}
    </div>
  );
}
