import { defaultScheduler } from "./scheduler.js";

/** @param {Parameters<typeof import("./webSocketManager.d.ts").createWebSocketManagerModule>[0]} dependencies
 * @returns {ReturnType<typeof import("./webSocketManager.d.ts").createWebSocketManagerModule>} */
export function createWebSocketManagerModule({
  stateReconciler,
  resolveWebSocketUrl,
  logger,
  sessionRuntime,
  platform,
  diagnostics,
  scheduler = defaultScheduler,
}) {
  function createWebSocketManager({ onMessage, onState }) {
    let identity = null;
    let connectionTicket = null;
    let stopCurrent = () => {};
    const ref = (current) => ({ current });
    const socketRef = ref(null),
      authenticatedRef = ref(false),
      generation = ref(0);
    const retryTimer = ref(null),
      authTimer = ref(null),
      reconnectAttempts = ref(0);
    const subscriptions = ref(new Map());
    const connectRef = ref(null);
    let state = {
      isConnected: false,
      isFallback: false,
      connectionState: "disconnected",
    };
    const update = (patch) => {
      state = { ...state, ...patch };
      onState(state);
    };
    const setIsConnected = (isConnected) =>
      update({
        isConnected,
        connectionState: isConnected ? "connected" : "disconnected",
      });
    const setIsFallback = (isFallback) => update({ isFallback });
    const disconnect = () => {
      generation.current += 1;
      scheduler.clearTimeout(retryTimer.current);
      scheduler.clearTimeout(authTimer.current);
      authenticatedRef.current = false;
      setIsConnected(false);
      const socket = socketRef.current;
      socketRef.current = null;
      if (socket) {
        socket.onopen =
          socket.onmessage =
          socket.onerror =
          socket.onclose =
            null;
        socket.close();
      }
    };

    const connect = () => {
      if (identity === null || socketRef.current || !platform.isOnline())
        return;
      update({
        connectionState: reconnectAttempts.current
          ? "reconnecting"
          : "connecting",
      });
      const currentGeneration = generation.current;
      const session = stateReconciler.capture();
      connectionTicket = session;
      const retry = () => {
        if (generation.current !== currentGeneration) return;
        reconnectAttempts.current += 1;
        // Keep retrying while polling provides status after three failed connections.
        if (reconnectAttempts.current >= 3) setIsFallback(true);
        scheduler.clearTimeout(retryTimer.current);
        retryTimer.current = scheduler.setTimeout(
          () => connectRef.current?.(),
          Math.min(
            1000 * 2 ** Math.min(reconnectAttempts.current - 1, 5),
            30000,
          ) *
            (0.8 + scheduler.random() * 0.4),
        );
      };
      try {
        let rejected = false;
        const socket = platform.createWebSocket(resolveWebSocketUrl());
        socketRef.current = socket;
        const current = () =>
          generation.current === currentGeneration &&
          stateReconciler.current(session) &&
          socketRef.current === socket;
        socket.onopen = () => {
          if (!current()) return;
          update({ connectionState: "authenticating" });
          const token = platform.getToken();
          socket.send(
            JSON.stringify({ action: "authenticate", token: token || "" }),
          );
          authTimer.current = scheduler.setTimeout(() => {
            if (current() && !authenticatedRef.current) socket.close();
          }, 10000);
        };
        socket.onmessage = (event) => {
          if (!current()) return;
          try {
            const message = JSON.parse(event.data);
            if (
              message.status === "success" &&
              message.message === "Authenticated successfully"
            ) {
              scheduler.clearTimeout(authTimer.current);
              authenticatedRef.current = true;
              reconnectAttempts.current = 0;
              setIsConnected(true);
              setIsFallback(false);
              platform.connected();
              subscriptions.current.forEach((count, topic) => {
                if (count > 0)
                  socket.send(JSON.stringify({ action: "subscribe", topic }));
              });
              return;
            }
            if (!authenticatedRef.current) {
              if (message.status === "error") {
                rejected = true;
                update({ connectionState: "failed" });
                socket.close();
              }
              return;
            }
            if (
              message &&
              typeof message === "object" &&
              !Array.isArray(message)
            )
              onMessage(message, session);
          } catch (error) {
            diagnostics?.record("rejected", { reason: "malformed-frame" });
            logger.warn("[WebSocket] Invalid message", { error });
          }
        };
        socket.onclose = () => {
          if (!current()) return;
          scheduler.clearTimeout(authTimer.current);
          socketRef.current = null;
          authenticatedRef.current = false;
          setIsConnected(false);
          if (rejected) {
            update({ connectionState: "failed" });
            setIsFallback(true);
          } else retry();
        };
        socket.onerror = () => {
          if (current()) logger.warn("[WebSocket] Connection error");
        };
      } catch (error) {
        socketRef.current = null;
        logger.warn("[WebSocket] Connection could not be opened", { error });
        retry();
      }
    };

    const sendMessage = (message) => {
      if (authenticatedRef.current && socketRef.current?.readyState === 1)
        socketRef.current.send(JSON.stringify(message));
    };
    const reportSubscriptions = () =>
      diagnostics?.subscriptions(
        subscriptions.current.size,
        [...subscriptions.current.values()].reduce(
          (sum, count) => sum + count,
          0,
        ),
      );
    const subscribe = (topic) => {
      const count = subscriptions.current.get(topic) || 0;
      subscriptions.current.set(topic, count + 1);
      reportSubscriptions();
      if (count === 0) sendMessage({ action: "subscribe", topic });
    };
    const unsubscribe = (topic) => {
      const count = subscriptions.current.get(topic) || 0;
      if (count <= 1) {
        subscriptions.current.delete(topic);
        if (count) sendMessage({ action: "unsubscribe", topic });
      } else subscriptions.current.set(topic, count - 1);
      reportSubscriptions();
    };

    connectRef.current = connect;
    const reconnect = () => {
      disconnect();
      reconnectAttempts.current = 0;
      connect();
    };
    const online = () => {
      if (state.connectionState !== "failed") reconnect();
    };
    const offline = () => {
      disconnect();
      setIsFallback(true);
    };
    const visibility = () => {
      if (
        platform.isVisible() &&
        !socketRef.current &&
        state.connectionState !== "failed"
      )
        reconnect();
    };
    return {
      subscribe,
      unsubscribe,
      sendMessage,
      reconnect,
      start(nextIdentity) {
        stopCurrent();
        identity = nextIdentity;
        reconnectAttempts.current = 0;
        let stopped = false;
        const stopReset = sessionRuntime.onReset(() => stop());
        const stopEpoch = stateReconciler.onEpochChange(({ ticket }) => {
          if (ticket !== connectionTicket) reconnect();
        });
        platform.addEventListener("online", online);
        platform.addEventListener("offline", offline);
        platform.addEventListener("visibilitychange", visibility);
        const stop = () => {
          if (stopped) return;
          stopped = true;
          identity = null;
          disconnect();
          subscriptions.current.clear();
          reportSubscriptions();
          stopReset();
          stopEpoch();
          platform.removeEventListener("online", online);
          platform.removeEventListener("offline", offline);
          platform.removeEventListener("visibilitychange", visibility);
        };
        stopCurrent = stop;
        connect();
        return stop;
      },
    };
  }

  return { createWebSocketManager };
}
