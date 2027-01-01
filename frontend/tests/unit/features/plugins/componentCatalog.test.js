import Ajv from "ajv";
import { describe, it, expect } from "vitest";
import { ComponentRegistry } from "../../../../src/features/plugins/componentRegistry";
import { PLUGIN_ICONS } from "../../../../src/features/plugins/components/iconMap";
import {
  ACTION_COMPONENT_TYPES,
  ACTION_SPECS,
  COMPONENT_CATALOG,
  DISPLAY_COMPONENT_TYPES,
  INPUT_COMPONENT_TYPES,
  KNOWN_COMPONENT_TYPES,
  LAYOUT_COMPONENT_TYPES,
  PLUGIN_ICON_NAMES_LIST,
  RULE_OPERATORS_SPEC,
  applyPageEnvelopeSettings,
  buildComponentMarkdownDocs,
  buildComponentRegistryManifest,
  buildPluginPageJsonSchema,
  extractRawSocketTopics,
  insertComponentsIntoSchema,
  schemaToPythonDict,
} from "../../../../src/features/plugins/componentCatalog";
import {
  ACTION_COMPONENT_TYPES as RUNTIME_ACTION_COMPONENT_TYPES,
  ALLOWED_ACTION_TYPES,
  ALLOWED_RULE_KEYS,
  DISPLAY_COMPONENT_TYPES as RUNTIME_DISPLAY_COMPONENT_TYPES,
  INPUT_COMPONENT_TYPES as RUNTIME_INPUT_COMPONENT_TYPES,
  KNOWN_COMPONENT_TYPES as RUNTIME_KNOWN_COMPONENT_TYPES,
  LAYOUT_COMPONENT_TYPES as RUNTIME_LAYOUT_COMPONENT_TYPES,
  PLUGIN_ICON_NAMES_LIST as RUNTIME_PLUGIN_ICON_NAMES_LIST,
} from "../../../../src/features/plugins/pluginRuntimeConstants";
import { validatePluginSchema } from "../../../../src/features/plugins/pluginValidator";

describe("componentCatalog & registry parity", () => {
  it("maintains strict 1:1 parity between ComponentRegistry and COMPONENT_CATALOG", () => {
    const registryTypes = Object.keys(ComponentRegistry).sort();
    const catalogTypes = COMPONENT_CATALOG.map((c) => c.type).sort();

    expect(catalogTypes).toEqual(registryTypes);
    expect([...KNOWN_COMPONENT_TYPES].sort()).toEqual(registryTypes);
    expect([...RUNTIME_KNOWN_COMPONENT_TYPES].sort()).toEqual(registryTypes);
    expect([...LAYOUT_COMPONENT_TYPES].sort()).toEqual(
      [...RUNTIME_LAYOUT_COMPONENT_TYPES].sort(),
    );
    expect([...INPUT_COMPONENT_TYPES].sort()).toEqual(
      [...RUNTIME_INPUT_COMPONENT_TYPES].sort(),
    );
    expect([...DISPLAY_COMPONENT_TYPES].sort()).toEqual(
      [...RUNTIME_DISPLAY_COMPONENT_TYPES].sort(),
    );
    expect([...ACTION_COMPONENT_TYPES].sort()).toEqual(
      [...RUNTIME_ACTION_COMPONENT_TYPES].sort(),
    );
  });

  it("maintains strict 1:1 parity across PLUGIN_ICONS, runtime constants, actions, and rule keys", () => {
    const iconMapKeys = Object.keys(PLUGIN_ICONS).sort();
    expect([...PLUGIN_ICON_NAMES_LIST].sort()).toEqual(iconMapKeys);
    expect([...RUNTIME_PLUGIN_ICON_NAMES_LIST].sort()).toEqual(iconMapKeys);

    expect([...ALLOWED_ACTION_TYPES].sort()).toEqual(
      ACTION_SPECS.map((spec) => spec.type).sort(),
    );

    const expectedRuleKeys = RULE_OPERATORS_SPEC.map((spec) => spec.key).sort();
    expect([...ALLOWED_RULE_KEYS].sort()).toEqual(expectedRuleKeys);
  });

  it("ships a valid, warning-free snippet for every catalog component", () => {
    const ajv = new Ajv({ allErrors: true, strict: true });
    const validateJsonSchema = ajv.compile(buildPluginPageJsonSchema());

    for (const comp of COMPONENT_CATALOG) {
      const result = validatePluginSchema(comp.snippet);
      expect(
        result.valid,
        `${comp.type} snippet failed schema validation: ${JSON.stringify(result.errors)}`,
      ).toBe(true);
      expect(
        result.warnings,
        `${comp.type} snippet emitted warnings: ${JSON.stringify(result.warnings)}`,
      ).toEqual([]);

      const okJsonSchema = validateJsonSchema(comp.snippet);
      expect(
        okJsonSchema,
        `${comp.type} snippet failed Draft-07 JSON Schema: ${JSON.stringify(validateJsonSchema.errors)}`,
      ).toBe(true);
    }
  });

  it("builds a complete developer registry manifest and Markdown reference", () => {
    const manifest = buildComponentRegistryManifest();
    expect(manifest.specName).toBe("bsm-plugin-ui-component-registry");
    expect(manifest.counts.components).toBe(COMPONENT_CATALOG.length);
    expect(manifest.icons).toEqual(PLUGIN_ICON_NAMES_LIST);

    const markdown = buildComponentMarkdownDocs();
    expect(markdown).toContain("# BSM Dynamic Plugin UI Component Reference");
    expect(markdown).toContain("### `CopyField`");
    expect(markdown).toContain("### `TagList`");
    expect(markdown).toContain("### `toast`");
    expect(markdown).toContain("(`<dl>`)");
  });

  it("inserts components into arrays, envelopes, and containers with unique IDs", () => {
    const starter = insertComponentsIntoSchema(null, ["Input", "Button"], {
      mode: "replace",
      wrapInEnvelope: true,
    });
    expect(starter.title).toBe("Custom Plugin Page");
    expect(starter.body).toHaveLength(2);

    // Insert a second Input and confirm its id is uniquified
    const appended = insertComponentsIntoSchema(starter, ["Input"], {
      mode: "append",
    });
    expect(appended.body).toHaveLength(3);
    const ids = appended.body
      .filter((node) => node.type === "Input")
      .map((node) => node.props.id);
    expect(new Set(ids).size).toBe(2);

    // Append into a single Container root node
    const containerRoot = {
      type: "Container",
      children: [{ type: "Text", props: { content: "Hi" } }],
    };
    const updatedContainer = insertComponentsIntoSchema(
      containerRoot,
      ["Badge", "CopyField"],
      { mode: "append" },
    );
    expect(updatedContainer.type).toBe("Container");
    expect(updatedContainer.children).toHaveLength(3);
  });

  it("converts JSON schemas to valid Python dict syntax", () => {
    const py = schemaToPythonDict({
      type: "Switch",
      props: { id: "enabled", defaultChecked: true, empty: null, off: false },
    });
    expect(py).toContain('"defaultChecked": True');
    expect(py).toContain('"empty": None');
    expect(py).toContain('"off": False');
  });

  it("applies page envelope settings, extracts raw socket topics, and auto-wires streaming widgets", () => {
    const built = insertComponentsIntoSchema(null, ["LogViewer", "StatCard"], {
      mode: "replace",
      wrapInEnvelope: true,
      attachSocketTopic: true,
      pageMeta: {
        title: "Live Telemetry",
        description: "Streams server metrics and logs",
        refreshInterval: 30,
        websocketSubscriptions: [
          "plugin:demo:{server}:logs",
          "plugin:demo:{server}:stats",
        ],
        initialValues: { verbose: true },
      },
    });

    expect(built.title).toBe("Live Telemetry");
    expect(built.description).toBe("Streams server metrics and logs");
    expect(built.refreshInterval).toBe(30);
    expect(built.websocketSubscriptions).toEqual([
      "plugin:demo:{server}:logs",
      "plugin:demo:{server}:stats",
    ]);
    expect(built.initialValues).toEqual({ verbose: true });
    expect(built.body[0].props.socketTopic).toBe("plugin:demo:{server}:logs");
    expect(built.body[1].props.socketTopic).toBe("plugin:demo:{server}:logs");
    expect(extractRawSocketTopics(built)).toEqual([
      "plugin:demo:{server}:logs",
      "plugin:demo:{server}:stats",
    ]);

    const upgraded = applyPageEnvelopeSettings(
      { type: "Card", props: { title: "Existing" } },
      {
        title: "Wrapped Page",
        websocketSubscriptions: ["plugin:custom:events"],
      },
    );
    expect(upgraded.title).toBe("Wrapped Page");
    expect(upgraded.websocketSubscriptions).toEqual(["plugin:custom:events"]);
    expect(upgraded.body).toEqual([
      { type: "Card", props: { title: "Existing" } },
    ]);

    // Legacy layout envelope stays a valid envelope when appending components
    const legacyUpdated = insertComponentsIntoSchema(
      { title: "Legacy", layout: [{ type: "Text", props: { content: "Hi" } }] },
      ["Badge"],
      { mode: "append" },
    );
    expect(legacyUpdated.title).toBe("Legacy");
    expect(legacyUpdated.layout).toHaveLength(2);

    // Duplicate Tabs insertion updates activeTab to match uniquified Tab id
    const twoTabs = insertComponentsIntoSchema(
      insertComponentsIntoSchema(null, ["Tabs"], {
        mode: "replace",
        wrapInEnvelope: true,
      }),
      ["Tabs"],
      { mode: "append" },
    );
    expect(twoTabs.body[1].props.activeTab).toBe(
      twoTabs.body[1].children[0].props.id,
    );
  });
});
