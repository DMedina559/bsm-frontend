import { useEffect, useRef } from "react";

/**
 * Subscribe to a WebSocket topic while connected and trigger a refetch on
 * reconnect or disconnect transitions after initial mount.
 * @param {{
 *   enabled?: boolean,
 *   isConnected: boolean,
 *   topic: string,
 *   subscribe: (topic: string) => void,
 *   unsubscribe: (topic: string) => void,
 *   refetch?: () => unknown,
 * }} options
 */
export function useLiveSubscription({
  enabled = true,
  isConnected,
  topic,
  subscribe,
  unsubscribe,
  refetch,
}) {
  const hasMountedRef = useRef(false);
  useEffect(() => {
    const isInitialMount = !hasMountedRef.current;
    hasMountedRef.current = true;
    if (!enabled || !topic) return;
    if (!isConnected) {
      if (!isInitialMount && refetch) void refetch();
      return;
    }
    subscribe(topic);
    if (!isInitialMount && refetch) void refetch();
    return () => unsubscribe(topic);
  }, [enabled, isConnected, topic, subscribe, unsubscribe, refetch]);
}
