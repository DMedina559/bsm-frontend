import React, { useEffect, useId, useRef, useState } from "react";
import Modal from "../../../components/Modal";
import { PluginIcon } from "./icons";

export const layoutComponents = {
  Container: ({ children, className = "" }) => (
    <div className={`container plugin-container ${className}`.trim()}>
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
              {title && <h3>{title}</h3>}
              {subtitle && <p className="plugin-card-subtitle">{subtitle}</p>}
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
    const colCount = Number(columns);
    const gridTemplateColumns =
      Number.isSafeInteger(colCount) && colCount > 0
        ? `repeat(${colCount}, minmax(0, 1fr))`
        : `repeat(auto-fit, minmax(min(100%, ${minColumnWidth}), 1fr))`;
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
          <span>{title}</span>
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
      title={title}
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
    const tabHeaders = childArray.map((child, index) => ({
      id: child.props.id ?? index,
      label: child.props.label || `Tab ${index + 1}`,
    }));
    const firstTabId = tabHeaders[0]?.id ?? 0;
    const [localActive, setLocalActive] = useState(
      activeTab !== undefined ? activeTab : firstTabId,
    );

    useEffect(() => {
      if (activeTab !== undefined) {
        setLocalActive(activeTab);
      }
    }, [activeTab]);

    const currentTabId = tabHeaders.some((header) => header.id === localActive)
      ? localActive
      : firstTabId;

    const selectTab = (id) => {
      setLocalActive(id);
      if (onTabChange) onTabChange(id);
    };

    const handleTabKeyDown = (event, currentIndex) => {
      if (!tabHeaders.length) return;
      let nextIndex = null;
      if (event.key === "ArrowRight") {
        nextIndex = (currentIndex + 1) % tabHeaders.length;
      } else if (event.key === "ArrowLeft") {
        nextIndex = (currentIndex - 1 + tabHeaders.length) % tabHeaders.length;
      } else if (event.key === "Home") {
        nextIndex = 0;
      } else if (event.key === "End") {
        nextIndex = tabHeaders.length - 1;
      }
      if (nextIndex === null) return;
      event.preventDefault();
      const target = tabHeaders[nextIndex];
      selectTab(target.id);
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
          {tabHeaders.map((header, index) => {
            const isSelected = currentTabId === header.id;
            return (
              <button
                key={header.id}
                id={`${tabsId}-tab-${header.id}`}
                className={`tab-button ${isSelected ? "active" : ""}`.trim()}
                onClick={() => selectTab(header.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`${tabsId}-panel-${header.id}`}
                tabIndex={isSelected ? 0 : -1}
              >
                {header.label}
              </button>
            );
          })}
        </div>
        <div className="tabs-content">
          {childArray.map((child, index) => {
            const childId = child.props.id ?? index;
            if (childId !== currentTabId) return null;
            return (
              <div
                key={childId}
                id={`${tabsId}-panel-${childId}`}
                role="tabpanel"
                aria-labelledby={`${tabsId}-tab-${childId}`}
                className="plugin-tab-panel"
              >
                {child}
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
