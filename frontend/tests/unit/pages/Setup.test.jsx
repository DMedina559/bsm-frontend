import { render, screen, fireEvent, waitFor } from "../../support/utils";
import Setup from "../../../src/pages/Setup";
import { vi, describe, it, expect, beforeEach } from "vitest";

describe("Setup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch.mockImplementation((url) => {
      if (url === "/api/v1/setup/status") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ needs_setup: true }),
        });
      }
      return Promise.resolve({
        ok: false,
        status: 404,
        json: async () => ({}),
      });
    });
  });

  it("renders setup form", async () => {
    render(<Setup />);
    await waitFor(() => {
      expect(
        screen.getByText("Setup Bedrock Server Manager"),
      ).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/Username/i)).toBeInTheDocument();
  });

  it("handles successful setup", async () => {
    globalThis.fetch.mockImplementation((url) => {
      if (url === "/api/v1/setup/status") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ needs_setup: true }),
        });
      }
      if (url === "/api/v1/setup/create-first-user") {
        return Promise.resolve({
          ok: true,
          json: async () => ({}),
        });
      }
      return Promise.resolve({
        ok: false,
        status: 404,
        json: async () => ({}),
      });
    });

    render(<Setup />);

    fireEvent.change(screen.getByLabelText(/Username/i), {
      target: { value: "admin" },
    });
    expect(screen.getByLabelText(/^Password$/i)).toHaveAttribute(
      "minlength",
      "8",
    );
    // Use precise regex for password
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "Otter42!" },
    });
    fireEvent.change(screen.getByLabelText(/^Confirm Password$/i), {
      target: { value: "Otter42!" },
    });

    const submitBtn = screen.getByRole("button", { name: /Create Account/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        "/api/v1/setup/create-first-user",
        expect.anything(),
      );
    });
  });
});
