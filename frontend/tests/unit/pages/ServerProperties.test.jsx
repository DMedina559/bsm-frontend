vi.mock("../../../src/contexts/DialogContext", () => ({
  useDialog: () => ({ confirmAction: vi.fn().mockResolvedValue(true) }),
}));
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "../../../src/app/queryClient";
vi.mock("../../../src/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { username: "admin" } }),
}));
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";
import ServerProperties from "../../../src/pages/ServerProperties";
import * as api from "../../support/httpFixtures";
import { BrowserRouter } from "react-router-dom";
import { ToastProvider } from "../../../src/contexts/ToastContext";
import { ServerContext } from "../../../src/contexts/ServerContext";

// Mock the useServer hook
vi.mock("../../../src/contexts/ServerContext", () => ({
  useServer: vi.fn(),
  ServerProvider: ({ children }) => <div>{children}</div>,
}));

import { useServer } from "../../../src/contexts/ServerContext";

// Mock API
vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport, configureHttpFixtures } =
    await import("../../support/httpFixtures");
  const fixtures = {
    get: vi.fn(),
    post: vi.fn(),
    request: vi.fn(),
  };
  configureHttpFixtures(fixtures);
  return createHttpTransport(await importOriginal());
});

const renderWithProviders = (ui) => {
  return render(
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ToastProvider>{ui}</ToastProvider>
      </BrowserRouter>
    </QueryClientProvider>,
  );
};

describe("ServerProperties", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();

    // Mock useServer return value
    useServer.mockReturnValue({
      selectedServer: "TestServer",
      servers: [{ name: "TestServer", status: "stopped" }],
    });

    // Mock API responses
    api.get.mockImplementation((url) => {
      if (url.includes("/properties/get")) {
        return Promise.resolve({
          status: "success",
          properties: {
            "server-name": "My Server",
            "max-players": "10",
            "allow-cheats": "false",
          },
        });
      }
      return Promise.resolve({});
    });

    api.post.mockResolvedValue({ status: "success" });
  });

  afterEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
  });

  it("loads raw properties only when the read-only viewer opens", async () => {
    const user = userEvent.setup();
    api.get.mockImplementation((url) => {
      if (url.endsWith("/properties/raw"))
        return Promise.resolve({
          raw_content: "# Raw document\nserver-name=Raw server\n",
        });
      return Promise.resolve({
        properties: { "server-name": "My Server" },
        raw_content: "Do not use the structured response",
      });
    });
    renderWithProviders(<ServerProperties />);
    await screen.findByDisplayValue("My Server");
    expect(
      api.get.mock.calls.some(([url]) => url.endsWith("/properties/raw")),
    ).toBe(false);
    await user.click(screen.getAllByTitle("View Properties File")[0]);
    await screen.findByText("# Raw document");
    expect(api.get).toHaveBeenCalledWith(
      "/api/v1/server/TestServer/properties/raw",
      expect.anything(),
    );
    expect(
      screen.queryByText("Do not use the structured response"),
    ).not.toBeInTheDocument();
  });

  it("renders properties form and saves changes", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ServerProperties />);

    // Wait for data to load
    await waitFor(() => {
      expect(screen.getByDisplayValue("My Server")).toBeInTheDocument();
    });

    const nameInput = screen.getByDisplayValue("My Server");

    // Clear and type new name
    await user.clear(nameInput);
    await user.type(nameInput, "New Name");

    expect(nameInput).toHaveValue("New Name");

    // Find Save Changes button
    const saveButtons = screen.getAllByText("Save Changes");
    const saveButton = saveButtons[0];

    expect(saveButton).toBeEnabled();

    await user.click(saveButton);

    // Verify API call
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        expect.stringContaining("/properties/set"),
        expect.objectContaining({
          properties: expect.objectContaining({
            "server-name": "New Name",
          }),
        }),
      );
    });
  });

  it("loads commented-out properties only when toggled and saves only enabled ones", async () => {
    const user = userEvent.setup();
    api.get.mockImplementation((url) => {
      if (url.endsWith("/properties/raw")) {
        return Promise.resolve({
          raw_content: [
            "# General prose comment",
            "server-name=My Server",
            "#server-name=Ignored Duplicate",
            "#enable-profiler=true",
            "#server-udp-ports=19400-19500",
            "#   indented-example-prop=999 (example)",
            "# Allowed values: true or false",
          ].join("\n"),
        });
      }
      return Promise.resolve({
        status: "success",
        properties: {
          "server-name": "My Server",
        },
      });
    });

    renderWithProviders(<ServerProperties />);
    await screen.findByDisplayValue("My Server");
    expect(
      api.get.mock.calls.some(([url]) => url.endsWith("/properties/raw")),
    ).toBe(false);

    await user.click(
      screen.getByRole("button", { name: /Show hidden properties/i }),
    );
    await screen.findByDisplayValue("19400-19500");

    // Viewing commented properties must not mark the form dirty
    expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument();
    expect(screen.getAllByText("Commented")).toHaveLength(2);

    // Enable enable-profiler with its commented default value
    await user.click(
      screen.getByTitle("Uncomment enable-profiler with default value"),
    );
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();

    await user.click(screen.getAllByText("Save Changes")[0]);
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        expect.stringContaining("/properties/set"),
        expect.objectContaining({
          properties: {
            "server-name": "My Server",
            "enable-profiler": "true",
          },
        }),
      );
    });
  });

  it("renders modern BDS network and anti-cheat properties with proper controls", async () => {
    api.get.mockImplementation((url) => {
      if (url.includes("/properties/get")) {
        return Promise.resolve({
          status: "success",
          properties: {
            "server-udp-ports": "29489:19489",
            "enable-packet-rate-limiter": "true",
            "server-authoritative-entity-attack-request-validation": "enforce",
          },
        });
      }
      return Promise.resolve({});
    });

    renderWithProviders(<ServerProperties />);
    await screen.findByDisplayValue("29489:19489");

    expect(screen.getByLabelText("enable packet rate limiter")).toHaveAttribute(
      "role",
      "switch",
    );
    expect(
      screen.getByLabelText(
        "server authoritative entity attack request validation",
      ).tagName,
    ).toBe("SELECT");
  });

  it("shows NetherNet network hints and validates UDP port mappings and IPs client-side", async () => {
    const user = userEvent.setup();
    api.get.mockImplementation((url) => {
      if (url.includes("/properties/get")) {
        return Promise.resolve({
          status: "success",
          properties: {
            "server-port": "19132",
            "server-udp-ports": "21200-21300:19400-19500",
            "server-public-ip": "203.0.113.10",
          },
        });
      }
      return Promise.resolve({});
    });

    renderWithProviders(<ServerProperties />);
    await screen.findByDisplayValue("21200-21300:19400-19500");

    // Helper hints for NetherNet signaling vs. UDP gameplay
    expect(screen.getByText(/HTTP\/TCP signaling port/i)).toBeInTheDocument();
    expect(screen.getByText(/WebRTC UDP gameplay port/i)).toBeInTheDocument();
    expect(
      screen.getByText(/NAT or Docker bridge networking/i),
    ).toBeInTheDocument();

    // Mismatched public:local range shows inline validation error and blocks save
    const udpInput = screen.getByLabelText("server udp ports");
    await user.clear(udpInput);
    await user.type(udpInput, "21200-21205:19400-19410");
    expect(
      screen.getByText(
        /Public and local port ranges must contain the same number of ports/i,
      ),
    ).toBeInTheDocument();

    await user.click(screen.getAllByText("Save Changes")[0]);
    expect(api.post).not.toHaveBeenCalled();

    // Valid mapped port clears error and allows save
    await user.clear(udpInput);
    await user.type(udpInput, "29489:19489");
    expect(screen.queryByText(/same number of ports/i)).not.toBeInTheDocument();

    await user.click(screen.getAllByText("Save Changes")[0]);
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        expect.stringContaining("/properties/set"),
        expect.objectContaining({
          properties: expect.objectContaining({
            "server-udp-ports": "29489:19489",
          }),
        }),
      );
    });
  });

  it("edits, saves, and live-reloads packetlimitconfig.json from the Packet Rate Limiter tab", async () => {
    const user = userEvent.setup();
    api.get.mockImplementation((url) => {
      if (url.endsWith("/packet-limit-config")) {
        return Promise.resolve({
          status: "success",
          server_name: "TestServer",
          exists: true,
          config: {
            limitGroups: [
              {
                minecraftPacketIds: [193, 4],
                algorithm: {
                  name: "BucketPacketLimitAlgorithm",
                  params: { drainRatePerSec: 0.0013, maxBucketSize: 1 },
                },
              },
            ],
            defaultAlgorithm: null,
          },
          raw_content: "{}",
        });
      }
      if (url.includes("/properties/get")) {
        return Promise.resolve({
          status: "success",
          properties: { "server-name": "My Server" },
        });
      }
      return Promise.resolve({});
    });
    api.put.mockResolvedValue({
      status: "success",
      message: "Packet rate limit configuration updated successfully.",
    });
    api.post.mockResolvedValue({
      status: "success",
      reloaded: true,
      message: "Reloaded packet rate limit configuration on running server.",
    });

    renderWithProviders(<ServerProperties />);
    await screen.findByDisplayValue("My Server");

    await user.click(screen.getByRole("tab", { name: /Packet Rate Limiter/i }));
    const idsInput = await screen.findByDisplayValue("193, 4");
    await user.clear(idsInput);
    await user.type(idsInput, "9, 97");

    await user.click(
      screen.getByRole("button", { name: /Save Packet Limits/i }),
    );
    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/packet-limit-config",
        {
          config: {
            limitGroups: [
              {
                minecraftPacketIds: [9, 97],
                algorithm: {
                  name: "BucketPacketLimitAlgorithm",
                  params: { drainRatePerSec: 0.0013, maxBucketSize: 1 },
                },
              },
            ],
          },
        },
      );
    });

    await user.click(screen.getByRole("button", { name: /Reload Live/i }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/server/TestServer/packet-limit-config/reload",
      );
    });
  });
});
