import React from "react";

export default function PageHeader({
  title,
  description,
  serverName,
  eyebrow,
  actions,
  className = "",
}) {
  return (
    <header className={`page-header${className ? ` ${className}` : ""}`}>
      <div className="page-header-main">
        {eyebrow && <p className="page-header-eyebrow">{eyebrow}</p>}
        <div className="page-header-title-row">
          <h1 className="page-header-title">{title}</h1>
          {serverName !== undefined && (
            <span className="workspace-server">
              {serverName || "No server selected"}
            </span>
          )}
        </div>
        {description && (
          <p className="page-header-description">{description}</p>
        )}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </header>
  );
}
