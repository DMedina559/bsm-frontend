import { useLiveSubscription } from "@bedrock-server-manager/react/useLiveSubscription";
import { useAccess } from "./useAccess";
import { useWebSocket } from "../contexts/WebSocketContext";
import { useResourceQuery } from "./resourceQueries";

export function useApplicationMetrics(enabled = true) {
  const { can } = useAccess();
  enabled = enabled && can("get_application_metrics");
  const { isConnected, subscribe, unsubscribe } = useWebSocket();
  const query = useResourceQuery("applicationMetrics", undefined, {
    enabled,
    refetchInterval: enabled ? (isConnected ? 30000 : 3000) : false,
    refetchIntervalInBackground: false,
    retry: false,
  });
  useLiveSubscription({
    enabled,
    isConnected,
    topic: "application-metrics",
    subscribe,
    unsubscribe,
    refetch: query.refetch,
  });
  return { ...query, isLive: isConnected };
}
