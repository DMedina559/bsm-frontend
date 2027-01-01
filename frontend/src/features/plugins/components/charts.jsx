import { keyedItems } from "../../../utils/keyedItems";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

const DEFAULT_COLORS = [
  "var(--bsm-info)",
  "var(--bsm-success)",
  "var(--bsm-warning)",
  "var(--bsm-chart-3)",
  "var(--bsm-chart-1)",
  "var(--bsm-chart-2)",
];

export function PluginChart({
  type = "line",
  data,
  xAxis,
  xAxisKey,
  series,
  height = 300,
  ariaLabel,
  className = "",
  showLegend = false,
  layout = "horizontal",
  colors = DEFAULT_COLORS,
  nameKey = "name",
  valueKey,
  dataKey,
  emptyMessage = "No chart data available.",
}) {
  const safeData = Array.isArray(data) ? data : [];
  const safeColors =
    Array.isArray(colors) && colors.length > 0 ? colors : DEFAULT_COLORS;
  const safeSeries = Array.isArray(series)
    ? series.filter((entry) => entry && typeof entry.dataKey === "string")
    : [];
  const resolvedXAxis = xAxis ?? xAxisKey ?? "name";
  const resolvedValueKey = valueKey ?? dataKey ?? "value";
  const safeLayout = layout === "vertical" ? "vertical" : "horizontal";
  const numericHeight = Number(height);
  const safeHeight =
    Number.isFinite(numericHeight) && numericHeight > 0 ? numericHeight : 300;
  const accessibleName = ariaLabel || `${type} chart`;

  if (safeData.length === 0 || (type !== "pie" && safeSeries.length === 0)) {
    return (
      <div
        className={`chart-container plugin-chart-empty ${className}`.trim()}
        style={{ height: safeHeight }}
        role="img"
        aria-label={accessibleName}
      >
        <span>{emptyMessage}</span>
      </div>
    );
  }

  if (type === "pie") {
    return (
      <div
        className={`chart-container ${className}`.trim()}
        style={{ width: "100%", height: safeHeight }}
        role="img"
        aria-label={accessibleName}
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip
              contentStyle={{
                backgroundColor: "var(--bsm-surface-raised)",
                border: "1px solid var(--border-color)",
                color: "var(--text-color)",
              }}
              labelStyle={{ color: "var(--text-color-secondary)" }}
            />
            {showLegend && <Legend />}
            <Pie
              data={safeData}
              dataKey={resolvedValueKey}
              nameKey={nameKey}
              cx="50%"
              cy="50%"
              outerRadius="80%"
              fill="var(--bsm-chart-1)"
              isAnimationActive={false}
              label
            >
              {keyedItems(safeData).map(({ item: entry, key }, index) => (
                <Cell
                  key={key}
                  fill={entry?.color || safeColors[index % safeColors.length]}
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }

  const ChartComponent =
    type === "area" ? AreaChart : type === "bar" ? BarChart : LineChart;
  const DataComponent = type === "area" ? Area : type === "bar" ? Bar : Line;
  const isVertical = safeLayout === "vertical";

  return (
    <div
      className={`chart-container ${className}`.trim()}
      style={{ width: "100%", height: safeHeight }}
      role="img"
      aria-label={accessibleName}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ChartComponent data={safeData} layout={safeLayout}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
          {isVertical ? (
            <>
              <XAxis type="number" stroke="var(--text-color-secondary)" />
              <YAxis
                dataKey={resolvedXAxis}
                type="category"
                stroke="var(--text-color-secondary)"
              />
            </>
          ) : (
            <>
              <XAxis
                dataKey={resolvedXAxis}
                stroke="var(--text-color-secondary)"
              />
              <YAxis stroke="var(--text-color-secondary)" />
            </>
          )}
          <Tooltip
            contentStyle={{
              backgroundColor: "var(--bsm-surface-raised)",
              border: "1px solid var(--border-color)",
              color: "var(--text-color)",
            }}
            labelStyle={{ color: "var(--text-color-secondary)" }}
          />
          {showLegend && <Legend />}
          {keyedItems(safeSeries).map(({ item: entry, key }, index) => {
            const color = entry.color || safeColors[index % safeColors.length];
            const seriesProps =
              type === "bar"
                ? {
                    dataKey: entry.dataKey,
                    fill: color,
                    name: entry.name || entry.dataKey,
                    isAnimationActive: false,
                  }
                : {
                    type: "monotone",
                    dataKey: entry.dataKey,
                    stroke: color,
                    fill: color,
                    name: entry.name || entry.dataKey,
                    dot: false,
                    isAnimationActive: false,
                  };
            return <DataComponent key={key} {...seriesProps} />;
          })}
        </ChartComponent>
      </ResponsiveContainer>
    </div>
  );
}

export default PluginChart;
