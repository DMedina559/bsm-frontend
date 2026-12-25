import { isValidElement, useId, useState, useEffect, useRef } from "react";
import { Link as RouterLink, useInRouterContext } from "react-router-dom";
import { keyedItems } from "../../../utils/keyedItems";
import { useToast } from "../../../contexts/ToastContext";
import {
  resolvePluginInternalRoute,
  resolvePluginUrl,
} from "../../../utils/pluginUrl";
import {
  ALERT_VARIANTS,
  BADGE_VARIANTS,
  STATUS_INDICATOR_VALUES,
} from "../pluginRuntimeConstants";
import { logger } from "../../../utils/logger";
import { PluginIcon } from "./icons";

function safeRenderValue(value) {
  if (
    value == null ||
    typeof value === "string" ||
    typeof value === "number" ||
    isValidElement(value)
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

function normalizeCssDimension(value) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return `${value}px`;
  }
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }
  return undefined;
}

function formatLogLine(line) {
  if (typeof line === "string") return line;
  if (line == null) return "";
  if (typeof line === "object") {
    try {
      return JSON.stringify(line);
    } catch {
      return String(line);
    }
  }
  return String(line);
}

function keyByLabel(items, labelFn) {
  const counts = new Map();
  return items.map((item) => {
    const base = String(labelFn(item) ?? "item");
    const occurrence = counts.get(base) ?? 0;
    counts.set(base, occurrence + 1);
    return { item, key: `${base}:${occurrence}` };
  });
}

export const displayComponents = {
  Text: ({ content, variant = "body", className = "" }) => {
    const Tag =
      variant === "h1"
        ? "h1"
        : variant === "h2"
          ? "h2"
          : variant === "h3"
            ? "h3"
            : variant === "h4"
              ? "h4"
              : variant === "caption"
                ? "small"
                : "p";
    const variantClass =
      variant === "muted"
        ? "plugin-text-muted"
        : variant === "caption"
          ? "plugin-text-caption"
          : "";
    return (
      <Tag className={`${variantClass} ${className}`.trim()}>
        {safeRenderValue(content)}
      </Tag>
    );
  },

  Label: ({ content, htmlFor, className = "" }) => (
    <label htmlFor={htmlFor} className={`form-label ${className}`.trim()}>
      {safeRenderValue(content)}
    </label>
  ),

  Badge: ({ content, variant = "primary", className = "" }) => {
    const safeVariant = BADGE_VARIANTS.has(variant) ? variant : "primary";
    return (
      <span className={`badge ${safeVariant} ${className}`.trim()}>
        {safeRenderValue(content)}
      </span>
    );
  },

  CodeBlock: ({ content, title, className = "" }) => {
    const toast = useToast();
    const text = content == null ? "" : String(content);
    const titleText = title != null ? String(title) : "";

    const copyToClipboard = async () => {
      try {
        if (!navigator.clipboard?.writeText) {
          throw new Error("Clipboard API unavailable");
        }
        await navigator.clipboard.writeText(text);
        toast?.addToast?.("Copied to clipboard", "success");
      } catch {
        toast?.addToast?.(
          "Could not copy. Select and copy the text manually.",
          "error",
        );
      }
    };

    return (
      <div className={`code-block ${className}`.trim()}>
        {(titleText || text) && (
          <div className="code-block-header">
            {titleText && <span className="code-block-title">{titleText}</span>}
            <button
              onClick={copyToClipboard}
              className="code-block-copy-btn"
              title="Copy"
              type="button"
              aria-label={titleText ? `Copy ${titleText}` : "Copy"}
            >
              <PluginIcon name="Copy" size={14} />
            </button>
          </div>
        )}
        <pre className="code-block-pre">
          <code>{text}</code>
        </pre>
      </div>
    );
  },

  Image: ({ src, alt = "", width, height, className = "" }) => {
    const resolvedSrc = resolvePluginUrl(src);
    if (!resolvedSrc) {
      logger.warn("[DynamicPage] Blocked unsafe image src", { src });
      return (
        <div
          className={`plugin-blocked-media ${className}`.trim()}
          role="img"
          aria-label={alt || "Blocked image"}
        >
          Blocked unsafe image source
        </div>
      );
    }
    const cssWidth = normalizeCssDimension(width);
    const cssHeight = normalizeCssDimension(height);
    const imgStyle =
      cssWidth || cssHeight
        ? {
            ...(cssWidth ? { width: cssWidth } : {}),
            ...(cssHeight ? { height: cssHeight } : {}),
          }
        : undefined;
    return (
      <img
        src={resolvedSrc}
        alt={typeof alt === "string" ? alt : String(alt ?? "")}
        width={typeof width === "number" ? width : undefined}
        height={typeof height === "number" ? height : undefined}
        style={imgStyle}
        className={`dynamic-image ${className}`.trim()}
      />
    );
  },

  iframe: ({ src, title, height = "400px", className = "" }) => {
    const resolvedSrc = resolvePluginUrl(src);
    const cssHeight = normalizeCssDimension(height) || "400px";
    if (!resolvedSrc) {
      logger.warn("[DynamicPage] Blocked unsafe iframe src", {
        src,
      });
      return (
        <div
          className={`dynamic-iframe plugin-blocked-frame ${className}`.trim()}
          style={{ height: cssHeight }}
          role="alert"
        >
          Blocked unsafe iframe content
        </div>
      );
    }
    return (
      <iframe
        src={resolvedSrc}
        title={title ? String(title) : "Plugin content"}
        style={{ height: cssHeight }}
        className={`dynamic-iframe ${className}`.trim()}
        sandbox="allow-scripts allow-forms allow-popups"
        referrerPolicy="no-referrer"
      />
    );
  },

  Link: ({
    href,
    label,
    ariaLabel,
    target = "_self",
    className = "",
    icon,
    dryRun = false,
    onDryRunNavigate,
  }) => {
    const inRouter = useInRouterContext();
    const toast = useToast();
    const safeTarget = target === "_blank" ? "_blank" : "_self";
    const iconName = icon || (safeTarget === "_blank" ? "ExternalLink" : null);
    const resolvedHref = resolvePluginUrl(href, { navigation: true });
    const internalRoute =
      safeTarget === "_self" &&
      inRouter &&
      typeof resolvePluginInternalRoute === "function"
        ? resolvePluginInternalRoute(href)
        : null;
    const labelText = safeRenderValue(label);
    const effectiveAriaLabel =
      ariaLabel ||
      (!labelText && iconName ? String(href || "Link") : undefined);

    if (!resolvedHref) {
      return (
        <span
          className={`action-link plugin-link disabled ${className}`.trim()}
          aria-disabled="true"
        >
          {labelText}
          {iconName && <PluginIcon name={iconName} size={14} />}
        </span>
      );
    }

    const handleDryRunClick = dryRun
      ? (event) => {
          event.preventDefault();
          const destination = internalRoute || resolvedHref;
          onDryRunNavigate?.(destination);
          toast?.addToast?.(`Dry run: navigate to ${destination}`, "info");
        }
      : undefined;

    if (internalRoute) {
      return (
        <RouterLink
          to={internalRoute}
          aria-label={effectiveAriaLabel}
          onClick={handleDryRunClick}
          className={`action-link plugin-link ${className}`.trim()}
        >
          {labelText}
          {iconName && <PluginIcon name={iconName} size={14} />}
        </RouterLink>
      );
    }

    return (
      <a
        href={resolvedHref}
        target={safeTarget}
        rel={safeTarget === "_blank" ? "noopener noreferrer" : undefined}
        referrerPolicy="no-referrer"
        aria-label={effectiveAriaLabel}
        onClick={handleDryRunClick}
        className={`action-link plugin-link ${className}`.trim()}
      >
        {labelText}
        {iconName && <PluginIcon name={iconName} size={14} />}
      </a>
    );
  },

  LogViewer: ({ lines, entries, height = 200, ariaLabel, className = "" }) => {
    const containerRef = useRef(null);
    const [autoScroll, setAutoScroll] = useState(true);
    const hasEntries = Array.isArray(entries);
    const safeLines = Array.isArray(lines) ? lines : [];
    const lineCount = hasEntries ? entries.length : safeLines.length;

    const handleScroll = () => {
      const el = containerRef.current;
      if (!el) return;
      const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 40;
      setAutoScroll(isAtBottom);
    };

    useEffect(() => {
      const el = containerRef.current;
      if (el && autoScroll) {
        el.scrollTop = el.scrollHeight;
      }
    }, [lines, entries, autoScroll]);

    const renderedEntries = hasEntries
      ? entries
      : keyedItems(safeLines.map(formatLogLine)).map(({ item, key }) => ({
          key,
          text: item,
        }));

    return (
      <div
        ref={containerRef}
        onScroll={handleScroll}
        tabIndex={0}
        role="log"
        aria-live="polite"
        aria-label={ariaLabel || "Log output"}
        className={`log-viewer ${className}`.trim()}
        style={{ height }}
      >
        {lineCount === 0 ? (
          <div className="log-placeholder">Waiting for logs…</div>
        ) : (
          renderedEntries.map((entry) => (
            <div key={entry.key} className="log-line">
              {entry.text}
            </div>
          ))
        )}
        {!autoScroll && lineCount > 0 && (
          <button
            type="button"
            className="log-viewer-scroll-btn"
            onClick={() => {
              setAutoScroll(true);
              if (containerRef.current) {
                containerRef.current.scrollTop =
                  containerRef.current.scrollHeight;
              }
            }}
          >
            Scroll to bottom
          </button>
        )}
      </div>
    );
  },

  StatCard: ({
    label,
    value,
    subtitle,
    icon,
    trend,
    trendLabel,
    className = "",
  }) => {
    const trendSrText =
      trend === "up"
        ? "Trending up"
        : trend === "down"
          ? "Trending down"
          : trend === "neutral"
            ? "Unchanged"
            : null;
    return (
      <div className={`stat-card ${className}`.trim()}>
        {icon && (
          <div className="stat-icon">
            <PluginIcon name={icon} size={24} />
          </div>
        )}
        <div className="stat-content">
          <div className="stat-label">{safeRenderValue(label)}</div>
          <div className="stat-value">{safeRenderValue(value)}</div>
          {subtitle && (
            <div className="stat-subtitle">{safeRenderValue(subtitle)}</div>
          )}
          {(trend || trendLabel) && (
            <div
              className={`stat-trend ${
                trend === "up"
                  ? "trend-up"
                  : trend === "down"
                    ? "trend-down"
                    : ""
              }`.trim()}
            >
              {trend && (
                <>
                  <span aria-hidden="true">
                    {trend === "up" ? "▲" : trend === "down" ? "▼" : "•"}
                  </span>
                  {trendSrText && (
                    <span className="sr-only">{trendSrText} </span>
                  )}
                </>
              )}
              {trendLabel && <span>{safeRenderValue(trendLabel)}</span>}
            </div>
          )}
        </div>
      </div>
    );
  },

  StatusIndicator: ({ status, text, className = "" }) => {
    const safeStatus = STATUS_INDICATOR_VALUES.has(status) ? status : "stopped";
    return (
      <span
        className={`status-indicator status-${safeStatus} ${className}`.trim()}
      >
        <span className="status-dot" aria-hidden="true">
          ●
        </span>{" "}
        {safeRenderValue(text)}
      </span>
    );
  },

  ProgressBar: ({
    value = 0,
    max = 100,
    label,
    ariaLabel,
    showLabel = true,
    variant = "primary",
    className = "",
  }) => {
    const safeMax =
      Number.isFinite(Number(max)) && Number(max) > 0 ? Number(max) : 100;
    const safeValue = Number.isFinite(Number(value)) ? Number(value) : 0;
    const percentage = Math.min(
      100,
      Math.max(0, Math.round((safeValue / safeMax) * 100)),
    );
    const fillVariant = ["danger", "warning", "success", "info"].includes(
      variant,
    )
      ? variant
      : "primary";

    return (
      <div
        className={`progress-bar-container ${className}`.trim()}
        role="progressbar"
        aria-label={
          ariaLabel || (typeof label === "string" ? label : "") || "Progress"
        }
        aria-valuenow={percentage}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        {(label || showLabel) && (
          <div className="progress-bar-header">
            {label && (
              <span className="progress-bar-label">
                {safeRenderValue(label)}
              </span>
            )}
            {showLabel && (
              <span className="progress-bar-percent">{percentage}%</span>
            )}
          </div>
        )}
        <div className="progress-bar-track">
          <div
            className={`progress-bar-fill progress-bar-fill--${fillVariant}`}
            style={{ width: `${percentage}%` }}
          />
        </div>
      </div>
    );
  },

  Alert: ({ title, message, variant = "info", icon, className = "" }) => {
    const safeVariant = ALERT_VARIANTS.has(variant) ? variant : "info";
    const defaultIcon =
      safeVariant === "danger" || safeVariant === "error"
        ? "AlertCircle"
        : safeVariant === "warning"
          ? "AlertTriangle"
          : safeVariant === "success"
            ? "CheckCircle2"
            : "Info";
    const role =
      safeVariant === "danger" || safeVariant === "error" ? "alert" : "status";
    return (
      <div
        className={`alert-box alert-${safeVariant} ${className}`.trim()}
        role={role}
      >
        <div className="alert-icon">
          <PluginIcon name={icon || defaultIcon} size={20} />
        </div>
        <div className="alert-content">
          {title && <div className="alert-title">{safeRenderValue(title)}</div>}
          {message && (
            <div className="alert-message">{safeRenderValue(message)}</div>
          )}
        </div>
      </div>
    );
  },

  Table: ({
    headers,
    rows,
    caption,
    ariaLabel,
    responsive = true,
    emptyMessage = "No data available.",
    className = "",
  }) => {
    const safeHeaders = Array.isArray(headers) ? headers : [];
    const safeRows = Array.isArray(rows) ? rows : [];
    const headerLabels = safeHeaders.map((header) =>
      typeof header === "string" || typeof header === "number"
        ? String(header)
        : "",
    );

    const keyedHeaders = keyByLabel(safeHeaders, (header) =>
      typeof header === "string" || typeof header === "number"
        ? `h:${header}`
        : "h",
    );
    const keyedRows = keyByLabel(safeRows, (row) => {
      if (Array.isArray(row)) {
        const first = row[0];
        if (typeof first === "string" || typeof first === "number") {
          return `r:${first}`;
        }
      }
      return "r";
    });

    return (
      <div className="table-container">
        <table
          aria-label={ariaLabel || undefined}
          className={`data-table ${responsive ? "responsive-card-table" : ""} ${className}`.trim()}
        >
          {caption && <caption>{safeRenderValue(caption)}</caption>}
          {keyedHeaders.length > 0 && (
            <thead>
              <tr>
                {keyedHeaders.map(({ item: header, key }) => (
                  <th key={key} scope="col">
                    {safeRenderValue(header)}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {keyedRows.length === 0 ? (
              <tr className="plugin-table-empty">
                <td colSpan={Math.max(keyedHeaders.length, 1)}>
                  {safeRenderValue(emptyMessage)}
                </td>
              </tr>
            ) : (
              keyedRows.map(({ item: row, key: rowKey }) => {
                const rawCells = Array.isArray(row) ? row : [row];
                const paddedCells =
                  keyedHeaders.length > rawCells.length
                    ? [
                        ...rawCells,
                        ...Array(keyedHeaders.length - rawCells.length).fill(
                          "",
                        ),
                      ]
                    : rawCells;
                const cells = keyByLabel(
                  paddedCells.map((cell, index) => ({
                    cell,
                    label: headerLabels[index] || "",
                  })),
                  ({ label }) => (label ? `c:${label}` : "c"),
                );
                return (
                  <tr key={rowKey}>
                    {cells.map(({ item: { cell, label }, key: cellKey }) => (
                      <td
                        key={`${rowKey}-${cellKey}`}
                        data-label={responsive && label ? label : undefined}
                      >
                        {safeRenderValue(cell)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    );
  },

  KeyValueList: ({ items, entries, className = "" }) => {
    const normalized = Array.isArray(items)
      ? items.filter((item) => item && typeof item === "object")
      : entries && typeof entries === "object" && !Array.isArray(entries)
        ? Object.entries(entries).map(([label, value]) => {
            let formatted = "";
            if (value != null) {
              if (typeof value === "object") {
                try {
                  formatted = JSON.stringify(value);
                } catch {
                  formatted = String(value);
                }
              } else {
                formatted = String(value);
              }
            }
            return { label, value: formatted };
          })
        : [];

    if (normalized.length === 0) return null;

    return (
      <dl className={`plugin-kv-list ${className}`.trim()}>
        {keyByLabel(normalized, (item) => item.label || "kv").map(
          ({ item, key }) => (
            <div key={key} className="plugin-kv-item">
              <dt className="plugin-kv-label">{safeRenderValue(item.label)}</dt>
              <dd
                className={`plugin-kv-value ${item.monospace ? "plugin-kv-mono" : ""}`.trim()}
              >
                {safeRenderValue(item.value)}
              </dd>
            </div>
          ),
        )}
      </dl>
    );
  },

  EmptyState: ({
    icon = "Info",
    title,
    description,
    children,
    className = "",
  }) => {
    const hasActions = Array.isArray(children)
      ? children.some((child) => child != null && child !== false)
      : children != null && children !== false;
    return (
      <div className={`plugin-empty-state ${className}`.trim()}>
        {icon && (
          <div className="plugin-empty-state-icon">
            <PluginIcon name={icon} size={28} />
          </div>
        )}
        {title && (
          <h3 className="plugin-empty-state-title">{safeRenderValue(title)}</h3>
        )}
        {description && (
          <p className="plugin-empty-state-description">
            {safeRenderValue(description)}
          </p>
        )}
        {hasActions && (
          <div className="plugin-empty-state-actions">{children}</div>
        )}
      </div>
    );
  },

  TagList: ({ tags, variant = "secondary", emptyText, className = "" }) => {
    const defaultVariant = BADGE_VARIANTS.has(variant) ? variant : "secondary";
    const safeTags = Array.isArray(tags) ? tags.filter((t) => t != null) : [];
    if (safeTags.length === 0) {
      return emptyText ? (
        <span className="plugin-text-muted">{safeRenderValue(emptyText)}</span>
      ) : null;
    }
    const normalized = safeTags.map((tag) =>
      typeof tag === "object"
        ? {
            label: String(tag.label ?? tag.content ?? ""),
            variant: BADGE_VARIANTS.has(tag.variant)
              ? tag.variant
              : defaultVariant,
          }
        : { label: String(tag), variant: defaultVariant },
    );
    return (
      <div className={`plugin-tag-list ${className}`.trim()}>
        {keyByLabel(normalized, (t) => t.label).map(({ item, key }) => (
          <span key={key} className={`badge ${item.variant}`.trim()}>
            {item.label}
          </span>
        ))}
      </div>
    );
  },

  CopyField: function PluginCopyField({
    label,
    value = "",
    secret = false,
    helpText,
    className = "",
  }) {
    const fieldId = useId();
    const toast = useToast();
    const [revealed, setRevealed] = useState(false);
    const text = value == null ? "" : String(value);
    const labelText = label != null ? String(label) : "";

    const handleCopy = async () => {
      try {
        if (!navigator.clipboard?.writeText) {
          throw new Error("Clipboard API unavailable");
        }
        await navigator.clipboard.writeText(text);
        toast?.addToast?.("Copied to clipboard", "success");
      } catch {
        toast?.addToast?.(
          "Could not copy. Select and copy the text manually.",
          "error",
        );
      }
    };

    return (
      <div className={`plugin-field plugin-copy-field ${className}`.trim()}>
        {labelText && (
          <label htmlFor={fieldId} className="form-label">
            {labelText}
          </label>
        )}
        <div className="plugin-copy-field-row">
          <input
            id={fieldId}
            type={secret && !revealed ? "password" : "text"}
            value={text}
            readOnly
            aria-label={labelText ? undefined : "Copyable value"}
            aria-describedby={helpText ? `${fieldId}-help` : undefined}
            className="form-input plugin-copy-field-input"
          />
          {secret && (
            <button
              type="button"
              className="action-button secondary compact"
              onClick={() => setRevealed((prev) => !prev)}
              aria-pressed={revealed}
              aria-label={revealed ? "Hide value" : "Show value"}
            >
              <PluginIcon name={revealed ? "EyeOff" : "Eye"} size={14} />
              {revealed ? "Hide" : "Show"}
            </button>
          )}
          <button
            type="button"
            className="action-button secondary compact"
            onClick={handleCopy}
            aria-label={labelText ? `Copy ${labelText}` : "Copy"}
          >
            <PluginIcon name="Copy" size={14} />
            Copy
          </button>
        </div>
        {helpText && (
          <span id={`${fieldId}-help`} className="form-help-text">
            {safeRenderValue(helpText)}
          </span>
        )}
      </div>
    );
  },
};
