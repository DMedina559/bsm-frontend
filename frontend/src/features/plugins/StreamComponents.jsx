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

function safeSerialize(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return null;
  }
}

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
    if (simulatorBus && typeof simulatorBus.addMessageListener === "function") {
      // Isolate simulated Playground streams from live backend WebSocket frames.
      unsubscribers.push(
        simulatorBus.addMessageListener((message) => {
          if (message.topic === topic) receiverRef.current(message);
        }),
      );
    } else if (typeof addMessageListener === "function") {
      unsubscribers.push(
        addMessageListener((message) => {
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
  const lastTopicRef = useRef(socketTopic);
  const [data, setData] = useState(() => safeInitial.slice(-limit));

  useEffect(() => {
    const topicChanged = lastTopicRef.current !== socketTopic;
    if (topicChanged) {
      lastTopicRef.current = socketTopic;
      lastRawRef.current = safeInitial;
      lastSerializedRef.current = safeSerialize(safeInitial);
      setData(safeInitial.slice(-limit));
      return;
    }
    if (
      safeInitial === lastRawRef.current &&
      lastSerializedRef.current !== null
    ) {
      setData((previous) =>
        previous.length > limit ? previous.slice(-limit) : previous,
      );
      return;
    }
    const serialized = safeSerialize(safeInitial);
    lastRawRef.current = safeInitial;
    if (lastSerializedRef.current === null) {
      lastSerializedRef.current = serialized;
      return;
    }
    if (serialized !== null && lastSerializedRef.current === serialized) {
      setData((previous) =>
        previous.length > limit ? previous.slice(-limit) : previous,
      );
      return;
    }
    lastSerializedRef.current = serialized;
    setData(safeInitial.slice(-limit));
  }, [safeInitial, limit, socketTopic]);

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

  return <ComponentRegistry.Chart {...props} data={data} />;
};

export const LogViewerWrapper = ({
  socketTopic,
  lines: initialLines = EMPTY,
  ...props
}) => {
  const safeProps = { ...props };
  delete safeProps.entries;
  const safeInitial = Array.isArray(initialLines) ? initialLines : EMPTY;
  const lastRawRef = useRef(safeInitial);
  const lastSerializedRef = useRef(null);
  const lastTopicRef = useRef(socketTopic);
  const [entries, setEntries] = useState(() =>
    makeLogEntries(formatLogChunk(safeInitial).slice(-MAX_LOG_LINES)),
  );

  useEffect(() => {
    const topicChanged = lastTopicRef.current !== socketTopic;
    if (topicChanged) {
      lastTopicRef.current = socketTopic;
      lastRawRef.current = safeInitial;
      lastSerializedRef.current = safeSerialize(safeInitial);
      setEntries(
        makeLogEntries(formatLogChunk(safeInitial).slice(-MAX_LOG_LINES)),
      );
      return;
    }
    if (
      safeInitial === lastRawRef.current &&
      lastSerializedRef.current !== null
    ) {
      return;
    }
    const serialized = safeSerialize(safeInitial);
    lastRawRef.current = safeInitial;
    if (lastSerializedRef.current === null) {
      lastSerializedRef.current = serialized;
      return;
    }
    if (serialized !== null && lastSerializedRef.current === serialized) return;
    lastSerializedRef.current = serialized;
    setEntries(
      makeLogEntries(formatLogChunk(safeInitial).slice(-MAX_LOG_LINES)),
    );
  }, [safeInitial, socketTopic]);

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
    <ComponentRegistry.LogViewer
      {...safeProps}
      lines={lines}
      entries={entries}
    />
  );
};

export const StatCardWrapper = ({
  socketTopic,
  value: initialValue,
  dataKey,
  ...props
}) => {
  const [value, setValue] = useState(initialValue);
  useEffect(() => setValue(initialValue), [initialValue, dataKey, socketTopic]);

  usePluginStream(socketTopic, (message) => {
    if (message.data === undefined) return;
    if (typeof dataKey !== "string" || !dataKey) {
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

  return <ComponentRegistry.StatCard {...props} value={value} />;
};
