export interface LiveSubscriptionOptions {
  enabled?: boolean;
  isConnected: boolean;
  topic: string;
  subscribe: (topic: string) => void;
  unsubscribe: (topic: string) => void;
  refetch?: () => unknown;
}

export function useLiveSubscription(options: LiveSubscriptionOptions): void;
