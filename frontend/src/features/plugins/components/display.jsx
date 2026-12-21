import { isValidElement, useId, useState, useEffect, useRef } from "react";
import { Link as RouterLink, useInRouterContext } from "react-router-dom";
import { keyedItems } from "../../../utils/keyedItems";
import { useToast } from "../../../contexts/ToastContext";
import {
  resolvePluginInternalRoute,
  resolvePluginUrl,
} from "../../../utils/pluginUrl";
import { logger } from "../../../utils/logger";
import { PluginIcon } from "./icons";

function safeRenderValue(value) {
  if (
    value == null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    isValidElement(value)
  ) {
    return value;
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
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
      <Tag className={`${variantClass} ${className}`.trim()}>{content}</Tag>
    );
  },

  Label: ({ content, htmlFor, className = "" }) => (
    <label htmlFor={htmlFor} className={`form-label ${className}`.trim()}>
      {content}
    </label>
  ),

  Badge: ({ content, variant = "primary", className = "" }) => (
    <span className={`badge ${variant} ${className}`.trim()}>{content}</span>
  ),

  CodeBlock: ({ content, title, className = "" }) => {
    const toast = useToast();
    const text = content == null ? "" : String(content);

    const copyToClipboard = async () => {
      try {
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
        {(title || text) && (
          <div className="code-block-header">
            {title && <span className="code-block-title">{title}</span>}
            <button
              onClick={copyToClipboard}
              className="code-block-copy-btn"
              title="Copy"
              type="button"
              aria-label="Copy"
            >
              <PluginIcon name="Copy" size={14} />
            </button>
          </div>
        )}
        <code>{text}</code>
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
    return (
      <img
        src={resolvedSrc}
        alt={alt}
        width={width}
        height={height}
        className={`dynamic-image ${className}`.trim()}
      />
    );
  },

  iframe: ({ src, title, height = "400px", className = "" }) => {
    const resolvedSrc = resolvePluginUrl(src);
    if (!resolvedSrc) {
      logger.warn("[DynamicPage] Blocked unsafe iframe src", {
        src,
      });
      return (
        <div
          className={`dynamic-iframe plugin-blocked-frame ${className}`.trim()}
          style={{ height }}
          role="alert"
        >
          Blocked unsafe iframe content
        </div>
      );
    }
    return (
      <iframe
        src={resolvedSrc}
        title={title || "Plugin content"}
        height={height}
        className={`dynamic-iframe ${className}`.trim()}
        sandbox="allow-scripts allow-forms allow-popups"
        referrerPolicy="no-referrer"
      />
    );
  },

  Link: ({ href, label, target = "_self", className = "", icon }) => {
    const inRouter = useInRouterContext();
    const safeTarget = target === "_blank" ? "_blank" : "_self";
    const iconName = icon || (safeTarget === "_blank" ? "ExternalLink" : null);
    const resolvedHref = resolvePluginUrl(href, { navigation: true });
    const internalRoute =
      safeTarget === "_self" &&
      inRouter &&
      typeof resolvePluginInternalRoute === "function"
        ? resolvePluginInternalRoute(href)
        : null;

    if (!resolvedHref) {
      return (
        <span
          className={`action-link plugin-link disabled ${className}`.trim()}
          aria-disabled="true"
        >
          {label}
          {iconName && <PluginIcon name={iconName} size={14} />}
        </span>
      );
    }

    if (internalRoute) {
      return (
        <RouterLink
          to={internalRoute}
          className={`action-link plugin-link ${className}`.trim()}
        >
          {label}
          {iconName && <PluginIcon name={iconName} size={14} />}
        </RouterLink>
      );
    }

    return (
      <a
        href={resolvedHref}
        target={safeTarget}
        rel={safeTarget === "_blank" ? "noopener noreferrer" : undefined}
        className={`action-link plugin-link ${className}`.trim()}
      >
        {label}
        {iconName && <PluginIcon name={iconName} size={14} />}
      </a>
    );
  },

  LogViewer: ({ lines, entries, height = 200, className = "" }) => {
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
  }) => (
    <div className={`stat-card ${className}`.trim()}>
      {icon && (
        <div className="stat-icon">
          <PluginIcon name={icon} size={24} />
        </div>
      )}
      <div className="stat-content">
        <div className="stat-label">{label}</div>
        <div className="stat-value">{safeRenderValue(value)}</div>
        {subtitle && <div className="stat-subtitle">{subtitle}</div>}
        {(trend || trendLabel) && (
          <div
            className={`stat-trend ${
              trend === "up" ? "trend-up" : trend === "down" ? "trend-down" : ""
            }`.trim()}
          >
            {trend && (
              <span aria-hidden="true">
                {trend === "up" ? "▲" : trend === "down" ? "▼" : "•"}
              </span>
            )}
            {trendLabel && <span>{trendLabel}</span>}
          </div>
        )}
      </div>
    </div>
  ),

  StatusIndicator: ({ status, text, className = "" }) => (
    <span className={`status-indicator status-${status} ${className}`.trim()}>
      <span className="status-dot" aria-hidden="true">
        ●
      </span>{" "}
      {text}
    </span>
  ),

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
        aria-label={ariaLabel || label || "Progress"}
        aria-valuenow={percentage}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        {(label || showLabel) && (
          <div className="progress-bar-header">
            {label && <span className="progress-bar-label">{label}</span>}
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
    const defaultIcon =
      variant === "danger" || variant === "error"
        ? "AlertCircle"
        : variant === "warning"
          ? "AlertTriangle"
          : variant === "success"
            ? "CheckCircle2"
            : "Info";
    const role =
      variant === "danger" || variant === "error" ? "alert" : "status";
    return (
      <div
        className={`alert-box alert-${variant} ${className}`.trim()}
        role={role}
      >
        <div className="alert-icon">
          <PluginIcon name={icon || defaultIcon} size={20} />
        </div>
        <div className="alert-content">
          {title && <div className="alert-title">{title}</div>}
          {message && <div className="alert-message">{message}</div>}
        </div>
      </div>
    );
  },

  Table: ({
    headers,
    rows,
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
          className={`data-table ${responsive ? "responsive-card-table" : ""} ${className}`.trim()}
        >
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
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              keyedRows.map(({ item: row, key: rowKey }) => {
                const rawCells = Array.isArray(row) ? row : [row];
                const cells = keyByLabel(
                  rawCells.map((cell, index) => ({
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
      : entries && typeof entries === "object"
        ? Object.entries(entries).map(([label, value]) => ({
            label,
            value:
              value == null
                ? ""
                : typeof value === "object"
                  ? JSON.stringify(value)
                  : String(value),
          }))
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
  }) => (
    <div className={`plugin-empty-state ${className}`.trim()}>
      {icon && (
        <div className="plugin-empty-state-icon">
          <PluginIcon name={icon} size={28} />
        </div>
      )}
      {title && <h3 className="plugin-empty-state-title">{title}</h3>}
      {description && (
        <p className="plugin-empty-state-description">{description}</p>
      )}
      {children && <div className="plugin-empty-state-actions">{children}</div>}
    </div>
  ),

  TagList: ({ tags, variant = "secondary", emptyText, className = "" }) => {
    const safeTags = Array.isArray(tags) ? tags.filter((t) => t != null) : [];
    if (safeTags.length === 0) {
      return emptyText ? (
        <span className="plugin-text-muted">{emptyText}</span>
      ) : null;
    }
    const normalized = safeTags.map((tag) =>
      typeof tag === "object"
        ? {
            label: String(tag.label ?? tag.content ?? ""),
            variant: tag.variant || variant,
          }
        : { label: String(tag), variant },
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

    const handleCopy = async () => {
      try {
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
        {label && (
          <label htmlFor={fieldId} className="form-label">
            {label}
          </label>
        )}
        <div className="plugin-copy-field-row">
          <input
            id={fieldId}
            type={secret && !revealed ? "password" : "text"}
            value={text}
            readOnly
            aria-label={label ? undefined : "Copyable value"}
            aria-describedby={helpText ? `${fieldId}-help` : undefined}
            className="form-input plugin-copy-field-input"
          />
          {secret && (
            <button
              type="button"
              className="action-button secondary compact"
              onClick={() => setRevealed((prev) => !prev)}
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
          >
            <PluginIcon name="Copy" size={14} />
            Copy
          </button>
        </div>
        {helpText && (
          <span id={`${fieldId}-help`} className="form-help-text">
            {helpText}
          </span>
        )}
      </div>
    );
  },
};
