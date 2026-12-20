import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { useWebSocket } from "../../contexts/WebSocketContext";
import { ComponentRegistry } from "./componentRegistry";

// Append streams consume every frame, independently of React's render batching.
function usePluginStream(topic, receive) {
  const { addMessageListener } = useWebSocket();
  const receiverRef = useRef(receive);
  useLayoutEffect(() => {
    receiverRef.current = receive;
  });
  useEffect(() => {
    if (!topic) return;
    return addMessageListener((message) => {
      if (message.topic === topic) receiverRef.current(message);
    });
  }, [topic, addMessageListener]);
}
const EMPTY = [];
export const ChartWrapper = ({
  socketTopic,
  data: initialData = EMPTY,
  updateMode = "append",
  maxPoints = 20,
  ...props
}) => {
  const limit =
    Number.isSafeInteger(maxPoints) && maxPoints > 0 ? maxPoints : 20;
  const safeInitial = Array.isArray(initialData) ? initialData : EMPTY;
  const serializedInitial = JSON.stringify(safeInitial);
  const lastInitialRef = useRef(serializedInitial);
  const [data, setData] = useState(() => safeInitial.slice(-limit));
  useEffect(() => {
    if (lastInitialRef.current === serializedInitial) return;
    lastInitialRef.current = serializedInitial;
    setData(safeInitial.slice(-limit));
  }, [serializedInitial, safeInitial, limit]);
  usePluginStream(socketTopic, (message) => {
    if (message.data === undefined) return;
    const incoming = message.data;
    setData((previous) => {
      const next = Array.isArray(incoming)
        ? incoming
        : updateMode === "replace"
          ? [incoming]
          : [...previous, incoming];
      return next.slice(-limit);
    });
  });
  return <ComponentRegistry.Chart data={data} {...props} />;
};
export const LogViewerWrapper = ({
  socketTopic,
  lines: initialLines = EMPTY,
  ...props
}) => {
  const safeInitial = Array.isArray(initialLines) ? initialLines : EMPTY;
  const serializedInitial = JSON.stringify(safeInitial);
  const lastInitialRef = useRef(serializedInitial);
  const [lines, setLines] = useState(() => safeInitial.slice(-1000));
  useEffect(() => {
    if (lastInitialRef.current === serializedInitial) return;
    lastInitialRef.current = serializedInitial;
    setLines(safeInitial.slice(-1000));
  }, [serializedInitial, safeInitial]);
  usePluginStream(socketTopic, (message) => {
    if (message.data === undefined) return;
    const incoming =
      typeof message.data === "string"
        ? message.data.split("\n")
        : [message.data];
    if (incoming.at(-1) === "") incoming.pop();
    setLines((previous) => [...previous, ...incoming].slice(-1000));
  });
  return <ComponentRegistry.LogViewer lines={lines} {...props} />;
};
export const StatCardWrapper = ({
  socketTopic,
  value: initialValue,
  dataKey,
  ...props
}) => {
  const [value, setValue] = useState(initialValue);
  useEffect(() => setValue(initialValue), [initialValue, dataKey]);
  usePluginStream(socketTopic, (message) => {
    if (!dataKey) return;
    let next = message.data;
    for (const key of dataKey.split(".")) {
      if (next != null && typeof next === "object" && Object.hasOwn(next, key))
        next = next[key];
      else {
        next = undefined;
        break;
      }
    }
    if (next !== undefined) setValue(next);
  });
  return <ComponentRegistry.StatCard value={value} {...props} />;
};
