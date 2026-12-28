import { render, screen, waitFor } from "../../support/utils";
import Register from "../../../src/pages/Register";
import { vi, describe, it, expect, beforeEach } from "vitest";
import { Routes, Route } from "react-router-dom";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

describe("Register", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates token on mount and renders form", async () => {
    // Mock validation via api.get
    const api = await import("../../support/httpFixtures");
    api.get.mockImplementation(async (url) => {
      if (url.includes("/api/v1/setup/status")) {
        return { needs_setup: false };
      }
      if (url.includes("/api/v1/register/validate/valid-token")) {
        return { status: "success" };
      }
      throw new Error("Invalid route");
    });

    window.history.pushState({}, "Test", "/api/v1/register/valid-token");

    render(
      <Routes>
        <Route path="/api/v1/register/:token" element={<Register />} />
      </Routes>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Register" }),
      ).toBeInTheDocument();
    });
    expect(screen.getByLabelText("Username")).toBeInTheDocument();
    expect(screen.getByLabelText("Password", { exact: true })).toHaveAttribute(
      "minlength",
      "8",
    );
  });

  it("shows error for invalid token", async () => {
    const api = await import("../../support/httpFixtures");
    api.get.mockImplementation(async (url) => {
      if (url.includes("/api/v1/setup/status")) {
        return { needs_setup: false };
      }
      if (url.includes("/api/v1/register/validate/invalid-token")) {
        throw new Error("Invalid link");
      }
      return {};
    });

    window.history.pushState({}, "Test", "/api/v1/register/invalid-token");

    render(
      <Routes>
        <Route path="/api/v1/register/:token" element={<Register />} />
      </Routes>,
    );

    await waitFor(() => {
      expect(
        screen.getByText("Invalid or expired registration link."),
      ).toBeInTheDocument();
    });
  });
});
