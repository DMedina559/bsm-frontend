import { useAccess } from "./useAccess";
import { useEffect, useRef } from "react";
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
  const { refetch } = query;
  const hasMountedRef = useRef(false);
  useEffect(() => {
    const isInitialMount = !hasMountedRef.current;
    hasMountedRef.current = true;
    if (!enabled) return;
    if (!isConnected) {
      if (!isInitialMount) void refetch();
      return;
    }
    subscribe("application-metrics");
    if (!isInitialMount) void refetch();
    return () => unsubscribe("application-metrics");
  }, [enabled, isConnected, subscribe, unsubscribe, refetch]);
  return { ...query, isLive: isConnected };
}
