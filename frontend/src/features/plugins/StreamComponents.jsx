import {
  use,
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { useWebSocket } from "../../contexts/WebSocketContext";
import { ComponentRegistry } from "./componentRegistry";
import { PluginStreamSimulatorContext } from "./streamSimulator";

// Append streams consume every frame, independently of React's render batching.
function usePluginStream(topic, receive) {
  const simulatorBus = use(PluginStreamSimulatorContext);
  const { addMessageListener } = useWebSocket({
    optional: Boolean(simulatorBus),
  });
  const receiverRef = useRef(receive);
  useLayoutEffect(() => {
    receiverRef.current = receive;
  });
  useEffect(() => {
    if (!topic) return;
    const unsubscribers = [];
    if (typeof addMessageListener === "function") {
      unsubscribers.push(
        addMessageListener((message) => {
          if (message.topic === topic) receiverRef.current(message);
        }),
      );
    }
    if (simulatorBus && typeof simulatorBus.addMessageListener === "function") {
      unsubscribers.push(
        simulatorBus.addMessageListener((message) => {
          if (message.topic === topic) receiverRef.current(message);
        }),
      );
    }
    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe?.());
    };
  }, [topic, addMessageListener, simulatorBus]);
}

const EMPTY = [];
const MAX_LOG_LINES = 1000;
let nextLogEntryId = 0;

function makeLogEntries(items) {
  return items.map((text) => {
    nextLogEntryId += 1;
    return { key: `log-${nextLogEntryId}`, text };
  });
}

function formatLogChunk(data) {
  if (typeof data === "string") {
    const parts = data.split("\n");
    if (parts.at(-1) === "") parts.pop();
    return parts;
  }
  if (data == null) return [];
  if (Array.isArray(data)) {
    return data.flatMap((entry) => formatLogChunk(entry));
  }
  if (typeof data === "object") {
    try {
      return [JSON.stringify(data)];
    } catch {
      return [String(data)];
    }
  }
  return [String(data)];
}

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
  const lastRawRef = useRef(safeInitial);
  const lastSerializedRef = useRef(null);
  const [data, setData] = useState(() => safeInitial.slice(-limit));

  useEffect(() => {
    if (
      safeInitial === lastRawRef.current &&
      lastSerializedRef.current !== null
    ) {
      return;
    }
    const serialized = JSON.stringify(safeInitial);
    lastRawRef.current = safeInitial;
    if (lastSerializedRef.current === null) {
      lastSerializedRef.current = serialized;
      return;
    }
    if (lastSerializedRef.current === serialized) return;
    lastSerializedRef.current = serialized;
    setData(safeInitial.slice(-limit));
  }, [safeInitial, limit]);

  usePluginStream(socketTopic, (message) => {
    if (message.data === undefined) return;
    const incoming = message.data;
    setData((previous) => {
      const incomingPoints = Array.isArray(incoming) ? incoming : [incoming];
      const next =
        updateMode === "replace"
          ? incomingPoints
          : [...previous, ...incomingPoints];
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
  const lastRawRef = useRef(safeInitial);
  const lastSerializedRef = useRef(null);
  const [entries, setEntries] = useState(() =>
    makeLogEntries(formatLogChunk(safeInitial).slice(-MAX_LOG_LINES)),
  );

  useEffect(() => {
    if (
      safeInitial === lastRawRef.current &&
      lastSerializedRef.current !== null
    ) {
      return;
    }
    const serialized = JSON.stringify(safeInitial);
    lastRawRef.current = safeInitial;
    if (lastSerializedRef.current === null) {
      lastSerializedRef.current = serialized;
      return;
    }
    if (lastSerializedRef.current === serialized) return;
    lastSerializedRef.current = serialized;
    setEntries(
      makeLogEntries(formatLogChunk(safeInitial).slice(-MAX_LOG_LINES)),
    );
  }, [safeInitial]);

  usePluginStream(socketTopic, (message) => {
    if (message.data === undefined) return;
    const incoming = formatLogChunk(message.data);
    if (incoming.length === 0) return;
    const newEntries = makeLogEntries(incoming);
    setEntries((previous) =>
      [...previous, ...newEntries].slice(-MAX_LOG_LINES),
    );
  });

  const lines = useMemo(() => entries.map((entry) => entry.text), [entries]);
  return (
    <ComponentRegistry.LogViewer lines={lines} entries={entries} {...props} />
  );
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
    if (message.data === undefined) return;
    if (!dataKey) {
      if (
        typeof message.data === "string" ||
        typeof message.data === "number" ||
        typeof message.data === "boolean"
      ) {
        setValue(message.data);
      }
      return;
    }
    let next = message.data;
    for (const key of dataKey.split(".")) {
      if (
        next != null &&
        typeof next === "object" &&
        Object.hasOwn(next, key)
      ) {
        next = next[key];
      } else {
        next = undefined;
        break;
      }
    }
    if (next !== undefined) {
      if (next !== null && typeof next === "object") {
        try {
          setValue(JSON.stringify(next));
        } catch {
          setValue(String(next));
        }
      } else {
        setValue(next);
      }
    }
  });

  return <ComponentRegistry.StatCard value={value} {...props} />;
};
