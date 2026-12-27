import { keyedItems } from "../../utils/keyedItems";
import { labelFor, displayValue, fieldValue } from "./format";

const MONO_KEY_PATTERN =
  /(^|_)(id|version|hash|code|path|url|sha|digest|token|pid|port)$/i;

export default function DiagnosticDetails({
  value,
  name = "Observations",
  depth = 0,
}) {
  if (value === null || value === undefined)
    return (
      <p className="diagnostic-empty">
        The provider did not return observations.
      </p>
    );
  if (Array.isArray(value)) {
    if (!value.length) return <p className="diagnostic-empty">No entries.</p>;
    return (
      <div className="diagnostic-entries">
        {keyedItems(value).map(({ item: entry, key }, index) =>
          typeof entry === "object" && entry !== null ? (
            <details key={key} className="diagnostic-record">
              <summary>
                <span className="diagnostic-record-title">
                  {(entry.listener_id
                    ? `${entry.listener_id} · ${entry.owner}`
                    : null) ??
                    entry.name ??
                    entry.server_name ??
                    entry.operation ??
                    entry.id ??
                    entry.event_id ??
                    entry.subsystem ??
                    `Entry ${index + 1}`}
                </span>
              </summary>
              <div className="diagnostic-record-body">
                <DiagnosticDetails value={entry} depth={depth + 1} />
              </div>
            </details>
          ) : (
            <p key={key}>{displayValue(entry)}</p>
          ),
        )}
      </div>
    );
  }
  if (typeof value !== "object") return <p>{displayValue(value)}</p>;
  const scalars = Object.entries(value).filter(
    ([key, item]) =>
      key !== "kind" && (item === null || typeof item !== "object"),
  );
  const nested = Object.entries(value).filter(
    ([, item]) => item !== null && typeof item === "object",
  );
  return (
    <div className="diagnostic-details">
      {!!scalars.length && (
        <dl className="diagnostic-values" aria-label={name}>
          {scalars.map(([key, item]) => {
            const isEmpty = item === null || item === undefined || item === "";
            const isMono = !isEmpty && MONO_KEY_PATTERN.test(key);
            return (
              <div key={key}>
                <dt>{labelFor(key)}</dt>
                <dd
                  className={
                    isEmpty ? "is-empty" : isMono ? "is-mono" : undefined
                  }
                >
                  {fieldValue(key, item)}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
      {nested.map(([key, item]) => (
        <details key={key} className="diagnostic-record">
          <summary>
            <span className="diagnostic-record-title">{labelFor(key)}</span>
            {Array.isArray(item) && (
              <span className="diagnostic-record-count">{item.length}</span>
            )}
          </summary>
          <div className="diagnostic-record-body">
            {depth < 8 ? (
              <DiagnosticDetails
                value={item}
                name={labelFor(key)}
                depth={depth + 1}
              />
            ) : (
              <p className="diagnostic-empty">
                Further nested details are available in the support report.
              </p>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}
