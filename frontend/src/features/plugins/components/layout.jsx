import React, { useEffect, useId, useRef, useState } from "react";
import Modal from "../../../components/Modal";
import { PluginIcon } from "./icons";

const MAX_GRID_COLUMNS = 24;
const SAFE_CSS_LENGTH_RE = /^\d+(?:\.\d+)?(?:px|rem|em|%|vw|vh|ch|fr)$/;

function safeText(value) {
  if (
    value == null ||
    typeof value === "string" ||
    typeof value === "number" ||
    React.isValidElement(value)
  ) {
    return value;
  }
  if (typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function sanitizeDomToken(raw, fallback) {
  const cleaned = String(raw ?? "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned || fallback;
}

export const layoutComponents = {
  Container: ({ id, children, className = "" }) => (
    <div id={id} className={`container plugin-container ${className}`.trim()}>
      {children}
    </div>
  ),
  Card: ({ title, subtitle, icon, children, className = "" }) => (
    <section className={`plugin-card server-card ${className}`.trim()}>
      {(title || subtitle || icon) && (
        <div className="plugin-card-header server-card-header">
          <div className="plugin-card-heading">
            {icon && <PluginIcon name={icon} size={18} />}
            <div>
              {title && <h3>{safeText(title)}</h3>}
              {subtitle && (
                <p className="plugin-card-subtitle">{safeText(subtitle)}</p>
              )}
            </div>
          </div>
        </div>
      )}
      <div className="plugin-card-body server-card-body">{children}</div>
    </section>
  ),
  Row: ({ children, gap = "12px", align, justify, className = "" }) => (
    <div
      className={`plugin-row ${className}`.trim()}
      style={{
        gap,
        alignItems: align,
        justifyContent: justify,
      }}
    >
      {children}
    </div>
  ),
  Column: ({ children, gap = "12px", className = "", flex = 1 }) => (
    <div
      className={`plugin-column ${className}`.trim()}
      style={{
        gap,
        flex,
      }}
    >
      {children}
    </div>
  ),
  Grid: ({
    children,
    columns,
    minColumnWidth = "240px",
    gap = "16px",
    className = "",
  }) => {
    const colCount = typeof columns === "boolean" ? NaN : Number(columns);
    const safeMinWidth =
      typeof minColumnWidth === "string" &&
      SAFE_CSS_LENGTH_RE.test(minColumnWidth.trim())
        ? minColumnWidth.trim()
        : "240px";
    const gridTemplateColumns =
      Number.isSafeInteger(colCount) && colCount > 0
        ? `repeat(${Math.min(colCount, MAX_GRID_COLUMNS)}, minmax(0, 1fr))`
        : `repeat(auto-fit, minmax(min(100%, ${safeMinWidth}), 1fr))`;
    return (
      <div
        className={`plugin-grid ${className}`.trim()}
        style={{ gap, gridTemplateColumns }}
      >
        {children}
      </div>
    );
  },
  Divider: ({ className = "" }) => (
    <hr className={`divider ${className}`.trim()} />
  ),
  Accordion: function PluginAccordion({
    title,
    children,
    defaultOpen = false,
    className = "",
  }) {
    const accordionId = useId();
    const [isOpen, setIsOpen] = useState(Boolean(defaultOpen));
    const displayTitle =
      title !== undefined && title !== null && String(title).trim() !== ""
        ? safeText(title)
        : "Section";
    return (
      <div className={`accordion ${className}`.trim()}>
        <button
          id={`${accordionId}-trigger`}
          type="button"
          className="accordion-header"
          aria-expanded={isOpen}
          aria-controls={`${accordionId}-panel`}
          onClick={() => setIsOpen((open) => !open)}
        >
          <span>{displayTitle}</span>
          <PluginIcon name={isOpen ? "ChevronUp" : "ChevronDown"} size={16} />
        </button>
        {isOpen && (
          <div
            id={`${accordionId}-panel`}
            role="region"
            aria-labelledby={`${accordionId}-trigger`}
            className="accordion-body"
          >
            {children}
          </div>
        )}
      </div>
    );
  },
  Modal: ({ isOpen, onClose, title, children, className = "" }) => (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={safeText(title)}
      className={`plugin-native-modal ${className}`.trim()}
    >
      {children}
    </Modal>
  ),
  Tabs: function PluginTabs({
    children,
    activeTab,
    onTabChange,
    ariaLabel = "Section tabs",
    className = "",
  }) {
    const tabsId = useId();
    const tablistRef = useRef(null);
    const childArray = [children].flat(Infinity).filter(React.isValidElement);
    const seenIds = new Map();
    const tabEntries = childArray.map((child, index) => {
      const rawId =
        child.props.id !== undefined &&
        child.props.id !== null &&
        child.props.id !== ""
          ? child.props.id
          : index;
      const baseKey = String(rawId);
      const count = seenIds.get(baseKey) ?? 0;
      seenIds.set(baseKey, count + 1);
      const uniqueKey = count === 0 ? rawId : `${baseKey}__${count}`;
      const domSlug = sanitizeDomToken(uniqueKey, `tab-${index}`);
      return {
        child,
        id: uniqueKey,
        actionId: rawId,
        domSlug: `${domSlug}-${index}`,
        label: safeText(child.props.label) || `Tab ${index + 1}`,
      };
    });
    const firstTabId = tabEntries[0]?.id ?? 0;
    const [localActive, setLocalActive] = useState(
      activeTab !== undefined ? activeTab : firstTabId,
    );

    useEffect(() => {
      if (activeTab !== undefined) {
        setLocalActive(activeTab);
      }
    }, [activeTab]);

    const currentTabId = tabEntries.some((entry) => entry.id === localActive)
      ? localActive
      : firstTabId;

    const selectTab = (entry) => {
      setLocalActive(entry.id);
      if (typeof onTabChange === "function") onTabChange(entry.actionId);
    };

    const handleTabKeyDown = (event, currentIndex) => {
      if (!tabEntries.length) return;
      let nextIndex = null;
      if (event.key === "ArrowRight") {
        nextIndex = (currentIndex + 1) % tabEntries.length;
      } else if (event.key === "ArrowLeft") {
        nextIndex = (currentIndex - 1 + tabEntries.length) % tabEntries.length;
      } else if (event.key === "Home") {
        nextIndex = 0;
      } else if (event.key === "End") {
        nextIndex = tabEntries.length - 1;
      }
      if (nextIndex === null) return;
      event.preventDefault();
      const target = tabEntries[nextIndex];
      selectTab(target);
      const buttons = tablistRef.current?.querySelectorAll('[role="tab"]');
      buttons?.[nextIndex]?.focus();
    };

    return (
      <div className={`tabs-container plugin-tabs ${className}`.trim()}>
        <div
          ref={tablistRef}
          className="tabs tabs-header"
          role="tablist"
          aria-label={ariaLabel}
        >
          {tabEntries.map((entry, index) => {
            const isSelected = currentTabId === entry.id;
            return (
              <button
                key={entry.domSlug}
                id={`${tabsId}-tab-${entry.domSlug}`}
                className={`tab-button ${isSelected ? "active" : ""}`.trim()}
                onClick={() => selectTab(entry)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`${tabsId}-panel-${entry.domSlug}`}
                tabIndex={isSelected ? 0 : -1}
              >
                {entry.label}
              </button>
            );
          })}
        </div>
        <div className="tabs-content">
          {tabEntries.map((entry) => {
            if (currentTabId !== entry.id) return null;
            return (
              <div
                key={entry.domSlug}
                id={`${tabsId}-panel-${entry.domSlug}`}
                role="tabpanel"
                aria-labelledby={`${tabsId}-tab-${entry.domSlug}`}
                tabIndex={0}
                className="plugin-tab-panel"
              >
                {entry.child}
              </div>
            );
          })}
        </div>
      </div>
    );
  },
  Tab: ({ children, className = "" }) => (
    <div className={`tab-panel ${className}`.trim()}>{children}</div>
  ),
};
