import React from "react";

export function LoadingState({
  label = "Loading...",
  compact = false,
  className = "",
}) {
  return (
    <div
      className={`ui-loading-state${compact ? " ui-loading-state-compact" : ""}${className ? ` ${className}` : ""}`}
      role="status"
      aria-live="polite"
    >
      <span className="spinner" aria-hidden="true" />
      <span className="ui-loading-label">{label}</span>
    </div>
  );
}

export function Skeleton({ width, height, rounded = false, className = "" }) {
  const style = {};
  if (width !== undefined) style.width = width;
  if (height !== undefined) style.height = height;
  return (
    <span
      className={`ui-skeleton${rounded ? " ui-skeleton-rounded" : ""}${className ? ` ${className}` : ""}`}
      style={Object.keys(style).length ? style : undefined}
      aria-hidden="true"
    />
  );
}

export function CardGridSkeleton({ count = 4, label = "Loading servers..." }) {
  return (
    <div className="ui-skeleton-region" role="status" aria-label={label}>
      <span className="sr-only">{label}</span>
      <div className="ui-card-grid-skeleton">
        {Array.from({ length: count }, (_, idx) => (
          <div className="ui-skeleton-card" key={idx} aria-hidden="true">
            <div className="ui-skeleton-card-head">
              <Skeleton width="55%" height="18px" />
              <Skeleton width="68px" height="22px" rounded />
            </div>
            <Skeleton width="80%" height="13px" />
            <Skeleton width="65%" height="13px" />
            <div className="ui-skeleton-card-actions">
              <Skeleton width="76px" height="34px" />
              <Skeleton width="76px" height="34px" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TableSkeleton({
  rows = 5,
  columns = 4,
  label = "Loading table...",
}) {
  return (
    <div className="ui-skeleton-region" role="status" aria-label={label}>
      <span className="sr-only">{label}</span>
      <div className="ui-table-skeleton" aria-hidden="true">
        {Array.from({ length: rows }, (_, rowIdx) => (
          <div className="ui-table-skeleton-row" key={rowIdx}>
            {Array.from({ length: columns }, (_, colIdx) => (
              <Skeleton
                key={colIdx}
                height="14px"
                width={
                  colIdx === 0 ? "32%" : colIdx === columns - 1 ? "18%" : "22%"
                }
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default LoadingState;
