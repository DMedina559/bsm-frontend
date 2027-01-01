import { accessUser } from "./accessFixtures";
import { assertApiRequest, hasApiRoute } from "./apiContract";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "../../src/app/queryClient";
import { DialogProvider } from "../../src/contexts/DialogContext";
import React from "react";
import { render, cleanup } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { ToastProvider } from "../../src/contexts/ToastContext";
import { AuthProvider } from "../../src/contexts/AuthContext";
import { ServerProvider } from "../../src/contexts/ServerContext";
import { ThemeProvider } from "../../src/contexts/ThemeContext";
import { WebSocketProvider } from "../../src/contexts/WebSocketContext";
import { vi, beforeEach, afterEach } from "vitest";
import { sessionRuntime } from "../../src/app/sessionRuntime";
import * as api from "../../src/api/transport";
import * as fixtures from "./httpFixtures";
beforeEach(() => {
  sessionRuntime.reset();
  queryClient.clear();
  if (vi.isMockFunction(fixtures.get))
    fixtures.get.mockResolvedValue({ needs_setup: false });
  if (vi.isMockFunction(api.request))
    fixtures.request.mockImplementation(async (url) => {
      if (url === "/api/v1/account")
        return accessUser("admin", { username: "testuser" });
      if (url === "/api/versions")
        return {
          status: "success",
          latest: "v1",
          supported: ["v1"],
          versions: {
            v1: {
              status: "current",
              prefix: "/api/v1",
              openapi: "/api/v1/openapi.json",
              websocket: "/api/v1/ws",
              plugin_ext_prefix: "/api/v1/ext",
              sunset: null,
              deprecation_message: null,
            },
          },
          plugin_api_version: "1.0",
          app_version: "4.0.0",
        };
      return { status: "success" };
    });
});

// Check the requests exercised by page tests against the actual backend schema.
afterEach(() => {
  cleanup();
  if (!vi.isMockFunction(api.request)) return;
  for (const [url, options = {}] of api.request.mock.calls) {
    if (!hasApiRoute(url)) continue;
    const body = options.body;
    if (body instanceof FormData || body instanceof URLSearchParams) continue;
    assertApiRequest(options.method ?? "GET", url, body);
  }
});

// Common fetch mock for testing providers
globalThis.fetch = vi.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve({ needs_setup: false }),
  }),
);

const AllTheProviders = ({ children }) => {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <ThemeProvider>
            <ToastProvider>
              <DialogProvider>
                <WebSocketProvider>
                  <ServerProvider>{children}</ServerProvider>
                </WebSocketProvider>
              </DialogProvider>
            </ToastProvider>
          </ThemeProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
};

const customRender = (ui, options) =>
  render(ui, { wrapper: AllTheProviders, ...options });

export * from "@testing-library/react";
export { customRender as render };
