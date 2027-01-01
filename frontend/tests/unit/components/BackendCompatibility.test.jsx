import { render, screen, waitFor } from "../../support/utils";
import { accessUser } from "../../support/accessFixtures";
import BackendCompatibility from "../../../src/components/BackendCompatibility";
import { recordApiDeprecation } from "../../../src/api/apiVersionNotice";
import { getBackendIdentity } from "../../../src/app/backendIdentity";
import { vi, describe, it, expect, beforeEach } from "vitest";
import * as api from "../../support/httpFixtures";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

describe("BackendCompatibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders an alert when the backend reports an incompatible API version", async () => {
    api.request.mockImplementation(async (url) => {
      if (url === "/api/v1/account")
        return accessUser("admin", { username: "testuser" });
      if (url === "/api/versions")
        return {
          status: "success",
          latest: "v2",
          supported: ["v2"],
          versions: {
            v2: { status: "current", prefix: "/api/v2" },
          },
          plugin_api_version: "2.0",
          app_version: "5.0.0",
        };
      return { status: "success" };
    });

    render(<BackendCompatibility />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/Incompatible backend API/i);
    expect(alert).toHaveTextContent(/v2/);
  });

  it("renders a deprecation warning when /api/versions marks v1 deprecated", async () => {
    api.request.mockImplementation(async (url) => {
      if (url === "/api/v1/account")
        return accessUser("admin", { username: "testuser" });
      if (url === "/api/versions")
        return {
          status: "success",
          latest: "v2",
          supported: ["v1", "v2"],
          versions: {
            v1: {
              status: "deprecated",
              prefix: "/api/v1",
              openapi: "/api/v1/openapi.json",
              websocket: "/api/v1/ws",
              plugin_ext_prefix: "/api/v1/ext",
              sunset: "Wed, 01 Jul 2027 00:00:00 GMT",
              deprecation_message: "Upgrade to v2 before July 2027.",
            },
          },
          plugin_api_version: "1.0",
          app_version: "4.5.0",
        };
      return { status: "success" };
    });

    render(<BackendCompatibility />);
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("Upgrade to v2 before July 2027.");
  });

  it("renders a deprecation banner when Deprecation/Sunset response headers are observed", async () => {
    render(<BackendCompatibility />);
    await waitFor(() => {
      expect(api.request).toHaveBeenCalledWith(
        "/api/versions",
        expect.anything(),
      );
    });
    recordApiDeprecation(getBackendIdentity(), {
      version: "v1",
      deprecation: "true",
      sunset: "Wed, 01 Jul 2027 00:00:00 GMT",
    });

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        /HTTP API v1 is deprecated \(sunset Wed, 01 Jul 2027 00:00:00 GMT\)/,
      );
    });
  });
});
