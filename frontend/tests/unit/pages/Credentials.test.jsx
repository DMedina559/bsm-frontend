import { fireEvent, render, screen, waitFor } from "../../support/utils";
import { beforeEach, expect, test, vi } from "vitest";
import * as api from "../../support/httpFixtures";
import Credentials from "../../../src/pages/Credentials";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

vi.mock("../../../src/utils/download", () => ({
  triggerBlobDownload: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState({}, "", "/credentials");
});

test("renders host keys tab with rotation and emergency kit download", async () => {
  api.get.mockImplementation((url) => {
    if (url === "/api/v1/credentials/host") {
      return Promise.resolve({
        status: "success",
        jwt: {
          configured: true,
          fingerprint: "abcdef123456",
          active_sessions_count: 3,
          updated_at: "2026-12-25T10:00:00Z",
          error: null,
        },
        mfa: {
          configured: true,
          fingerprint: "998877665544",
          enrolled_accounts_count: 2,
          updated_at: "2026-12-25T10:00:00Z",
          error: null,
        },
        backup: {
          configured: true,
          active_key_id: "bk-key-001",
          key_count: 1,
          keys: [{ key_id: "bk-key-001", created_at: "2026-12-25T10:00:00Z" }],
          updated_at: "2026-12-25T10:00:00Z",
          error: null,
        },
      });
    }
    if (url === "/api/v1/credentials/servers") {
      return Promise.resolve({ status: "success", servers: [] });
    }
    if (url === "/api/v1/credentials/plugins") {
      return Promise.resolve({ status: "success", plugins: [] });
    }
    if (url === "/api/v1/credentials/host/backup/bk-key-001/emergency-kit") {
      return Promise.resolve(new Blob(["Recovery key: test"]));
    }
    return Promise.resolve({});
  });

  api.post.mockImplementation((url) => {
    if (url === "/api/v1/credentials/host/mfa/rotate") {
      return Promise.resolve({
        status: "success",
        message: "Host 'mfa' credential rotated successfully.",
        kind: "mfa",
        configured: true,
        reencrypted_accounts: 2,
      });
    }
    return Promise.resolve({ status: "success" });
  });

  render(<Credentials />);

  expect(await screen.findByText("abcdef123456")).toBeInTheDocument();
  expect(screen.getByText("998877665544")).toBeInTheDocument();
  expect(screen.getByText(/bk-key-001 \(active\)/)).toBeInTheDocument();

  // Rotate MFA key via confirmation dialog
  fireEvent.click(screen.getByRole("button", { name: /Rotate MFA Key/i }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(dialog.querySelector('button[type="submit"]'));
  await waitFor(() =>
    expect(api.post).toHaveBeenCalledWith(
      "/api/v1/credentials/host/mfa/rotate",
    ),
  );

  // Download emergency kit
  fireEvent.click(
    screen.getByRole("button", { name: /Download Emergency Kit/i }),
  );
  await waitFor(() =>
    expect(api.get).toHaveBeenCalledWith(
      "/api/v1/credentials/host/backup/bk-key-001/emergency-kit",
      expect.anything(),
    ),
  );
});

test("renders plugin credentials tab with write-only save, generate with reveal-once modal, and delete", async () => {
  let credsState = {
    status: "success",
    readiness: "unconfigured",
    configured: false,
    updated_at: null,
    fields: {
      api_token: {
        configured: false,
        required: true,
        generatable: false,
        generator_kind: null,
        auto_init: false,
        reveal_once: false,
      },
      webhook_secret: {
        configured: false,
        required: false,
        generatable: true,
        generator_kind: "urlsafe",
        auto_init: false,
        reveal_once: true,
      },
    },
    credentials_schema: {
      type: "object",
      required: ["api_token"],
      properties: {
        api_token: {
          title: "API Token",
          type: "string",
          format: "password",
          writeOnly: true,
        },
        webhook_secret: {
          title: "Webhook Secret",
          type: "string",
          format: "password",
          writeOnly: true,
          "x-bsm-generate": {
            kind: "urlsafe",
            nbytes: 32,
            prefix: "whsec_",
            auto_init: false,
            reveal_once: true,
          },
        },
      },
    },
  };

  api.get.mockImplementation((url) => {
    if (url === "/api/v1/credentials/host") {
      return Promise.resolve({
        status: "success",
        jwt: { configured: true, active_sessions_count: 1 },
        mfa: { configured: false, enrolled_accounts_count: 0 },
        backup: { configured: false, key_count: 0, keys: [] },
      });
    }
    if (url === "/api/v1/credentials/servers") {
      return Promise.resolve({ status: "success", servers: [] });
    }
    if (url === "/api/v1/credentials/plugins") {
      return Promise.resolve({
        status: "success",
        plugins: [
          {
            plugin_id: "secure_plugin",
            readiness: credsState.readiness,
            configured: credsState.configured,
            fields: credsState.fields,
            updated_at: credsState.updated_at,
          },
        ],
      });
    }
    if (url === "/api/v1/credentials/plugins/secure_plugin") {
      return Promise.resolve(credsState);
    }
    return Promise.resolve({});
  });

  api.put.mockImplementation((url) => {
    if (url === "/api/v1/credentials/plugins/secure_plugin") {
      credsState = {
        ...credsState,
        readiness: "configured",
        configured: true,
        updated_at: "2026-12-25T12:00:00Z",
        fields: {
          ...credsState.fields,
          api_token: { ...credsState.fields.api_token, configured: true },
        },
      };
      return Promise.resolve({
        status: "success",
        message: "Saved",
        readiness: "configured",
        configured: true,
        fields: credsState.fields,
        updated_at: credsState.updated_at,
      });
    }
    return Promise.resolve({ status: "success" });
  });

  api.post.mockImplementation((url) => {
    if (url === "/api/v1/credentials/plugins/secure_plugin/generate") {
      credsState = {
        ...credsState,
        fields: {
          ...credsState.fields,
          webhook_secret: {
            ...credsState.fields.webhook_secret,
            configured: true,
          },
        },
      };
      return Promise.resolve({
        status: "success",
        message: "Generated",
        generated_fields: ["webhook_secret"],
        revealed: { webhook_secret: "whsec_generated_once_123" },
        readiness: credsState.readiness,
        configured: credsState.configured,
        fields: credsState.fields,
        updated_at: "2026-12-25T12:01:00Z",
      });
    }
    return Promise.resolve({ status: "success" });
  });

  api.del.mockResolvedValue({
    status: "success",
    message: "Deleted",
    deleted: true,
    readiness: "unconfigured",
    configured: false,
    fields: credsState.fields,
    updated_at: null,
  });

  window.history.replaceState({}, "", "/credentials?tab=plugins");
  render(<Credentials />);

  const tokenInput = await screen.findByLabelText(/API Token/i, {
    selector: "input",
  });
  fireEvent.change(tokenInput, { target: { value: "tok-secret-1234" } });
  fireEvent.click(screen.getByRole("button", { name: /Save Credentials/i }));
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith(
      "/api/v1/credentials/plugins/secure_plugin",
      {
        credentials: { api_token: "tok-secret-1234" },
        replace: false,
      },
    ),
  );

  // Generate webhook_secret -> opens Reveal Once modal with generated secret
  fireEvent.click(
    screen.getByRole("button", { name: "Generate Webhook Secret" }),
  );
  await waitFor(() =>
    expect(api.post).toHaveBeenCalledWith(
      "/api/v1/credentials/plugins/secure_plugin/generate",
      { fields: ["webhook_secret"], force: false },
    ),
  );
  expect(
    await screen.findByDisplayValue("whsec_generated_once_123"),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Done" }));

  // Delete all
  fireEvent.click(await screen.findByRole("button", { name: /Delete All/i }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(dialog.querySelector('button[type="submit"]'));
  await waitFor(() =>
    expect(api.del).toHaveBeenCalledWith(
      "/api/v1/credentials/plugins/secure_plugin",
    ),
  );
});

test("renders server identity tab with generate, import PEM, export, and delete", async () => {
  let serversState = [
    {
      server_name: "survival",
      readiness: "unconfigured",
      configured: false,
      server_running: false,
      fingerprint: null,
      curve: null,
      updated_at: null,
      error: null,
    },
  ];

  api.get.mockImplementation((url) => {
    if (url === "/api/v1/credentials/host") {
      return Promise.resolve({
        status: "success",
        jwt: { configured: true },
        mfa: { configured: true },
        backup: { configured: true, keys: [] },
      });
    }
    if (url === "/api/v1/credentials/plugins") {
      return Promise.resolve({ status: "success", plugins: [] });
    }
    if (url === "/api/v1/credentials/servers") {
      return Promise.resolve({ status: "success", servers: serversState });
    }
    if (url === "/api/v1/credentials/servers/survival/export") {
      return Promise.resolve(
        new Blob(["-----BEGIN EC PRIVATE KEY-----\ntest\n"]),
      );
    }
    return Promise.resolve({});
  });

  api.post.mockImplementation((url) => {
    if (url === "/api/v1/credentials/servers/survival/generate") {
      serversState = [
        {
          server_name: "survival",
          readiness: "configured",
          configured: true,
          server_running: false,
          fingerprint: "sha256:abc123",
          curve: "secp384r1",
          updated_at: "2026-12-30T02:00:00Z",
          error: null,
        },
      ];
      return Promise.resolve({
        status: "success",
        message: "Generated server identity key for 'survival'.",
        identity: serversState[0],
        restart_required: false,
      });
    }
    return Promise.resolve({ status: "success" });
  });

  api.put.mockImplementation((url) => {
    if (url === "/api/v1/credentials/servers/survival") {
      return Promise.resolve({
        status: "success",
        message: "Imported server identity key for 'survival'.",
        identity: serversState[0],
        restart_required: false,
      });
    }
    return Promise.resolve({ status: "success" });
  });

  api.del.mockImplementation((url) => {
    if (url === "/api/v1/credentials/servers/survival") {
      serversState = [
        {
          server_name: "survival",
          readiness: "unconfigured",
          configured: false,
          server_running: false,
          fingerprint: null,
          curve: null,
          updated_at: null,
          error: null,
        },
      ];
      return Promise.resolve({
        status: "success",
        message: "Deleted server identity key for 'survival'.",
        deleted: true,
        restart_required: false,
        identity: serversState[0],
      });
    }
    return Promise.resolve({ status: "success" });
  });

  window.history.replaceState({}, "", "/credentials?tab=servers");
  render(<Credentials />);

  expect(await screen.findByText("survival")).toBeInTheDocument();

  // Generate key
  fireEvent.click(screen.getByRole("button", { name: /Generate Key/i }));
  await waitFor(() =>
    expect(api.post).toHaveBeenCalledWith(
      "/api/v1/credentials/servers/survival/generate",
      { overwrite: false },
    ),
  );
  expect(await screen.findByText("sha256:abc123")).toBeInTheDocument();

  // Export PEM
  fireEvent.click(screen.getByRole("button", { name: /Export PEM/i }));
  await waitFor(() =>
    expect(api.get).toHaveBeenCalledWith(
      "/api/v1/credentials/servers/survival/export",
      expect.anything(),
    ),
  );

  // Import PEM via modal
  fireEvent.click(screen.getByRole("button", { name: /Import PEM/i }));
  const textarea = await screen.findByLabelText(/PEM Private Key/i);
  fireEvent.change(textarea, {
    target: { value: "-----BEGIN EC PRIVATE KEY-----\nabc\n" },
  });
  const modal = screen.getByRole("dialog");
  fireEvent.click(modal.querySelector('button[type="submit"]'));
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith(
      "/api/v1/credentials/servers/survival",
      { pem: "-----BEGIN EC PRIVATE KEY-----\nabc\n" },
    ),
  );

  // Delete key with confirmation
  fireEvent.click(screen.getByRole("button", { name: /Delete Key/i }));
  const confirmDialog = await screen.findByRole("dialog");
  fireEvent.click(confirmDialog.querySelector('button[type="submit"]'));
  await waitFor(() =>
    expect(api.del).toHaveBeenCalledWith(
      "/api/v1/credentials/servers/survival",
    ),
  );
});
