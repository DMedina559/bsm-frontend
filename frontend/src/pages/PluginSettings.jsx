import { useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { draftRegistry } from "../app/draftRegistry";
import { useResourceQuery } from "../app/resourceQueries";
import QueryStatus from "../components/QueryStatus";
import PluginCredentialsEditor from "../features/plugins/PluginCredentialsEditor";
import PluginSettingsEditor from "../features/plugins/PluginSettingsEditor";
import { useDialog } from "../contexts/DialogContext";
export default function PluginSettings() {
  const query = useResourceQuery("plugins");
  const plugins = (query.data ?? []).filter(
    (plugin) => plugin.has_settings || plugin.has_credentials,
  );
  const [params, setParams] = useSearchParams();
  const tabRefs = useRef([]);
  const selectedPlugin =
    plugins.find((plugin) => plugin.name === params.get("plugin")) ??
    plugins[0];
  const selected = selectedPlugin?.name;
  const { confirmAction } = useDialog();
  async function select(name, focusIndex = null) {
    if (name !== selected && draftRegistry.dirty()) {
      if (!(await confirmAction("Discard unsaved plugin settings?")))
        return false;
    }
    setParams({ plugin: name });
    if (focusIndex !== null) tabRefs.current[focusIndex]?.focus();
    return true;
  }
  return (
    <div className="container">
      <div className="header">
        <h1>Plugin Settings</h1>
      </div>
      <QueryStatus query={query} />
      {plugins.length ? (
        <>
          <div className="tabs" role="tablist" aria-label="Plugins">
            {plugins.map((plugin, index) => (
              <button
                ref={(node) => {
                  tabRefs.current[index] = node;
                }}
                id={`plugin-tab-${index}`}
                key={plugin.name}
                type="button"
                role="tab"
                aria-selected={selected === plugin.name}
                aria-controls="plugin-settings-panel"
                tabIndex={selected === plugin.name ? 0 : -1}
                className={`tab-button ${selected === plugin.name ? "active" : ""}`}
                onClick={() => void select(plugin.name)}
                onKeyDown={(event) => {
                  let next;
                  if (event.key === "ArrowRight")
                    next = (index + 1) % plugins.length;
                  if (event.key === "ArrowLeft")
                    next = (index + plugins.length - 1) % plugins.length;
                  if (event.key === "Home") next = 0;
                  if (event.key === "End") next = plugins.length - 1;
                  if (next !== undefined) {
                    event.preventDefault();
                    void select(plugins[next].name, next);
                  }
                }}
              >
                {plugin.name}
              </button>
            ))}
          </div>
          <div
            id="plugin-settings-panel"
            role="tabpanel"
            aria-labelledby={`plugin-tab-${plugins.findIndex((plugin) => plugin.name === selected)}`}
          >
            {selectedPlugin?.has_settings && (
              <PluginSettingsEditor key={selected} name={selected} />
            )}
            {selectedPlugin?.has_credentials && (
              <PluginCredentialsEditor
                key={`${selected}-credentials`}
                name={selected}
              />
            )}
          </div>
        </>
      ) : (
        !query.isFetching && <p>No plugins provide settings or credentials.</p>
      )}
    </div>
  );
}
