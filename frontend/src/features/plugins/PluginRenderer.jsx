import { isValidElement } from "react";
import { ComponentRegistry } from "./componentRegistry";
import {
  ChartWrapper,
  LogViewerWrapper,
  StatCardWrapper,
} from "./StreamComponents";
import { evaluateRule, resolveSocketTopic } from "./pluginSchema";
import { MAX_SCHEMA_DEPTH, UNSAFE_OBJECT_KEYS } from "./pluginRuntimeConstants";
import { logger } from "../../utils/logger";

const TEMPLATE_TOKEN_RE = /\{\{\s*([^}]+?)\s*\}\}/g;

function getOwnField(obj, field) {
  if (!obj || typeof obj !== "object" || typeof field !== "string" || !field) {
    return undefined;
  }
  return Object.hasOwn(obj, field) ? obj[field] : undefined;
}

function resolveTemplateValue(path, item, index) {
  if (path === "index") return index;
  if (path === "item") return item;
  const trimmed = path.startsWith("item.") ? path.slice(5) : path;
  let current = item;
  for (const segment of trimmed.split(".")) {
    if (
      current != null &&
      typeof current === "object" &&
      Object.hasOwn(current, segment)
    ) {
      current = current[segment];
    } else {
      return "";
    }
  }
  return current ?? "";
}

function interpolateTemplate(value, item, index, depth = 0) {
  if (depth > MAX_SCHEMA_DEPTH) return null;
  if (typeof value === "string") {
    return value.replace(TEMPLATE_TOKEN_RE, (_match, expr) => {
      const resolved = resolveTemplateValue(expr.trim(), item, index);
      return resolved == null ? "" : String(resolved);
    });
  }
  if (Array.isArray(value)) {
    return value.map((entry) =>
      interpolateTemplate(entry, item, index, depth + 1),
    );
  }
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (UNSAFE_OBJECT_KEYS.has(k)) continue;
      out[k] = interpolateTemplate(v, item, index, depth + 1);
    }
    return out;
  }
  return value;
}

function mapActionOrChain(actionOrList, mapper) {
  if (Array.isArray(actionOrList)) {
    return actionOrList.map((entry) =>
      entry && typeof entry === "object" ? mapper({ ...entry }) : entry,
    );
  }
  if (actionOrList && typeof actionOrList === "object") {
    return mapper({ ...actionOrList });
  }
  return actionOrList;
}

function includesPendingAction(actionOrList) {
  const list = Array.isArray(actionOrList) ? actionOrList : [actionOrList];
  return list.some(
    (entry) =>
      entry && (entry.type === "api_call" || entry.type === "download_file"),
  );
}

function isTableComponentCell(cell) {
  if (!cell || typeof cell !== "object" || Array.isArray(cell)) return false;
  if (typeof cell.type !== "string" || !cell.type) return false;
  if (Object.hasOwn(ComponentRegistry, cell.type)) return true;
  const keys = Object.keys(cell);
  return keys.every((k) => k === "type" || k === "props" || k === "children");
}

export default function PluginRenderer({
  schema,
  selectedServer,
  formState = {},
  fieldErrors = {},
  handleAction = () => {},
  handleInputChange = () => {},
  activeModalId = null,
  setActiveModalId = () => {},
  isPending = false,
  dryRun = false,
  onDryRunAction,
}) {
  const safeFormState =
    formState && typeof formState === "object" ? formState : {};
  const safeFieldErrors =
    fieldErrors && typeof fieldErrors === "object" ? fieldErrors : {};

  const renderNode = (node, key, depth = 0) => {
    if (node == null || typeof node === "boolean") return null;
    if (typeof node === "string" || typeof node === "number") return node;
    if (typeof node !== "object" || Array.isArray(node)) {
      if (Array.isArray(node)) {
        return (
          <div key={key} className="plugin-unknown-component" role="alert">
            Invalid nested array node
          </div>
        );
      }
      return null;
    }
    if (depth > MAX_SCHEMA_DEPTH) {
      return (
        <div key={key} className="plugin-unknown-component" role="alert">
          Maximum component nesting depth exceeded
        </div>
      );
    }

    const Component =
      typeof node.type === "string" &&
      Object.hasOwn(ComponentRegistry, node.type)
        ? ComponentRegistry[node.type]
        : null;

    if (!Component) {
      logger.warn("[DynamicPage] Unknown component type", {
        nodeType: node.type,
        node,
      });
      return (
        <div key={key} className="plugin-unknown-component" role="alert">
          Unknown component: {String(node.type)}
        </div>
      );
    }

    const rawProps =
      node.props && typeof node.props === "object" && !Array.isArray(node.props)
        ? node.props
        : {};
    const {
      key: _ignoredKey,
      onClick: _ignoredOnClick,
      onChange: _ignoredOnChange,
      onReorder: _ignoredOnReorder,
      onTabChange: _ignoredOnTabChange,
      visibleIf,
      disabledIf,
      onClickAction,
      onChangeAction,
      onReorderAction,
      onTabChangeAction,
      itemTemplate,
      labelField,
      descriptionField,
      badgeField,
      ...props
    } = rawProps;

    if (props.socketTopic !== undefined) {
      props.socketTopic = resolveSocketTopic(props.socketTopic, selectedServer);
    }

    if (visibleIf) {
      const isVisible = evaluateRule(visibleIf, safeFormState);
      if (isVisible === false) return null;
    }
    if (disabledIf) {
      const isDisabled = evaluateRule(disabledIf, safeFormState);
      if (isDisabled !== undefined) {
        props.disabled = isDisabled;
      }
    }

    if (node.type === "Chart") {
      return <ChartWrapper key={key} {...props} />;
    }
    if (node.type === "LogViewer") {
      return <LogViewerWrapper key={key} {...props} />;
    }
    if (node.type === "StatCard") {
      return <StatCardWrapper key={key} {...props} />;
    }

    if (
      node.type === "Input" ||
      node.type === "Textarea" ||
      node.type === "Slider" ||
      node.type === "Select" ||
      node.type === "Switch" ||
      node.type === "Checkbox"
    ) {
      const formKey =
        typeof props.id === "string" && props.id
          ? props.id
          : typeof props.name === "string" && props.name
            ? props.name
            : null;
      const safeKey =
        formKey && !UNSAFE_OBJECT_KEYS.has(formKey) ? formKey : null;
      const stateValue =
        safeKey && Object.hasOwn(safeFormState, safeKey)
          ? safeFormState[safeKey]
          : undefined;

      if (node.type === "Switch" || node.type === "Checkbox") {
        props.value =
          stateValue ?? props.checked ?? props.defaultChecked ?? false;
      } else if (node.type === "Slider") {
        const minVal = Number(props.min);
        const defaultMin = Number.isFinite(minVal) ? minVal : 0;
        props.value =
          stateValue ?? props.value ?? props.defaultValue ?? defaultMin;
      } else {
        props.value = stateValue ?? props.value ?? props.defaultValue ?? "";
      }

      if (safeKey) {
        if (Object.hasOwn(safeFieldErrors, safeKey)) {
          props.error = safeFieldErrors[safeKey];
        }
        props.onChange = (val) => {
          handleInputChange(safeKey, val);
          if (onChangeAction) {
            const prepared = mapActionOrChain(onChangeAction, (action) => {
              if (action.type === "navigate" && action.dynamicParam) {
                action.params = {
                  ...(action.params &&
                  typeof action.params === "object" &&
                  !Array.isArray(action.params)
                    ? action.params
                    : {}),
                  [action.dynamicParam]: val,
                };
              }
              return action;
            });
            handleAction(prepared);
          }
        };
      } else if (node.type === "Input" || node.type === "Textarea") {
        props.readOnly = true;
      } else {
        props.disabled = true;
      }
    }

    if (node.type === "FileUpload") {
      const formKey =
        typeof props.id === "string" && props.id
          ? props.id
          : typeof props.name === "string" && props.name
            ? props.name
            : null;
      const safeKey =
        formKey && !UNSAFE_OBJECT_KEYS.has(formKey) ? formKey : null;
      if (safeKey) {
        if (Object.hasOwn(safeFieldErrors, safeKey)) {
          props.error = safeFieldErrors[safeKey];
        }
        props.value = Object.hasOwn(safeFormState, safeKey)
          ? safeFormState[safeKey]
          : null;
        props.onChange = (file) => {
          handleInputChange(safeKey, file);
          if (onChangeAction) {
            const prepared = mapActionOrChain(
              onChangeAction,
              (action) => action,
            );
            handleAction(prepared);
          }
        };
      } else {
        props.disabled = true;
      }
    }

    if (node.type === "FileDownload") {
      if (isPending) props.busy = true;
      props.onClick = () =>
        handleAction({
          type: "download_file",
          endpoint: props.endpoint,
          filename: props.filename,
          ...(props.confirm !== undefined ? { confirm: props.confirm } : {}),
        });
    }

    if (node.type === "Link" && dryRun) {
      props.dryRun = true;
      props.onDryRunNavigate = (href) => {
        onDryRunAction?.({
          type: "navigate",
          route: href,
          timestamp: Date.now(),
        });
      };
    }

    if (node.type === "Modal") {
      props.isOpen =
        typeof props.id === "string" &&
        props.id.length > 0 &&
        activeModalId === props.id;
      props.onClose = () => setActiveModalId(null);
    }

    if (node.type === "Tabs" && onTabChangeAction) {
      props.onTabChange = (tabId) => {
        const prepared = mapActionOrChain(onTabChangeAction, (action) => {
          if (action.type === "navigate" && action.dynamicParam) {
            action.params = {
              ...(action.params &&
              typeof action.params === "object" &&
              !Array.isArray(action.params)
                ? action.params
                : {}),
              [action.dynamicParam]: tabId,
            };
          } else if (action.type === "api_call") {
            action.payload = {
              ...(action.payload &&
              typeof action.payload === "object" &&
              !Array.isArray(action.payload)
                ? action.payload
                : {}),
              tab: tabId,
            };
          } else if (action.type === "set_field" && action.field) {
            action.value = tabId;
          }
          return action;
        });
        handleAction(prepared);
      };
    }

    if (node.type === "DraggableList") {
      props.labelField = labelField;
      props.onReorder = (newItems) => {
        if (onReorderAction) {
          const prepared = mapActionOrChain(onReorderAction, (action) => ({
            ...action,
            payload: {
              ...(action.payload &&
              typeof action.payload === "object" &&
              !Array.isArray(action.payload)
                ? action.payload
                : {}),
              items: newItems,
            },
          }));
          handleAction(prepared);
        }
      };
      props.renderItem = (item, index) => {
        if (typeof itemTemplate === "function") {
          return renderNode(
            itemTemplate(item, index),
            `draggable-item-${item?.id ?? index}`,
            depth + 1,
          );
        }
        if (itemTemplate && typeof itemTemplate === "object") {
          const interpolated = interpolateTemplate(itemTemplate, item, index);
          return renderNode(
            interpolated,
            `draggable-item-${item?.id ?? index}`,
            depth + 1,
          );
        }
        const label =
          getOwnField(item, labelField) ??
          getOwnField(item, "name") ??
          getOwnField(item, "id") ??
          "";
        const description = getOwnField(item, descriptionField) ?? null;
        const badge = getOwnField(item, badgeField) ?? null;
        return (
          <div className="plugin-draggable-item">
            <div className="plugin-draggable-item-text">
              <span className="plugin-draggable-item-label">
                {String(label)}
              </span>
              {description != null && description !== "" && (
                <span className="plugin-draggable-item-description">
                  {String(description)}
                </span>
              )}
            </div>
            {badge != null && badge !== "" && (
              <span className="badge secondary">{String(badge)}</span>
            )}
          </div>
        );
      };
    }

    if (node.type === "Table" && Array.isArray(props.rows)) {
      props.rows = props.rows.map((row, rIndex) =>
        Array.isArray(row)
          ? row.map((cell, cIndex) => {
              if (cell == null || typeof cell !== "object") return cell;
              if (isValidElement(cell)) return cell;
              if (isTableComponentCell(cell)) {
                return renderNode(
                  cell,
                  `row-${rIndex}-cell-${cIndex}`,
                  depth + 1,
                );
              }
              try {
                return JSON.stringify(cell);
              } catch {
                return String(cell);
              }
            })
          : row,
      );
    }

    if (onClickAction && node.type !== "FileDownload") {
      if (
        node.type === "Button" &&
        isPending &&
        includesPendingAction(onClickAction)
      ) {
        props.busy = true;
      }
      props.onClick = () => handleAction(onClickAction);
    }

    const rawChildren = node.children;
    const children = Array.isArray(rawChildren)
      ? rawChildren.map((child, i) => renderNode(child, i, depth + 1))
      : rawChildren !== undefined && rawChildren !== null
        ? renderNode(rawChildren, 0, depth + 1)
        : null;

    return (
      <Component key={key} {...props}>
        {children}
      </Component>
    );
  };

  return Array.isArray(schema)
    ? schema.map((node, i) => renderNode(node, i, 0))
    : renderNode(schema, 0, 0);
}
