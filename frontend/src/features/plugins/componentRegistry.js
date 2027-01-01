import {
  createElement,
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useState,
} from "react";
import { layoutComponents } from "./components/layout";
import { formsComponents } from "./components/forms";
import { displayComponents } from "./components/display";
import { PluginIcon } from "./components/icons";

const LazyPluginChart = lazy(() => import("./components/charts"));
const LazyDraggableList = lazy(() => import("../../components/DraggableList"));

function Chart(props) {
  return createElement(
    Suspense,
    {
      fallback: createElement(
        "div",
        { className: "chart-container plugin-chart-loading", role: "status" },
        "Loading chart…",
      ),
    },
    createElement(LazyPluginChart, props),
  );
}

function buildStableSortableEntries(items) {
  const seen = new Map();
  return items.map((item, index) => {
    const rawId =
      item && typeof item === "object" ? (item.id ?? item.uuid) : undefined;
    const base =
      rawId !== undefined && rawId !== null && rawId !== ""
        ? String(rawId)
        : `item-${index}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    const stableId = count === 0 ? base : `${base}__${count}`;
    return { stableId, item };
  });
}

function DraggableList({
  items,
  onReorder,
  renderItem,
  labelField,
  className = "",
  itemClassName = "",
  disabled = false,
  showMoveButtons = true,
}) {
  const safeItems = useMemo(() => (Array.isArray(items) ? items : []), [items]);
  const [entries, setEntries] = useState(() =>
    buildStableSortableEntries(safeItems),
  );

  useEffect(() => {
    setEntries(buildStableSortableEntries(safeItems));
  }, [safeItems]);

  if (!entries.length) {
    return createElement(
      "div",
      { className: "empty-state-box" },
      "No items to reorder.",
    );
  }

  const handleReorder = (nextEntries) => {
    setEntries(nextEntries);
    if (typeof onReorder === "function") {
      onReorder(nextEntries.map((entry) => entry.item));
    }
  };

  const getItemLabel = (entry, index) => {
    const item = entry.item;
    if (
      labelField &&
      item &&
      typeof item === "object" &&
      Object.hasOwn(item, labelField) &&
      item[labelField] != null &&
      String(item[labelField]).trim() !== ""
    ) {
      return String(item[labelField]);
    }
    if (item && typeof item === "object" && item.name) {
      return String(item.name);
    }
    return `Item ${index + 1}`;
  };

  return createElement(
    Suspense,
    {
      fallback: createElement(
        "div",
        { className: "plugin-component-loading", role: "status" },
        "Loading sortable list…",
      ),
    },
    createElement(LazyDraggableList, {
      items: entries,
      onReorder: handleReorder,
      renderItem: (entry, index, controls) =>
        renderItem(entry.item, index, controls),
      getItemId: (entry) => entry.stableId,
      getItemLabel,
      className,
      itemClassName,
      disabled,
      showMoveButtons,
    }),
  );
}

export const ComponentRegistry = {
  ...layoutComponents,
  DraggableList,
  ...formsComponents,
  Chart,
  ...displayComponents,
  Icon: PluginIcon,
};
