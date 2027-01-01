export function useStableCallback<T extends (...args: any[]) => any>(
  callback: T,
): T;
