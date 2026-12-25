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
    if (url === "/api/plugins")
      return Promise.resolve({
        status: "success",
        plugins: {
          typed: { enabled: true, has_settings: true },
          legacy: { enabled: false, has_settings: true },
          empty: { enabled: true, has_settings: false },
        },
      });
    if (url === "/api/plugins/typed/settings")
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
    if (url === "/api/plugins/legacy/settings")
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
      "/api/plugins/typed/settings",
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
      "/api/plugins/legacy/settings",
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
      "/api/plugins/typed/settings",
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
    if (url !== "/api/plugins/typed/settings") return result;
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
      "/api/plugins/typed/settings",
      expect.objectContaining({
        settings: expect.objectContaining({
          components: ["server.properties"],
        }),
      }),
    ),
  );
});

it("renders write-only credentials forms with status badges, replace, and delete actions", async () => {
  let credsState = {
    status: "success",
    configured: false,
    updated_at: null,
    fields: {
      api_token: { configured: false, required: true },
      webhook_secret: { configured: false, required: false },
    },
    credentials_schema: {
      type: "object",
      required: ["api_token"],
      properties: {
        api_token: {
          title: "API Token",
          description: "Bearer token for remote integration.",
          type: "string",
          format: "password",
          writeOnly: true,
          minLength: 4,
        },
        webhook_secret: {
          title: "Webhook Secret",
          description: "Optional HMAC secret.",
          anyOf: [
            { type: "string", format: "password", writeOnly: true },
            { type: "null" },
          ],
          writeOnly: true,
        },
      },
    },
  };

  api.get.mockImplementation((url) => {
    if (url === "/api/plugins") {
      return Promise.resolve({
        status: "success",
        plugins: {
          secure_plugin: {
            enabled: true,
            has_settings: false,
            has_credentials: true,
          },
        },
      });
    }
    if (url === "/api/plugins/secure_plugin/credentials") {
      return Promise.resolve(credsState);
    }
    return Promise.resolve({});
  });

  api.put.mockImplementation((url, body) => {
    if (url === "/api/plugins/secure_plugin/credentials") {
      credsState = {
        ...credsState,
        configured: true,
        updated_at: "2026-12-25T12:00:00Z",
        fields: {
          api_token: {
            configured:
              Boolean(body.credentials.api_token) ||
              credsState.fields.api_token.configured,
            required: true,
          },
          webhook_secret: {
            configured:
              Boolean(body.credentials.webhook_secret) ||
              credsState.fields.webhook_secret.configured,
            required: false,
          },
        },
      };
      return Promise.resolve({
        status: "success",
        message: "Plugin credentials saved.",
        configured: credsState.configured,
        fields: credsState.fields,
        updated_at: credsState.updated_at,
      });
    }
    return Promise.resolve({ status: "success" });
  });

  api.del.mockImplementation((url) => {
    if (url === "/api/plugins/secure_plugin/credentials?field=webhook_secret") {
      credsState = {
        ...credsState,
        fields: {
          ...credsState.fields,
          webhook_secret: { configured: false, required: false },
        },
      };
      return Promise.resolve({
        status: "success",
        deleted: true,
        configured: true,
        fields: credsState.fields,
        updated_at: credsState.updated_at,
      });
    }
    if (url === "/api/plugins/secure_plugin/credentials") {
      credsState = {
        ...credsState,
        configured: false,
        updated_at: null,
        fields: {
          api_token: { configured: false, required: true },
          webhook_secret: { configured: false, required: false },
        },
      };
      return Promise.resolve({
        status: "success",
        deleted: true,
        configured: false,
        fields: credsState.fields,
        updated_at: null,
      });
    }
    return Promise.resolve({ status: "success" });
  });

  render(<PluginSettings />);
  await screen.findByRole("tab", { name: "secure_plugin" });

  const tokenInput = await screen.findByLabelText(/API Token/i, {
    selector: "input",
  });
  const webhookInput = screen.getByLabelText(/Webhook Secret/i, {
    selector: "input",
  });
  expect(tokenInput).toHaveAttribute("type", "password");
  expect(screen.getByText("Not configured")).toBeInTheDocument();

  // Toggle visibility works for typed value
  fireEvent.click(screen.getByRole("button", { name: "Show API Token" }));
  expect(tokenInput).toHaveAttribute("type", "text");
  fireEvent.click(screen.getByRole("button", { name: "Hide API Token" }));
  expect(tokenInput).toHaveAttribute("type", "password");

  // Save credentials -> sends write-only payload and clears inputs afterward
  fireEvent.change(tokenInput, { target: { value: "tok-secret-1234" } });
  fireEvent.change(webhookInput, { target: { value: "whsec-5678" } });
  fireEvent.click(screen.getByRole("button", { name: /Save Credentials/i }));

  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith(
      "/api/plugins/secure_plugin/credentials",
      {
        credentials: {
          api_token: "tok-secret-1234",
          webhook_secret: "whsec-5678",
        },
        replace: false,
      },
    ),
  );
  await waitFor(() => {
    expect(tokenInput).toHaveValue("");
    expect(webhookInput).toHaveValue("");
  });

  // Delete single credential field (confirmed via modal)
  const delWebhookBtn = await screen.findByRole("button", {
    name: "Delete Webhook Secret",
  });
  fireEvent.click(delWebhookBtn);
  let dialog = await screen.findByRole("dialog");
  fireEvent.click(dialog.querySelector('button[type="submit"]'));
  await waitFor(() =>
    expect(api.del).toHaveBeenCalledWith(
      "/api/plugins/secure_plugin/credentials?field=webhook_secret",
    ),
  );

  // Delete all credentials (confirmed via modal)
  const delAllBtn = await screen.findByRole("button", { name: /Delete All/i });
  fireEvent.click(delAllBtn);
  dialog = await screen.findByRole("dialog");
  fireEvent.click(dialog.querySelector('button[type="submit"]'));
  await waitFor(() =>
    expect(api.del).toHaveBeenCalledWith(
      "/api/plugins/secure_plugin/credentials",
    ),
  );
});
