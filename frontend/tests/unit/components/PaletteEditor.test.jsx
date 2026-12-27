import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "../../../src/app/queryClient";
import { getPreferenceIdentity } from "../../../src/app/backendIdentity";
import { getSessionStorageKey } from "@bedrock-server-manager/storage";
import React from "react";
import {
  render as renderUI,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ThemeProvider } from "../../../src/contexts/ThemeContext";
import { DialogProvider } from "../../../src/contexts/DialogContext";
import PaletteEditor from "../../../src/components/PaletteEditor";
const PALETTE_KEY = getSessionStorageKey(
  getPreferenceIdentity({ username: "test" }),
  "preference:palettes",
);
vi.mock("../../../src/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { username: "test", theme: "default" },
    checkUser: vi.fn(),
  }),
}));
vi.mock("../../../src/api/transport", () => ({
  request: vi.fn(),
  getApiBaseUrl: () => "",
}));
describe("palette editor", () => {
  beforeEach(() => localStorage.clear());
  it("saves, applies, and removes a palette without an account theme request", async () => {
    render(
      <ThemeProvider>
        <PaletteEditor />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByText("Create palette"));
    fireEvent.change(screen.getByLabelText("Palette name"), {
      target: { value: "Ocean custom" },
    });
    fireEvent.change(screen.getByLabelText("Description (optional)"), {
      target: { value: "Blue evening tones" },
    });
    fireEvent.change(screen.getByLabelText("Accent"), {
      target: { value: "#2266bb" },
    });
    fireEvent.click(screen.getByText("Save and apply palette"));
    await waitFor(() =>
      expect(document.getElementById("personal-palette").textContent).toContain(
        "#2266bb",
      ),
    );
    expect(JSON.parse(localStorage.getItem(PALETTE_KEY)).value.active).toBe(
      "Ocean custom",
    );
    expect(
      screen.getByText("Selected · Blue evening tones"),
    ).toBeInTheDocument();
    expect(
      JSON.parse(localStorage.getItem(PALETTE_KEY)).value.palettes[0]
        .description,
    ).toBe("Blue evening tones");
    fireEvent.click(screen.getByText("Use account theme"));
    expect(document.getElementById("personal-palette").textContent).toBe("");
    fireEvent.click(screen.getByLabelText("Remove Ocean custom"));
    expect(
      JSON.parse(localStorage.getItem(PALETTE_KEY)).value.palettes,
    ).toEqual([]);
  });
  it("shows low-contrast feedback", () => {
    render(
      <ThemeProvider>
        <PaletteEditor />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByText("Create palette"));
    fireEvent.change(screen.getByLabelText("Text"), {
      target: { value: "#192820" },
    });
    expect(screen.getByText(/below the recommended/)).toBeInTheDocument();

    // Auto-fix all resolves low contrast
    fireEvent.click(screen.getByRole("button", { name: /Fix all/i }));
    expect(screen.queryByText(/below the recommended/)).not.toBeInTheDocument();
  });

  it("supports hex inputs, tabbed token overrides, presets, and shape/font controls", async () => {
    render(
      <ThemeProvider>
        <PaletteEditor />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByText("Create palette"));
    fireEvent.change(screen.getByLabelText("Palette name"), {
      target: { value: "Studio Pro" },
    });

    // Editable hex input
    const accentHex = screen.getByLabelText("Accent hex");
    fireEvent.focus(accentHex);
    fireEvent.change(accentHex, { target: { value: "#ff5500" } });
    fireEvent.blur(accentHex);
    expect(screen.getByLabelText("Accent")).toHaveValue("#ff5500");

    // Override a derived token and reset it
    fireEvent.click(screen.getByRole("tab", { name: /Surfaces & Accent/i }));
    const borderHex = screen.getByLabelText("Border hex");
    fireEvent.focus(borderHex);
    fireEvent.change(borderHex, { target: { value: "#445566" } });
    fireEvent.blur(borderHex);
    expect(
      screen.getByRole("button", { name: /Reset Border to auto/i }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Reset Border to auto/i }),
    );
    expect(
      screen.queryByRole("button", { name: /Reset Border to auto/i }),
    ).not.toBeInTheDocument();

    // Shape & Type tab
    fireEvent.click(screen.getByRole("tab", { name: /Shape & Type/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Rounded/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Monospace/i }));

    fireEvent.click(screen.getByText("Save and apply palette"));
    await waitFor(() => {
      const css = document.getElementById("personal-palette").textContent;
      expect(css).toContain("#ff5500");
      expect(css).toContain("--bsm-radius-md: 14px;");
      expect(css).toContain("--bsm-font:");
    });
  });

  it("toggles persistent live preview in ThemeContext and cleans up on exit", () => {
    render(
      <ThemeProvider>
        <PaletteEditor />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByText("Create palette"));
    expect(document.getElementById("theme-studio-preview")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /^Live preview$/i }));
    expect(document.getElementById("theme-studio-preview")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Exit live preview/i }));
    expect(document.getElementById("theme-studio-preview")).toBeNull();
  });

  it("supports interactive preview screens and Advanced CSS snippets", async () => {
    render(
      <ThemeProvider>
        <PaletteEditor view="studio" />
      </ThemeProvider>,
    );
    fireEvent.change(screen.getByLabelText("Palette name"), {
      target: { value: "Pride Remix" },
    });

    // Switch interactive preview views
    fireEvent.click(screen.getByRole("tab", { name: "Console & Logs" }));
    expect(
      screen.getByText(/Server Telemetry is currently not enabled/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Forms & Toasts" }));
    expect(
      screen.getByText(/Backup completed for Survival-01/i),
    ).toBeInTheDocument();

    // Insert Advanced CSS snippet
    fireEvent.click(screen.getByRole("tab", { name: /Advanced CSS/i }));
    fireEvent.click(
      screen.getByRole("button", { name: /Rainbow trim & animated border/i }),
    );
    expect(
      screen.getByLabelText("Custom CSS rules (optional)").value,
    ).toContain("bsm-studio-rainbow-border");

    fireEvent.click(screen.getByText("Save and apply palette"));
    await waitFor(() => {
      expect(document.getElementById("personal-palette").textContent).toContain(
        "bsm-studio-rainbow-border",
      );
    });
  });

  it("duplicates palettes and prompts for confirmation before deleting when DialogProvider is mounted", async () => {
    render(
      <DialogProvider>
        <ThemeProvider>
          <PaletteEditor />
        </ThemeProvider>
      </DialogProvider>,
    );
    fireEvent.click(screen.getByText("Create palette"));
    fireEvent.change(screen.getByLabelText("Palette name"), {
      target: { value: "Emerald" },
    });
    fireEvent.click(screen.getByText("Save and apply palette"));

    // Duplicate
    fireEvent.click(screen.getByLabelText("Duplicate Emerald"));
    expect(screen.getByText("Emerald (Copy)")).toBeInTheDocument();

    // Cancel confirm-delete
    fireEvent.click(screen.getByLabelText("Remove Emerald (Copy)"));
    expect(
      await screen.findByText(/Remove "Emerald \(Copy\)" from this browser/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Emerald (Copy)")).toBeInTheDocument();

    // Confirm delete
    fireEvent.click(screen.getByLabelText("Remove Emerald (Copy)"));
    const removeButtons = await screen.findAllByRole("button", {
      name: "Remove palette",
    });
    fireEvent.click(removeButtons[removeButtons.length - 1]);
    await waitFor(() => {
      expect(screen.queryByText("Emerald (Copy)")).not.toBeInTheDocument();
    });
  });

  it("imports CSS tokens directly inside Theme Studio and warns on custom rules", () => {
    render(
      <ThemeProvider>
        <PaletteEditor />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByText("Create palette"));
    fireEvent.click(screen.getByRole("button", { name: /Import CSS/i }));
    fireEvent.change(screen.getByLabelText("Paste CSS theme"), {
      target: {
        value: `
          :root {
            --bsm-accent: #7c3aed;
            --bsm-page: #0f0a1a;
            --bsm-surface: #1b1230;
            --bsm-text: #f5f3ff;
            --bsm-muted: #c4b5fd;
          }
          .extra { opacity: 0.9; }
        `,
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /Apply CSS tokens/i }));
    expect(screen.getByLabelText("Accent")).toHaveValue("#7c3aed");
    expect(
      screen.getByText(/Preserved custom CSS rules and animations/i),
    ).toBeInTheDocument();
  });
});

function render(element) {
  return renderUI(
    <QueryClientProvider client={queryClient}>{element}</QueryClientProvider>,
  );
}
