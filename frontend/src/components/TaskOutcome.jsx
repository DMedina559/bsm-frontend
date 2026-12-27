import { useState } from "react";
import { keyedItems } from "../utils/keyedItems";
import CopyButton from "./ui/CopyButton";
import "../styles/task-outcome.css";

const MAX_OUTCOME_DEPTH = 12;
const MONO_FIELD_PATTERN =
  /(^|_)(id|version|hash|code|path|url|xuid|ip|port)$/i;

function OutcomeValue({ value, depth = 0 }) {
  if (value === null || value === undefined)
    return <span className="task-value-empty">None</span>;
  if (depth >= MAX_OUTCOME_DEPTH) {
    return (
      <span>
        {typeof value === "object" ? JSON.stringify(value) : String(value)}
      </span>
    );
  }
  if (Array.isArray(value))
    return value.length ? (
      <ul className="task-value-list">
        {keyedItems(value).map(({ item, key }) => (
          <li key={key}>
            <OutcomeValue value={item} depth={depth + 1} />
          </li>
        ))}
      </ul>
    ) : (
      <span className="task-value-empty">No items</span>
    );
  if (typeof value === "object")
    return (
      <dl className="task-value-fields">
        {Object.entries(value).map(([key, item]) => (
          <div key={key}>
            <dt>{key.replace(/_/g, " ")}</dt>
            <dd
              className={MONO_FIELD_PATTERN.test(key) ? "is-mono" : undefined}
            >
              <OutcomeValue value={item} depth={depth + 1} />
            </dd>
          </div>
        ))}
      </dl>
    );
  return (
    <span>
      {typeof value === "boolean" ? (value ? "Yes" : "No") : String(value)}
    </span>
  );
}
export default function TaskOutcome({
  result,
  error,
  rawLabel = "View task outcome",
}) {
  const [rawOpen, setRawOpen] = useState(false);
  const hasResult = result !== null && result !== undefined;
  if (!hasResult && !error) return null;
  const rawJson = JSON.stringify(error ? { error, result } : result, null, 2);
  return (
    <div className="task-outcome">
      {result?.status === "partial" && (
        <p className="task-outcome-warning" role="status">
          Operation partially completed. Review the results before retrying.
        </p>
      )}
      {result?.status === "skipped" && (
        <p className="task-outcome-warning" role="status">
          Operation skipped.
        </p>
      )}
      {error && (
        <div className="task-outcome-error">
          <strong>
            {error.message ??
              (typeof error === "string" ? error : "Operation failed")}
          </strong>
          {error.code && (
            <p className="task-outcome-error-code">
              Error: <code>{error.code}</code>
            </p>
          )}
          {error.details != null && <OutcomeValue value={error.details} />}
        </div>
      )}
      {hasResult && <OutcomeValue value={result} />}
      <details
        className="task-outcome-raw"
        onToggle={(event) => setRawOpen(event.currentTarget.open)}
      >
        <summary>{rawLabel}</summary>
        <div className="task-outcome-raw-body">
          <div className="task-outcome-raw-toolbar">
            <span>JSON payload</span>
            {rawOpen && (
              <CopyButton value={rawJson} label="Copy JSON" size={13} />
            )}
          </div>
          <pre>{rawJson}</pre>
        </div>
      </details>
    </div>
  );
}
