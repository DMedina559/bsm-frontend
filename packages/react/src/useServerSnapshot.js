import { useCallback, useMemo, useSyncExternalStore } from "react";
import { hashKey, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@bedrock-server-manager/runtime/queryKeys";

/**
 * Observe one accepted fleet entry from the TanStack Query cache without
 * changing the query's request owner.
 * @param {{ name: string, identity: unknown, sessionGeneration?: number }} options
 */
export function useServerSnapshot({ name, identity, sessionGeneration = 0 }) {
  const client = useQueryClient();
  const key = useMemo(
    () => [
      ...queryKeys.servers(),
      { identity, generation: sessionGeneration ?? 0 },
    ],
    [identity, sessionGeneration],
  );
  const keyHash = hashKey(key);
  const subscribe = useCallback(
    (listener) =>
      client.getQueryCache().subscribe((event) => {
        if (event.query.queryHash === keyHash) listener();
      }),
    [client, keyHash],
  );
  const read = useCallback(
    () =>
      /** @type {{ servers?: Array<{ name: string }> } | undefined} */ (
        client.getQueryData(key)
      )?.servers?.find((server) => server.name === name),
    [client, key, name],
  );
  return useSyncExternalStore(subscribe, read, read);
}
