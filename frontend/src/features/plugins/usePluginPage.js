import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { request } from "../../api/transport";
import { useAuth } from "../../contexts/AuthContext";
import { useWebSocket } from "../../contexts/WebSocketContext";
import { getPreferenceIdentity } from "../../app/backendIdentity";
import { queryKeys } from "../../app/queryKeys";
import {
  captureStateRequest,
  reconcileResourceSnapshot,
} from "../../app/applicationState";
import {
  collectWebSocketTopics,
  normalizePageSchema,
  normalizePluginEndpoint,
} from "./pluginSchema";

export function usePluginPage({ url, parameters, server, inline }) {
  const { user, sessionGeneration } = useAuth();
  const identity = getPreferenceIdentity(user);
  const hasInline = inline !== undefined;
  const endpoint = useMemo(() => {
    const base = normalizePluginEndpoint(url);
    if (!base) return null;
    const result = new URL(base, window.location.origin);
    const baseKeys = new Set(result.searchParams.keys());
    new URLSearchParams(parameters).forEach((value, key) => {
      if (key !== "url" && !baseKeys.has(key))
        result.searchParams.append(key, value);
    });
    if (server && !result.searchParams.has("server"))
      result.searchParams.set("server", server);
    return result.pathname + result.search;
  }, [url, parameters, server]);
  const key = [
    ...queryKeys.pluginPage(endpoint, server),
    { identity, generation: sessionGeneration ?? 0 },
  ];
  const query = useQuery({
    queryKey: key,
    enabled: Boolean(endpoint) && !hasInline && identity !== null,
    queryFn: async ({ signal }) => {
      const ticket = captureStateRequest(signal);
      const data = await request(endpoint, { signal });
      if (!data || typeof data !== "object")
        throw new Error("Invalid page definition.");
      return reconcileResourceSnapshot(
        "pluginPage",
        endpoint,
        key,
        data,
        ticket,
      );
    },
    refetchInterval: (activeQuery) => {
      const { meta } = normalizePageSchema(activeQuery.state.data);
      const interval = Number(meta.refreshInterval);
      return Number.isFinite(interval) && interval > 0
        ? Math.max(1000, interval < 1000 ? interval * 1000 : interval)
        : false;
    },
  });
  const schema = hasInline ? inline : query.data;
  const { nodes: pageNodes, meta: pageMeta } = useMemo(
    () => normalizePageSchema(schema),
    [schema],
  );
  return {
    ...query,
    queryKey: key,
    endpoint,
    schema,
    pageNodes,
    pageMeta,
    canRefresh: Boolean(endpoint) && !hasInline,
    loading: !hasInline && Boolean(endpoint) && query.isPending,
    refreshing:
      !hasInline && Boolean(endpoint) && query.isFetching && !query.isPending,
    error: hasInline
      ? null
      : !endpoint
        ? url
          ? "Invalid schema URL"
          : "No schema URL provided"
        : query.error?.message,
    scope: hasInline ? "inline" : JSON.stringify(key),
  };
}

export function usePluginSubscriptions(
  schema,
  server,
  { enabled = true } = {},
) {
  const { isConnected, subscribe, unsubscribe } = useWebSocket();
  const topicsKey = JSON.stringify(collectWebSocketTopics(schema, server));
  useEffect(() => {
    if (!enabled || !isConnected) return;
    const topics = JSON.parse(topicsKey);
    topics.forEach(subscribe);
    return () => topics.forEach(unsubscribe);
  }, [enabled, isConnected, topicsKey, subscribe, unsubscribe]);
}
