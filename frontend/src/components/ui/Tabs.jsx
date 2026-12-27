import React, { useRef } from "react";

export function Tabs({
  tabs,
  activeTab,
  onChange,
  ariaLabel,
  idPrefix = "ui-tabs",
  size = "default",
  className = "",
}) {
  const buttonListRef = useRef([]);

  const enabledIndices = tabs
    .map((tab, index) => (tab.disabled ? -1 : index))
    .filter((index) => index !== -1);

  const moveFocus = (targetIndex) => {
    const target = tabs[targetIndex];
    if (!target || target.disabled) return;
    onChange(target.id);
    buttonListRef.current[targetIndex]?.focus();
  };

  const handleKeyDown = (event, currentIndex) => {
    if (!enabledIndices.length) return;
    const pos = enabledIndices.indexOf(currentIndex);
    if (event.key === "ArrowRight") {
      event.preventDefault();
      const next = enabledIndices[(pos + 1) % enabledIndices.length];
      moveFocus(next);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      const prev =
        enabledIndices[
          (pos - 1 + enabledIndices.length) % enabledIndices.length
        ];
      moveFocus(prev);
    } else if (event.key === "Home") {
      event.preventDefault();
      moveFocus(enabledIndices[0]);
    } else if (event.key === "End") {
      event.preventDefault();
      moveFocus(enabledIndices[enabledIndices.length - 1]);
    }
  };

  return (
    <div
      className={`tabs ui-tabs${size === "compact" ? " ui-tabs-compact" : ""}${className ? ` ${className}` : ""}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      {tabs.map((tab, index) => {
        const isActive = tab.id === activeTab;
        const tabId = `${idPrefix}-tab-${tab.id}`;
        const panelId = `${idPrefix}-panel-${tab.id}`;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              buttonListRef.current[index] = el;
            }}
            id={tabId}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={panelId}
            tabIndex={isActive ? 0 : -1}
            disabled={tab.disabled}
            className={`tab-button${isActive ? " active" : ""}`}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            {tab.icon && (
              <span className="ui-tab-icon" aria-hidden="true">
                {tab.icon}
              </span>
            )}
            <span>{tab.label}</span>
            {tab.badge !== undefined && tab.badge !== null && (
              <span className="ui-tab-badge">{tab.badge}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({
  id,
  idPrefix = "ui-tabs",
  active,
  className = "",
  children,
}) {
  if (!active) return null;
  return (
    <div
      id={`${idPrefix}-panel-${id}`}
      role="tabpanel"
      aria-labelledby={`${idPrefix}-tab-${id}`}
      className={`tab-content${className ? ` ${className}` : ""}`}
    >
      {children}
    </div>
  );
}

export default Tabs;
