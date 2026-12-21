import { createElement, lazy, Suspense } from "react";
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

function DraggableList({
  items,
  onReorder,
  renderItem,
  className = "",
  itemClassName = "",
  disabled = false,
  showMoveButtons = true,
}) {
  const safeItems = Array.isArray(items) ? items : [];
  if (!safeItems.length) {
    return createElement(
      "div",
      { className: "empty-state-box" },
      "No items to reorder.",
    );
  }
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
      items: safeItems,
      onReorder,
      renderItem,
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
