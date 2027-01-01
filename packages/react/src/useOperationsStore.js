import { useCallback, useSyncExternalStore } from "react";

/**
 * Subscribe to a `@bedrock-server-manager/runtime` operation coordinator.
 * @param {{ subscribe: (listener: () => void) => () => void, list: () => any[] }} coordinator
 */
export function useOperationsStore(coordinator) {
  const subscribe = useCallback(
    (notify) => coordinator.subscribe(notify),
    [coordinator],
  );
  return useSyncExternalStore(subscribe, coordinator.list, coordinator.list);
}
