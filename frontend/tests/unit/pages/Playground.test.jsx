import { render, screen, fireEvent, waitFor } from "../../support/utils";
import Playground from "../../../src/pages/Playground";
import { vi, describe, it, expect } from "vitest";

vi.mock("../../../src/pages/DynamicPage", () => {
  return {
    default: ({ schemaJson, dryRun, onDryRunAction }) => (
      <div
        data-testid="mock-dynamic-page"
        data-dry-run={String(Boolean(dryRun))}
      >
        {schemaJson && <span>Mock Rendered</span>}
        {schemaJson?.props?.title && <span>{schemaJson.props.title}</span>}
        {schemaJson?.title && <span>{schemaJson.title}</span>}
        <button
          type="button"
          onClick={() =>
            onDryRunAction?.({
              type: "api_call",
              method: "POST",
              endpoint: "/api/v1/plugins/demo/test",
              payload: { ok: true },
            })
          }
        >
          Trigger Dry Action
        </button>
      </div>
    ),
  };
});

describe("Playground", () => {
  it("renders with default json and handles rendering", async () => {
    render(<Playground />);

    expect(screen.getByText("Developer Playground")).toBeInTheDocument();

    const textarea = screen.getByLabelText("JSON schema");
    expect(textarea.value).toContain("Welcome to the Playground");
    expect(screen.getByText("Schema valid")).toBeInTheDocument();

    const renderButton = screen.getByRole("button", { name: /Render Page/i });
    fireEvent.click(renderButton);

    await waitFor(() => {
      expect(screen.getByTestId("mock-dynamic-page")).toBeInTheDocument();
      expect(screen.getByText("Mock Rendered")).toBeInTheDocument();
    });
  });

  it("shows error toast and live diagnostics on invalid json", async () => {
    render(<Playground />);

    const textarea = screen.getByLabelText("JSON schema");
    fireEvent.change(textarea, { target: { value: "{ invalid json" } });

    expect(screen.getByText(/Syntax error:/i)).toBeInTheDocument();

    const renderButton = screen.getByRole("button", { name: /Render Page/i });
    fireEvent.click(renderButton);

    await waitFor(() => {
      expect(screen.getByText(/Invalid JSON or Object:/i)).toBeInTheDocument();
    });
  });

  it("reports unknown component diagnostics live before rendering", () => {
    render(<Playground />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: '{"type":"MysteryBox","props":{}}' },
    });
    expect(
      screen.getByText(/Unknown component type "MysteryBox"/i),
    ).toBeInTheDocument();
  });

  it("handles python-like dictionaries successfully", async () => {
    render(<Playground />);

    const textarea = screen.getByLabelText("JSON schema");
    const pythonDict = `
    {
      'type': 'Card',
      'props': { 'title': 'Python Style', 'active': True },
      'children': [
        { 'type': 'Text', 'props': { 'visible': False, 'empty': None } }
      ]
    }
    `;
    fireEvent.change(textarea, { target: { value: pythonDict } });

    const renderButton = screen.getByRole("button", { name: /Render Page/i });
    fireEvent.click(renderButton);

    await waitFor(() => {
      expect(
        screen.getByText(/Schema \(Python\/JS format\) rendered successfully/i),
      ).toBeInTheDocument();
      expect(screen.getByTestId("mock-dynamic-page")).toBeInTheDocument();
    });
  });

  it("prevents arbitrary code execution (XSS)", async () => {
    render(<Playground />);

    const textarea = screen.getByLabelText("JSON schema");
    const maliciousPayload = `
    {
      "type": "Card",
      "props": {
        "title": (function() { throw new Error("XSS Executed"); return "Exploit"; })()
      }
    }
    `;
    fireEvent.change(textarea, { target: { value: maliciousPayload } });

    const renderButton = screen.getByRole("button", { name: /Render Page/i });
    fireEvent.click(renderButton);

    await waitFor(() => {
      expect(screen.getByText(/Invalid JSON or Object:/i)).toBeInTheDocument();
    });
  });

  it("keeps the raw draft and renders the latest input when switching tabs", () => {
    render(<Playground />);
    const draft = '{"type":"Card","props":{"title":"Tabbed preview"}}';
    fireEvent.change(screen.getByRole("textbox"), { target: { value: draft } });
    fireEvent.click(screen.getByRole("tab", { name: "Rendered" }));
    expect(screen.getByRole("tab", { name: "Rendered" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("Tabbed preview")).toBeVisible();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Raw" }));
    expect(screen.getByRole("textbox")).toHaveValue(draft);
    expect(screen.queryByTestId("mock-dynamic-page")).not.toBeInTheDocument();
  });

  it("supports keyboard tab selection and keeps invalid changes in the raw editor", () => {
    render(<Playground />);
    const raw = screen.getByRole("tab", { name: "Raw" });
    fireEvent.keyDown(raw, { key: "ArrowRight" });
    const rendered = screen.getByRole("tab", { name: "Rendered" });
    expect(rendered).toHaveFocus();
    fireEvent.keyDown(rendered, { key: "Home" });
    expect(raw).toHaveFocus();
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "{ invalid json" },
    });
    fireEvent.click(rendered);
    expect(raw).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("textbox")).toHaveValue("{ invalid json");
    expect(screen.getByText(/Invalid JSON or Object:/)).toBeInTheDocument();
  });

  it("supports template selection, component reference toggle, and dry-run action inspector", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", { name: /Component Reference/i }),
    );
    expect(
      screen.getByRole("region", { name: "Plugin component reference" }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Schema template"), {
      target: { value: "form-rules" },
    });
    expect(screen.getByRole("textbox").value).toContain("Plugin Configuration");

    fireEvent.click(screen.getByRole("button", { name: /Render Page/i }));
    const preview = screen.getByTestId("mock-dynamic-page");
    expect(preview).toHaveAttribute("data-dry-run", "true");

    fireEvent.click(screen.getByRole("button", { name: "Trigger Dry Action" }));
    expect(screen.getByText("Intercepted Actions (1)")).toBeInTheDocument();
    expect(screen.getByText("/api/v1/plugins/demo/test")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Clear/i }));
    expect(screen.queryByText(/Intercepted Actions/i)).not.toBeInTheDocument();
  });

  it("builds starter pages and inserts multiple components with undo and split view", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", { name: /Component Reference/i }),
    );

    const search = screen.getByRole("searchbox", { name: "Search components" });
    fireEvent.change(search, { target: { value: "CopyField" } });
    fireEvent.click(screen.getByLabelText("Select CopyField"));
    fireEvent.change(search, { target: { value: "TagList" } });
    fireEvent.click(screen.getByLabelText("Select TagList"));

    fireEvent.click(
      screen.getByRole("button", { name: /Build Starter Page/i }),
    );
    const textarea = screen.getByLabelText("JSON schema");
    expect(textarea.value).toContain('"CopyField"');
    expect(textarea.value).toContain('"TagList"');
    expect(textarea.value).toContain("Custom Plugin Page");

    // Undo restores previous schema
    const undoBtn = screen.getByRole("button", { name: /Undo/i });
    expect(undoBtn).toBeEnabled();
    fireEvent.click(undoBtn);
    expect(textarea.value).toContain("Welcome to the Playground");

    // Split view shows both editor and live preview simultaneously
    fireEvent.click(screen.getByRole("button", { name: /Split View/i }));
    expect(screen.getByRole("textbox")).toBeVisible();
    expect(screen.getByTestId("mock-dynamic-page")).toBeVisible();
  });

  it("exports registry JSON, JSON Schema, and Python dict", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const createObjectURL = vi.fn(() => "blob:mock-registry");
    const revokeObjectURL = vi.fn();
    window.URL.createObjectURL = createObjectURL;
    window.URL.revokeObjectURL = revokeObjectURL;

    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", { name: /Download Registry JSON/i }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Download JSON Schema/i }),
    );
    expect(createObjectURL).toHaveBeenCalledTimes(2);
    // Deferred revocation avoids truncating downloads in WebKit/Firefox.
    expect(revokeObjectURL).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Copy Python Dict/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalled();
    });
    expect(writeText.mock.calls[0][0]).toContain("Welcome to the Playground");
  });

  it("configures page title, description, refresh, WebSocket subscriptions, and initialValues in the builder", () => {
    render(<Playground />);

    fireEvent.click(
      screen.getByRole("button", { name: /Component Reference/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Page Settings/i }));

    fireEvent.change(screen.getByLabelText("Page title"), {
      target: { value: "Backup Monitor" },
    });
    fireEvent.change(screen.getByLabelText("Page description"), {
      target: { value: "Tracks backups and streams live logs." },
    });
    fireEvent.change(screen.getByLabelText("Auto-refresh interval (seconds)"), {
      target: { value: "20" },
    });
    fireEvent.change(screen.getByLabelText("WebSocket subscription topic"), {
      target: { value: "plugin:backups:{server}:logs" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Subscribe Topic/i }));

    fireEvent.change(screen.getByLabelText("Initial value field key"), {
      target: { value: "autoPrune" },
    });
    fireEvent.change(screen.getByLabelText("Initial field value"), {
      target: { value: "true" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Add Default/i }));

    // Apply directly to current schema preserves existing body and wraps in envelope
    fireEvent.click(
      screen.getByRole("button", { name: /Apply Page Settings/i }),
    );
    const textarea = screen.getByLabelText("JSON schema");
    const applied = JSON.parse(textarea.value);
    expect(applied.title).toBe("Backup Monitor");
    expect(applied.description).toBe("Tracks backups and streams live logs.");
    expect(applied.refreshInterval).toBe(20);
    expect(applied.websocketSubscriptions).toEqual([
      "plugin:backups:{server}:logs",
    ]);
    expect(applied.initialValues).toEqual({ autoPrune: true });
    expect(applied.body).toHaveLength(1);

    // Select LogViewer and Build Starter Page -> auto-wires socketTopic + envelope
    const search = screen.getByRole("searchbox", { name: "Search components" });
    fireEvent.change(search, { target: { value: "LogViewer" } });
    fireEvent.click(screen.getByLabelText("Select LogViewer"));
    fireEvent.click(
      screen.getByRole("button", { name: /Build Starter Page/i }),
    );

    const starter = JSON.parse(textarea.value);
    expect(starter.title).toBe("Backup Monitor");
    expect(starter.websocketSubscriptions).toEqual([
      "plugin:backups:{server}:logs",
    ]);
    expect(starter.body[0].type).toBe("LogViewer");
    expect(starter.body[0].props.socketTopic).toBe(
      "plugin:backups:{server}:logs",
    );

    // Reset and Load from Schema restores the envelope values back into the form
    fireEvent.click(screen.getByRole("button", { name: /^Reset$/i }));
    expect(screen.getByLabelText("Page title")).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: /Load from Schema/i }));
    expect(screen.getByLabelText("Page title")).toHaveValue("Backup Monitor");
    expect(screen.getByLabelText("Page description")).toHaveValue(
      "Tracks backups and streams live logs.",
    );
  });

  it("populates WebSocket simulator payload using Preview Tools quick preset chips", () => {
    render(<Playground />);

    fireEvent.click(screen.getByRole("button", { name: /Render Page/i }));
    fireEvent.click(screen.getByRole("button", { name: /Preview Tools/i }));

    const payloadInput = screen.getByLabelText("WebSocket payload");
    fireEvent.click(screen.getByRole("button", { name: "Stat JSON" }));
    expect(payloadInput).toHaveValue('{"tps": 19.9, "players": 12}');

    fireEvent.click(screen.getByRole("button", { name: "Chart point" }));
    expect(payloadInput).toHaveValue('{"time": "10:20", "tps": 19.8}');
  });

  it("keeps tablist keyboard-reachable in Split View, rejects primitive JSON roots, and preserves Page Settings across collapse", () => {
    render(<Playground />);

    // Split View retains tabIndex=0 on Raw tab for keyboard navigation
    fireEvent.click(screen.getByRole("button", { name: /Split View/i }));
    expect(screen.getByRole("tab", { name: "Raw" })).toHaveAttribute(
      "tabIndex",
      "0",
    );

    // Rejects primitive root JSON like "null" or "false"
    const textarea = screen.getByLabelText("JSON schema");
    fireEvent.change(textarea, { target: { value: "null" } });
    fireEvent.click(screen.getByRole("button", { name: /Render Page/i }));
    expect(
      screen.getAllByText(/Schema root must be an object or array/i).length,
    ).toBeGreaterThanOrEqual(1);

    // Page Settings persist when collapsing and reopening the builder
    const builderToggle = screen.getByRole("button", {
      name: /Component Reference/i,
    });
    fireEvent.click(builderToggle);
    fireEvent.click(screen.getByRole("button", { name: /Page Settings/i }));
    fireEvent.change(screen.getByLabelText("Page title"), {
      target: { value: "Persisted Title" },
    });
    fireEvent.click(builderToggle);
    fireEvent.click(builderToggle);
    fireEvent.click(screen.getByRole("button", { name: /Page Settings/i }));
    expect(screen.getByLabelText("Page title")).toHaveValue("Persisted Title");
  });
});
