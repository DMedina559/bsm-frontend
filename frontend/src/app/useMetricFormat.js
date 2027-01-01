import { useMetricFormatter } from "@bedrock-server-manager/react/useMetricFormatter";
import { DEFAULT_METRIC_UNITS } from "@bedrock-server-manager/domain/metricUnits";
import { usePreference } from "./usePreference";

export function useMetricFormat() {
  const [units] = usePreference("metricUnits", DEFAULT_METRIC_UNITS);
  return useMetricFormatter(units);
}
