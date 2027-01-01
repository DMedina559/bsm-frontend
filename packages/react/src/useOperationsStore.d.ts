export interface OperationCoordinatorLike<T = Record<string, unknown>> {
  subscribe: (listener: () => void) => () => void;
  list: () => T[];
}

export function useOperationsStore<T = Record<string, unknown>>(
  coordinator: OperationCoordinatorLike<T>,
): T[];
