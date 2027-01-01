import { useOperationsStore } from "@bedrock-server-manager/react/useOperationsStore";
import { operationCoordinator } from "./operationCoordinator";

export function useOperations() {
  return useOperationsStore(operationCoordinator);
}
