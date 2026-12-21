import { describe, it, expect } from "vitest";
import {
  collectInitialFormState,
  collectWebSocketTopics,
  evaluateRule,
  normalizePageSchema,
  normalizePluginEndpoint,
  normalizeSelectOptions,
  resolveSocketTopic,
  validatePluginForm,
} from "../../../../src/features/plugins/pluginSchema";
import { validatePluginSchema } from "../../../../src/features/plugins/pluginValidator";

describe("pluginSchema utilities", () => {
  describe("normalizePluginEndpoint", () => {
    it("accepts safe same-origin paths and rejects external, backslash, or protocol-relative URLs", () => {
      expect(normalizePluginEndpoint("/api/plugins/demo/page")).toBe(
        "/api/plugins/demo/page",
      );
      expect(normalizePluginEndpoint("  /api/test?a=1  ")).toBe(
        "/api/test?a=1",
      );
      expect(normalizePluginEndpoint("api/relative")).toBe("/api/relative");
      expect(normalizePluginEndpoint("https://evil.example/steal")).toBeNull();
      expect(normalizePluginEndpoint("//evil.example/steal")).toBeNull();
      expect(normalizePluginEndpoint("javascript:alert(1)")).toBeNull();
      expect(normalizePluginEndpoint("/api\\..\\secret")).toBeNull();
      expect(normalizePluginEndpoint("")).toBeNull();
      expect(normalizePluginEndpoint(null)).toBeNull();
    });
  });

  describe("normalizePageSchema", () => {
    it("supports arrays, single root nodes, and page envelopes", () => {
      const arrayResult = normalizePageSchema([
        { type: "Text", props: { content: "Hi" } },
      ]);
      expect(arrayResult.nodes).toHaveLength(1);
      expect(arrayResult.meta).toEqual({});

      const nodeResult = normalizePageSchema({
        type: "Container",
        props: {
          refreshInterval: 10,
          websocketSubscriptions: ["metrics:{server}"],
        },
        children: [],
      });
      expect(nodeResult.nodes.type).toBe("Container");
      expect(nodeResult.meta.refreshInterval).toBe(10);
      expect(nodeResult.meta.websocketSubscriptions).toEqual([
        "metrics:{server}",
      ]);

      const envelopeResult = normalizePageSchema({
        title: "Plugin Dashboard",
        description: "Live overview",
        refreshInterval: 15,
        websocketSubscriptions: ["events:global"],
        initialValues: { mode: "fast" },
        body: [{ type: "Text", props: { content: "Body" } }],
      });
      expect(envelopeResult.meta.title).toBe("Plugin Dashboard");
      expect(envelopeResult.meta.description).toBe("Live overview");
      expect(envelopeResult.meta.refreshInterval).toBe(15);
      expect(envelopeResult.meta.initialValues).toEqual({ mode: "fast" });
      expect(envelopeResult.nodes).toHaveLength(1);
    });
  });

  describe("normalizeSelectOptions", () => {
    it("normalizes shorthand strings, numbers, and label/value objects", () => {
      expect(
        normalizeSelectOptions([
          "alpha",
          42,
          { label: "Beta", value: "b" },
          { value: "gamma", disabled: true },
          null,
        ]),
      ).toEqual([
        { label: "alpha", value: "alpha" },
        { label: "42", value: "42" },
        { label: "Beta", value: "b", disabled: false },
        { label: "gamma", value: "gamma", disabled: true },
      ]);
    });
  });

  describe("collectInitialFormState", () => {
    it("seeds defaults from envelope initialValues and nested form controls", () => {
      const schema = {
        initialValues: { mode: "safe", preset: "default" },
        body: [
          {
            type: "Card",
            children: [
              {
                type: "Input",
                props: { id: "host", defaultValue: "localhost" },
              },
              {
                type: "Select",
                props: { id: "mode", options: ["safe", "fast"] },
              },
              {
                type: "Select",
                props: { id: "tier", value: "pro", options: ["free", "pro"] },
              },
              {
                type: "Switch",
                props: { id: "enabled", defaultChecked: true },
              },
              {
                type: "Checkbox",
                props: { name: "accept" },
              },
              {
                type: "Slider",
                props: { id: "limit", min: 5, max: 20 },
              },
            ],
          },
        ],
      };

      expect(collectInitialFormState(schema)).toEqual({
        mode: "safe",
        preset: "default",
        tier: "pro",
        host: "localhost",
        enabled: true,
        accept: false,
        limit: 5,
      });
    });
  });

  describe("resolveSocketTopic & collectWebSocketTopics", () => {
    it("resolves {server} placeholders and skips server-scoped topics when server is empty", () => {
      expect(
        resolveSocketTopic("plugin:{server}:logs:{server}", "Survival"),
      ).toBe("plugin:Survival:logs:Survival");
      expect(resolveSocketTopic("plugin:{server}:logs", "")).toBeNull();
      expect(resolveSocketTopic("plugin:global", "")).toBe("plugin:global");
    });

    it("collects deduplicated topics from root websocketSubscriptions and nested socketTopic props", () => {
      const schema = {
        websocketSubscriptions: ["metrics:{server}", "global:status"],
        body: [
          {
            type: "Card",
            children: [
              { type: "LogViewer", props: { socketTopic: "logs:{server}" } },
              { type: "StatCard", props: { socketTopic: "metrics:{server}" } },
            ],
          },
        ],
      };

      expect(collectWebSocketTopics(schema, "Survival")).toEqual([
        "metrics:Survival",
        "global:status",
        "logs:Survival",
      ]);
      expect(collectWebSocketTopics(schema, "")).toEqual(["global:status"]);
    });
  });

  describe("evaluateRule", () => {
    const state = {
      enabled: true,
      count: 10,
      role: "admin",
      tags: ["beta", "ops"],
      note: "hello world",
      emptyStr: "",
    };

    it("evaluates equality, membership, numeric comparisons, contains, and isEmpty", () => {
      expect(evaluateRule({ field: "enabled", equals: true }, state)).toBe(
        true,
      );
      expect(evaluateRule({ field: "role", notEquals: "guest" }, state)).toBe(
        true,
      );
      expect(evaluateRule({ field: "role", in: ["admin", "mod"] }, state)).toBe(
        true,
      );
      expect(
        evaluateRule({ field: "role", notIn: ["guest", "banned"] }, state),
      ).toBe(true);
      expect(evaluateRule({ field: "count", gt: 5, lte: 10 }, state)).toBe(
        true,
      );
      expect(evaluateRule({ field: "count", gt: 10 }, state)).toBe(false);
      expect(evaluateRule({ field: "count", gte: 10, lt: 12 }, state)).toBe(
        true,
      );
      expect(evaluateRule({ field: "tags", contains: "ops" }, state)).toBe(
        true,
      );
      expect(evaluateRule({ field: "note", contains: "world" }, state)).toBe(
        true,
      );
      expect(evaluateRule({ field: "emptyStr", isEmpty: true }, state)).toBe(
        true,
      );
      expect(evaluateRule({ field: "note", isEmpty: false }, state)).toBe(true);
      expect(evaluateRule({ field: "enabled" }, state)).toBe(true);
    });

    it("evaluates compound all, any, and not combinators", () => {
      expect(
        evaluateRule(
          {
            all: [
              { field: "enabled", equals: true },
              {
                any: [
                  { field: "role", equals: "guest" },
                  { field: "count", gte: 10 },
                ],
              },
              { not: { field: "note", isEmpty: true } },
            ],
          },
          state,
        ),
      ).toBe(true);
      expect(
        evaluateRule({ not: { field: "enabled", equals: true } }, state),
      ).toBe(false);
    });
  });

  describe("validatePluginSchema", () => {
    it("passes valid schemas and flags unknown components, unsafe endpoints, duplicate IDs, and unknown icons", () => {
      const ok = validatePluginSchema([
        {
          type: "Card",
          props: { title: "Hello", icon: "Server" },
          children: [
            {
              type: "Button",
              props: {
                label: "Run",
                onClickAction: {
                  type: "api_call",
                  method: "POST",
                  endpoint: "/api/plugins/demo/run",
                },
              },
            },
          ],
        },
      ]);
      expect(ok.valid).toBe(true);
      expect(ok.errors).toEqual([]);
      expect(ok.warnings).toEqual([]);

      const bad = validatePluginSchema([
        { type: "UnknownWidget", props: {} },
        { type: "Input", props: { id: "dup" } },
        { type: "Input", props: { id: "dup" } },
        {
          type: "Button",
          props: {
            label: "Bad",
            icon: "NotARealIcon",
            onClickAction: {
              type: "api_call",
              method: "POST",
              endpoint: "https://evil.example/api",
            },
          },
        },
      ]);
      expect(bad.valid).toBe(false);
      expect(
        bad.errors.some((e) => e.message.includes("Unknown component")),
      ).toBe(true);
      expect(
        bad.errors.some((e) =>
          e.message.includes("requires a safe same-origin endpoint"),
        ),
      ).toBe(true);
      expect(
        bad.warnings.some((w) =>
          w.message.includes('Duplicate form field key "dup"'),
        ),
      ).toBe(true);
      expect(bad.warnings.some((w) => w.message.includes("Unknown icon"))).toBe(
        true,
      );
    });

    it("validates toast actions and chained action arrays", () => {
      const ok = validatePluginSchema([
        {
          type: "Button",
          props: {
            label: "Run Chain",
            onClickAction: [
              { type: "set_field", field: "status", value: "ready" },
              { type: "toast", variant: "success", message: "Updated!" },
            ],
          },
        },
      ]);
      expect(ok.valid).toBe(true);
      expect(ok.errors).toEqual([]);

      const bad = validatePluginSchema([
        {
          type: "Button",
          props: {
            label: "Bad Chain",
            onClickAction: [
              { type: "toast" },
              { type: "api_call", endpoint: "https://evil.example/x" },
            ],
          },
        },
      ]);
      expect(bad.valid).toBe(false);
      expect(bad.errors.length).toBeGreaterThanOrEqual(2);
    });

    it("validates visibleIf/disabledIf rules and envelope metadata, and accepts legacy layout envelopes", () => {
      const badRules = validatePluginSchema({
        refreshInterval: -5,
        websocketSubscriptions: "not-an-array",
        initialValues: ["not", "an", "object"],
        body: [
          {
            type: "Input",
            props: {
              id: "host",
              visibleIf: { field: "mode", equal: "fast" },
              disabledIf: { field: "count", gt: "ten" },
            },
          },
          {
            type: "Text",
            props: {
              content: "Missing field",
              visibleIf: { equals: true },
            },
          },
        ],
      });

      expect(badRules.valid).toBe(false);
      expect(
        badRules.errors.some((e) => e.message.includes("refreshInterval")),
      ).toBe(true);
      expect(
        badRules.errors.some((e) =>
          e.message.includes("websocketSubscriptions"),
        ),
      ).toBe(true);
      expect(
        badRules.errors.some((e) => e.message.includes("initialValues")),
      ).toBe(true);
      expect(
        badRules.errors.some((e) =>
          e.message.includes('Unknown rule operator "equal"'),
        ),
      ).toBe(true);
      expect(
        badRules.errors.some((e) =>
          e.message.includes('"gt" operator requires a finite number'),
        ),
      ).toBe(true);
      expect(
        badRules.errors.some((e) =>
          e.message.includes('Conditional rule requires a "field"'),
        ),
      ).toBe(true);

      const legacyLayout = validatePluginSchema({
        title: "Legacy Page",
        layout: [{ type: "Text", props: { content: "Works" } }],
      });
      expect(legacyLayout.valid).toBe(true);
      expect(legacyLayout.errors).toEqual([]);
    });
  });

  describe("validatePluginForm", () => {
    it("enforces required, length, pattern, and numeric bounds while skipping hidden/disabled fields", () => {
      const schema = {
        body: [
          {
            type: "Input",
            props: {
              id: "username",
              label: "Username",
              required: true,
              minLength: 3,
              maxLength: 12,
              pattern: "^[a-z0-9_]+$",
              patternMessage: "Lowercase letters and numbers only",
            },
          },
          {
            type: "Input",
            props: {
              id: "port",
              label: "Port",
              type: "number",
              min: 1024,
              max: 65535,
            },
          },
          {
            type: "Input",
            props: {
              id: "hiddenRequired",
              label: "Hidden",
              required: true,
              visibleIf: { field: "showExtra", equals: true },
            },
          },
          {
            type: "Input",
            props: {
              id: "disabledRequired",
              label: "Disabled",
              required: true,
              disabledIf: { field: "locked", equals: true },
            },
          },
        ],
      };

      const emptyRes = validatePluginForm(schema, {
        username: "",
        port: 80,
        showExtra: false,
        locked: true,
      });
      expect(emptyRes.valid).toBe(false);
      expect(emptyRes.errors.username).toMatch(/required/i);
      expect(emptyRes.errors.port).toMatch(/at least 1024/i);
      expect(emptyRes.errors.hiddenRequired).toBeUndefined();
      expect(emptyRes.errors.disabledRequired).toBeUndefined();

      const patternRes = validatePluginForm(schema, {
        username: "Bad Name!",
        port: 19132,
        showExtra: false,
        locked: true,
      });
      expect(patternRes.valid).toBe(false);
      expect(patternRes.errors.username).toBe(
        "Lowercase letters and numbers only",
      );

      const validRes = validatePluginForm(schema, {
        username: "steve_1",
        port: 19132,
        showExtra: false,
        locked: true,
      });
      expect(validRes.valid).toBe(true);
      expect(validRes.errors).toEqual({});
    });
  });
});
