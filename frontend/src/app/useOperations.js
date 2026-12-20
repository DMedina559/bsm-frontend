import { useSyncExternalStore } from "react";
import { operationCoordinator } from "./operationCoordinator";
const subscribe = (notify) => operationCoordinator.subscribe(notify);
export function useOperations() {
  return useSyncExternalStore(
    subscribe,
    operationCoordinator.list,
    operationCoordinator.list,
  );
}
