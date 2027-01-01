export interface MetricUnitsPreference {
  memory?: string;
  rate?: string;
  precision?: number;
  duration?: string;
}

export interface MetricFormatter {
  units: Required<MetricUnitsPreference>;
  number: (value: number, suffix?: string, digits?: number) => string;
  duration: (ms: number) => string;
  bytes: (value: number) => string;
  memory: (mib: number) => string;
  scale: (
    values: number[],
    kind: "memory" | "rate",
  ) => { unit: string; factor: number };
}

export function useMetricFormatter(
  units?: MetricUnitsPreference,
): MetricFormatter;
