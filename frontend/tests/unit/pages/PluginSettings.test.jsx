import { render, screen, fireEvent, waitFor } from "../../support/utils";
import { beforeEach, expect, it, vi } from "vitest";
import * as api from "../../support/httpFixtures";
import PluginSettings from "../../../src/pages/PluginSettings";
vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});
beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState({}, "", "/plugin-settings");
  api.get.mockImplementation((url) => {
    if (url === "/api/v1/plugins")
      return Promise.resolve({
        status: "success",
        plugins: {
          typed: { enabled: true, has_settings: true },
          legacy: { enabled: false, has_settings: true },
          empty: { enabled: true, has_settings: false },
        },
      });
    if (url === "/api/v1/plugins/typed/settings")
      return Promise.resolve({
        status: "success",
        settings: { count: 3, enabled: true, mode: "safe", servers: [] },
        settings_schema: {
          type: "object",
          properties: {
            servers: {
              type: "array",
              title: "Servers",
              description: "Empty selects all servers",
              items: {
                type: "string",
                "x-bsm-server-name": true,
                enum: ["alpha", "beta"],
              },
            },
            count: { type: "integer", title: "Count", minimum: 1, maximum: 10 },
            enabled: { type: "boolean", title: "Enabled" },
            mode: { type: "string", title: "Mode", enum: ["safe", "fast"] },
          },
        },
      });
    if (url === "/api/v1/plugins/legacy/settings")
      return Promise.resolve({
        status: "success",
        settings: {},
        settings_schema: null,
      });
    return Promise.resolve({});
  });
  api.put.mockResolvedValue({ status: "success", message: "Saved" });
});
it("opens plugin tabs and preserves typed values when saving", async () => {
  render(<PluginSettings />);
  await waitFor(() =>
    expect(screen.getByRole("tab", { name: "legacy" })).toHaveAttribute(
      "aria-selected",
      "true",
    ),
  );
  fireEvent.click(screen.getByRole("tab", { name: "typed" }));
  const count = await screen.findByLabelText("Count");
  expect(count).toHaveAttribute("max", "10");
  fireEvent.change(count, { target: { value: "5" } });
  fireEvent.change(screen.getByLabelText("Enabled"), {
    target: { value: "false" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith(
      "/api/v1/plugins/typed/settings",
      expect.objectContaining({
        settings: { count: 5, enabled: false, mode: "safe", servers: [] },
      }),
    ),
  );
});
it("preserves legacy JSON types and blocks malformed JSON", async () => {
  render(<PluginSettings />);
  const input = await screen.findByLabelText("Plugin settings");
  fireEvent.change(input, { target: { value: '{"items":[1,false,null]}' } });
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith(
      "/api/v1/plugins/legacy/settings",
      expect.objectContaining({ settings: { items: [1, false, null] } }),
    ),
  );
  fireEvent.change(input, { target: { value: "{broken" } });
  expect(input).toBeInvalid();
});

it("hides plugins without settings", async () => {
  render(<PluginSettings />);
  await screen.findByRole("tab", { name: "typed" });
  expect(screen.queryByRole("tab", { name: "empty" })).not.toBeInTheDocument();
});

it("offers current server choices and lets users clear the selection", async () => {
  render(<PluginSettings />);
  fireEvent.click(await screen.findByRole("tab", { name: "typed" }));
  const server = await screen.findByRole("checkbox", { name: "alpha" });
  fireEvent.click(server);
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith(
      "/api/v1/plugins/typed/settings",
      expect.objectContaining({
        settings: expect.objectContaining({ servers: ["alpha"] }),
      }),
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "Clear selection" }));
  expect(server).not.toBeChecked();
});

it("renders schema component choices as checkboxes and enforces a nonempty selection", async () => {
  const original = api.get.getMockImplementation();
  api.get.mockImplementation(async (url, ...args) => {
    const result = await original(url, ...args);
    if (url !== "/api/v1/plugins/typed/settings") return result;
    return {
      ...result,
      settings: { ...result.settings, components: ["world"] },
      settings_schema: {
        ...result.settings_schema,
        $defs: {
          ComponentName: {
            type: "string",
            enum: ["world", "server.properties"],
          },
        },
        properties: {
          ...result.settings_schema.properties,
          components: {
            type: "array",
            title: "Backup components",
            minItems: 1,
            uniqueItems: true,
            items: { $ref: "#/$defs/ComponentName" },
            "x-bsm-choice-labels": {
              world: "Active world",
              "server.properties": "Server properties",
            },
          },
        },
      },
    };
  });
  render(<PluginSettings />);
  fireEvent.click(await screen.findByRole("tab", { name: "typed" }));
  const world = await screen.findByRole("checkbox", { name: "Active world" });
  expect(world).toBeChecked();
  expect(
    screen.queryByRole("textbox", { name: "Backup components" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("checkbox", { name: /server_directory/ }),
  ).not.toBeInTheDocument();
  fireEvent.click(world);
  expect(world).toBeInvalid();
  expect(screen.getByText("Choose at least 1 option.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  expect(api.put).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox", { name: "Server properties" }));
  expect(world).toBeValid();
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith(
      "/api/v1/plugins/typed/settings",
      expect.objectContaining({
        settings: expect.objectContaining({
          components: ["server.properties"],
        }),
      }),
    ),
  );
});

it("links to Administration Credentials when a plugin also declares credentials", async () => {
  api.get.mockImplementation((url) => {
    if (url === "/api/v1/plugins") {
      return Promise.resolve({
        status: "success",
        plugins: {
          secure_plugin: {
            enabled: true,
            has_settings: true,
            has_credentials: true,
          },
        },
      });
    }
    if (url.startsWith("/api/v1/plugins/secure_plugin/settings")) {
      return Promise.resolve({
        status: "success",
        settings: { endpoint: "https://example.com" },
        settings_schema: {
          type: "object",
          properties: {
            endpoint: { title: "Endpoint", type: "string" },
          },
        },
      });
    }
    return Promise.resolve({});
  });

  render(<PluginSettings />);
  await screen.findByRole("tab", { name: "secure_plugin" });
  const manageLink = await screen.findByRole("link", {
    name: /Manage Credentials/i,
  });
  expect(manageLink).toHaveAttribute(
    "href",
    "/credentials?tab=plugins&plugin=secure_plugin",
  );
});
