import { useMemo } from "react";
import {
  DEFAULT_METRIC_UNITS,
  byteScale,
  formatByteValue,
} from "@bedrock-server-manager/domain/metricUnits";

/**
 * Build memoized metric formatting helpers from a metric-units preference object.
 * @param {{ memory?: string, rate?: string, precision?: number, duration?: string }} [units]
 */
export function useMetricFormatter(units = DEFAULT_METRIC_UNITS) {
  return useMemo(() => {
    const resolved = { ...DEFAULT_METRIC_UNITS, ...units };
    return {
      units: resolved,
      number: (value, suffix = "", digits = resolved.precision) =>
        Number.isFinite(value) ? `${value.toFixed(digits)}${suffix}` : "—",
      duration: (ms) =>
        Number.isFinite(ms)
          ? `${(ms / (resolved.duration === "s" ? 1000 : 1)).toFixed(resolved.precision)} ${resolved.duration}`
          : "—",
      bytes: (value) =>
        formatByteValue(
          Number.isFinite(value) ? value : null,
          resolved.memory,
          resolved.precision,
        ),
      memory: (mib) =>
        formatByteValue(
          Number.isFinite(mib) ? mib * 1024 ** 2 : null,
          resolved.memory,
          resolved.precision,
        ),
      scale: (values, kind) =>
        byteScale(
          Math.max(0, ...values.filter(Number.isFinite)),
          resolved[kind],
        ),
    };
  }, [units]);
}
