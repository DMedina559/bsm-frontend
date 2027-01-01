import {
  useLiveSubscription,
  useMetricFormatter,
  useOperationsStore,
  useServerSnapshot,
  useStableCallback,
  useTimeFormatter,
  type MetricFormatter,
  type TimeFormatter,
} from "@bedrock-server-manager/react";

export function verifyHooks(
  subscribe: (topic: string) => void,
  unsubscribe: (topic: string) => void,
) {
  const stable = useStableCallback((x: number) => x + 1);
  const ops = useOperationsStore({ subscribe: () => () => {}, list: () => [] });
  const server = useServerSnapshot({ name: "survival", identity: "local" });
  const metrics: MetricFormatter = useMetricFormatter({ precision: 1 });
  const time: TimeFormatter = useTimeFormatter("UTC");
  useLiveSubscription({
    enabled: true,
    isConnected: true,
    topic: "application-metrics",
    subscribe,
    unsubscribe,
  });
  return { stable, ops, server, metrics, time };
}
