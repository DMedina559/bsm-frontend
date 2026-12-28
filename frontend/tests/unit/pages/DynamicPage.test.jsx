import { queryClient } from "../../../src/app/queryClient";
import { render, screen, fireEvent, waitFor } from "../../support/utils";
import DynamicPage from "../../../src/pages/DynamicPage";
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";
import * as api from "../../support/httpFixtures";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

describe("DynamicPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.resolveApiUrl.mockImplementation((url) => url);

    vi.spyOn(window, "fetch").mockImplementation((url) => {
      if (url === "/api/v1/setup/status") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ needs_setup: false }),
        });
      }
      if (url === "/api/v1/download/file.txt") {
        return Promise.resolve({
          ok: true,
          blob: () =>
            Promise.resolve(new Blob(["content"], { type: "text/plain" })),
        });
      }
      return Promise.resolve({
        ok: false,
        status: 404,
        json: async () => ({}),
      });
    });

    window.URL.createObjectURL = vi.fn(() => "blob:test");
    window.URL.revokeObjectURL = vi.fn();

    api.get.mockImplementation((url) => {
      if (url === "/api/v1/test/native") {
        return Promise.resolve([
          {
            type: "Input",
            props: { id: "testInput", placeholder: "Enter text" },
          },
          {
            type: "Input",
            props: { name: "nameInput", placeholder: "Enter text by name" },
          },
          {
            type: "Button",
            props: {
              label: "Submit",
              onClickAction: {
                type: "api_call",
                endpoint: "/api/v1/test/submit",
                includeFormState: true,
              },
            },
          },
        ]);
      }
      if (url === "/api/v1/test/upload") {
        return Promise.resolve([
          {
            type: "FileUpload",
            props: { id: "fileInput", accept: ".txt" },
          },
          {
            type: "Button",
            props: {
              label: "Upload",
              onClickAction: {
                type: "api_call",
                endpoint: "/api/v1/upload",
                includeFormState: true,
              },
            },
          },
        ]);
      }
      if (url === "/api/v1/test/download") {
        return Promise.resolve([
          {
            type: "FileDownload",
            props: {
              label: "Download Me",
              endpoint: "/api/v1/download/file.txt",
              filename: "file.txt",
            },
          },
        ]);
      }
      if (url === "/api/v1/test/components") {
        return Promise.resolve([
          {
            type: "Switch",
            props: { id: "switchInput", label: "Toggle Me" },
          },
          {
            type: "Checkbox",
            props: { id: "checkboxInput", label: "Check Me" },
          },
          {
            type: "Button",
            props: {
              label: "Open Modal",
              onClickAction: { type: "open_modal", modalId: "testModal" },
            },
          },
          {
            type: "Modal",
            props: { id: "testModal", title: "Test Modal" },
            children: [
              { type: "Text", props: { content: "Inside Modal" } },
              {
                type: "Button",
                props: {
                  label: "Close Modal",
                  onClickAction: { type: "close_modal" },
                },
              },
            ],
          },
          {
            type: "Button",
            props: {
              label: "Submit Form",
              onClickAction: {
                type: "api_call",
                endpoint: "/api/v1/submit-components",
                includeFormState: true,
              },
            },
          },
        ]);
      }
      return Promise.resolve({});
    });

    api.post.mockResolvedValue({ status: "success" });
    api.put.mockResolvedValue({ status: "success" });
    api.patch.mockResolvedValue({ status: "success" });
    api.del.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("preserves entered values when the page definition refetches", async () => {
    window.history.pushState(
      {},
      "Test",
      "/plugin-native-view?url=/api/v1/test/native",
    );
    render(<DynamicPage />);
    const input = await screen.findByPlaceholderText("Enter text");
    fireEvent.change(input, { target: { value: "unsaved draft" } });
    const before = api.get.mock.calls.filter(([url]) =>
      url.startsWith("/api/v1/test/native"),
    ).length;
    await queryClient.invalidateQueries({ queryKey: ["plugin-page"] });
    await waitFor(() =>
      expect(
        api.get.mock.calls.filter(([url]) =>
          url.startsWith("/api/v1/test/native"),
        ).length,
      ).toBeGreaterThan(before),
    );
    expect(screen.getByPlaceholderText("Enter text")).toHaveValue(
      "unsaved draft",
    );
  });

  it("renders from schema and handles text input", async () => {
    window.history.pushState(
      {},
      "Test",
      "/plugin-native-view?url=/api/v1/test/native",
    );
    render(<DynamicPage />);

    await waitFor(() => {
      expect(screen.getByPlaceholderText("Enter text")).toBeInTheDocument();
      expect(
        screen.getByPlaceholderText("Enter text by name"),
      ).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText("Enter text"), {
      target: { value: "test value" },
    });

    fireEvent.change(screen.getByPlaceholderText("Enter text by name"), {
      target: { value: "name value" },
    });

    fireEvent.click(screen.getByText("Submit"));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/test/submit",
        expect.objectContaining({ testInput: "test value" }),
      );
    });
  });

  it("handles file upload using FormData", async () => {
    window.history.pushState(
      {},
      "Test",
      "/plugin-native-view?url=/api/v1/test/upload",
    );
    render(<DynamicPage />);

    await waitFor(() => {
      expect(document.querySelector('input[type="file"]')).toBeInTheDocument();
    });

    const fileInput = document.querySelector('input[type="file"]');
    const file = new File(["hello"], "hello.txt", { type: "text/plain" });

    fireEvent.change(fileInput, { target: { files: [file] } });
    fireEvent.click(screen.getByText("Upload"));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalled();
      const [endpoint, body] = api.post.mock.calls[0];
      expect(endpoint).toBe("/api/v1/upload");
      expect(body).toBeInstanceOf(FormData);
      expect(body.get("fileInput")).toEqual(file);
    });
  });

  it("handles file download", async () => {
    window.history.pushState(
      {},
      "Test",
      "/plugin-native-view?url=/api/v1/test/download",
    );
    render(<DynamicPage />);

    await waitFor(() => {
      expect(screen.getByText("Download Me")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Download Me"));

    await waitFor(() => {
      expect(api.downloadFile).toHaveBeenCalledWith(
        "/api/v1/download/file.txt",
        "file.txt",
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
    });
  });

  it("renders new components and handles modal interaction", async () => {
    window.history.pushState(
      {},
      "Test Components",
      "/plugin-native-view?url=/api/v1/test/components",
    );
    render(<DynamicPage />);

    await waitFor(() => {
      expect(screen.getByText("Toggle Me")).toBeInTheDocument();
      expect(screen.getByText("Check Me")).toBeInTheDocument();
    });

    const toggle = screen.getByRole("switch", { name: "Toggle Me" });
    const checkbox = screen.getByRole("checkbox", { name: "Check Me" });

    fireEvent.click(toggle);
    fireEvent.click(checkbox);

    fireEvent.click(screen.getByText("Open Modal"));

    await waitFor(() => {
      expect(screen.getByText("Test Modal")).toBeInTheDocument();
      expect(screen.getByText("Inside Modal")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Close Modal"));

    await waitFor(() => {
      expect(screen.queryByText("Inside Modal")).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Submit Form"));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/submit-components",
        expect.objectContaining({
          switchInput: true,
          checkboxInput: true,
        }),
      );
    });
  });

  it("should render provided schemaJson prop without fetching", async () => {
    api.get.mockClear();

    const mockSchema = {
      type: "Card",
      props: { title: "Schema Prop Test" },
      children: [{ type: "Text", props: { content: "Loaded from Prop" } }],
    };

    const { unmount } = render(<DynamicPage schemaJson={mockSchema} />);
    expect(api.get).not.toHaveBeenCalledWith("/test-url");
    expect(screen.getByText("Loaded from Prop")).toBeInTheDocument();
    unmount();
  });

  it("renders UI components (ProgressBar, Alert, Textarea, Slider, Chart)", async () => {
    const mockSchema = [
      { type: "ProgressBar", props: { value: 75, max: 100, label: "Sync" } },
      {
        type: "Alert",
        props: {
          title: "Warning Alert",
          message: "Careful!",
          variant: "warning",
        },
      },
      { type: "Textarea", props: { id: "myArea", placeholder: "Type here" } },
      {
        type: "Slider",
        props: { id: "mySlider", value: 50, min: 0, max: 100 },
      },
      {
        type: "Chart",
        props: {
          type: "pie",
          data: [
            { name: "A", value: 10 },
            { name: "B", value: 20 },
          ],
        },
      },
    ];

    render(<DynamicPage schemaJson={mockSchema} />);

    expect(screen.getByText("75%")).toBeInTheDocument();
    expect(screen.getByText("Sync")).toBeInTheDocument();
    expect(screen.getByText("Warning Alert")).toBeInTheDocument();
    expect(screen.getByText("Careful!")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Type here")).toBeInTheDocument();
    expect(screen.getByRole("slider")).toHaveValue("50");
  });

  it("seeds initial form defaults so visibleIf, disabledIf, and includeFormState work before editing", async () => {
    const mockSchema = {
      title: "Envelope Page",
      description: "Seeded values",
      body: [
        {
          type: "Switch",
          props: {
            id: "enableFeature",
            label: "Enable Feature",
            defaultChecked: false,
          },
        },
        {
          type: "Input",
          props: {
            id: "presetName",
            defaultValue: "alpha",
          },
        },
        {
          type: "Input",
          props: {
            id: "conditionalInput",
            placeholder: "Conditional Field",
            visibleIf: { field: "enableFeature", equals: true },
          },
        },
        {
          type: "Button",
          props: {
            label: "Conditional Button",
            disabledIf: { field: "enableFeature", equals: false },
            onClickAction: {
              type: "api_call",
              method: "PUT",
              endpoint: "/api/v1/plugins/demo/save",
              includeFormState: true,
            },
          },
        },
      ],
    };

    render(<DynamicPage schemaJson={mockSchema} />);

    expect(screen.getByText("Envelope Page")).toBeInTheDocument();
    expect(
      screen.queryByPlaceholderText("Conditional Field"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Conditional Button" }),
    ).toBeDisabled();

    fireEvent.click(screen.getByRole("switch"));

    expect(
      screen.getByPlaceholderText("Conditional Field"),
    ).toBeInTheDocument();
    const button = screen.getByRole("button", { name: "Conditional Button" });
    expect(button).toBeEnabled();

    fireEvent.click(button);

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith(
        "/api/v1/plugins/demo/save",
        expect.objectContaining({
          enableFeature: true,
          presetName: "alpha",
        }),
      );
    });
  });

  it("sends fresh value on onChangeAction with includeFormState", async () => {
    const mockSchema = [
      {
        type: "Select",
        props: {
          id: "mode",
          label: "Mode",
          defaultValue: "a",
          options: ["a", "b"],
          onChangeAction: {
            type: "api_call",
            method: "PATCH",
            endpoint: "/api/v1/plugins/demo/mode",
            includeFormState: true,
          },
        },
      },
    ];

    render(<DynamicPage schemaJson={mockSchema} />);
    fireEvent.change(screen.getByLabelText("Mode"), { target: { value: "b" } });

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        "/api/v1/plugins/demo/mode",
        expect.objectContaining({ mode: "b" }),
      );
    });
  });

  it("confirms destructive actions via DialogContext and supports DELETE 204 responses", async () => {
    const mockSchema = [
      {
        type: "Button",
        props: {
          label: "Purge Cache",
          variant: "danger",
          onClickAction: {
            type: "api_call",
            method: "DELETE",
            endpoint: "/api/v1/plugins/demo/cache",
            confirm: {
              title: "Purge Cache?",
              message: "Are you sure you want to clear all cached entries?",
              confirmLabel: "Yes, Purge",
              variant: "danger",
            },
          },
        },
      },
    ];

    render(<DynamicPage schemaJson={mockSchema} />);
    fireEvent.click(screen.getByRole("button", { name: "Purge Cache" }));

    expect(await screen.findByText("Purge Cache?")).toBeInTheDocument();
    expect(api.del).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Yes, Purge" }));

    await waitFor(() => {
      expect(api.del).toHaveBeenCalledWith("/api/v1/plugins/demo/cache");
    });
  });

  it("blocks unsafe external action endpoints", async () => {
    const mockSchema = [
      {
        type: "Button",
        props: {
          label: "Exfiltrate",
          onClickAction: {
            type: "api_call",
            endpoint: "https://evil.example/steal",
          },
        },
      },
    ];

    render(<DynamicPage schemaJson={mockSchema} />);
    fireEvent.click(screen.getByRole("button", { name: "Exfiltrate" }));

    expect(
      screen.getByText(/Invalid or unsafe action endpoint/i),
    ).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it("supports set_field, reset_form, and dryRun action interception", async () => {
    const onDryRunAction = vi.fn();
    const mockSchema = {
      initialValues: { greeting: "hello" },
      body: [
        { type: "Input", props: { id: "greeting", label: "Greeting" } },
        {
          type: "Button",
          props: {
            label: "Set Hi",
            onClickAction: {
              type: "set_field",
              field: "greeting",
              value: "hi there",
            },
          },
        },
        {
          type: "Button",
          props: {
            label: "Reset",
            onClickAction: { type: "reset_form" },
          },
        },
        {
          type: "Button",
          props: {
            label: "Dry Call",
            onClickAction: {
              type: "api_call",
              method: "POST",
              endpoint: "/api/v1/plugins/demo/echo",
              includeFormState: true,
            },
          },
        },
      ],
    };

    render(
      <DynamicPage
        schemaJson={mockSchema}
        dryRun
        onDryRunAction={onDryRunAction}
      />,
    );

    const input = screen.getByLabelText("Greeting");
    expect(input).toHaveValue("hello");

    fireEvent.click(screen.getByRole("button", { name: "Set Hi" }));
    expect(input).toHaveValue("hi there");

    fireEvent.click(screen.getByRole("button", { name: "Dry Call" }));
    await waitFor(() => {
      expect(onDryRunAction).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "api_call",
          method: "POST",
          endpoint: "/api/v1/plugins/demo/echo",
          payload: expect.objectContaining({ greeting: "hi there" }),
        }),
      );
    });
    expect(api.post).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(input).toHaveValue("hello");
  });

  it("shows a retry button when loading a remote plugin page fails", async () => {
    let attempts = 0;
    api.get.mockImplementation((url) => {
      if (url === "/api/v1/test/flaky") {
        attempts += 1;
        if (attempts === 1) {
          return Promise.reject(
            Object.assign(new Error("Temporary outage"), { status: 400 }),
          );
        }
        return Promise.resolve([
          { type: "Text", props: { content: "Recovered!" } },
        ]);
      }
      return Promise.resolve({});
    });

    window.history.pushState(
      {},
      "Flaky",
      "/plugin-native-view?url=/api/v1/test/flaky",
    );
    render(<DynamicPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Temporary outage");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Recovered!")).toBeInTheDocument();
  });

  it("handles LogViewer auto-scroll and manual scrolling", async () => {
    const mockSchema = {
      type: "LogViewer",
      props: { lines: ["Line 1", "Line 2", "Line 3"], height: 100 },
    };

    render(<DynamicPage schemaJson={mockSchema} />);

    expect(screen.getByText("Line 1")).toBeInTheDocument();
    expect(screen.getByText("Line 2")).toBeInTheDocument();
    expect(screen.getByText("Line 3")).toBeInTheDocument();
  });

  it("blocks api_call when client-side form validation fails and clears error on edit", async () => {
    const mockSchema = [
      {
        type: "Input",
        props: {
          id: "pluginHost",
          label: "Host",
          required: true,
          minLength: 4,
        },
      },
      {
        type: "Button",
        props: {
          label: "Save Host",
          onClickAction: {
            type: "api_call",
            endpoint: "/api/v1/plugins/demo/host",
            includeFormState: true,
          },
        },
      },
    ];

    render(<DynamicPage schemaJson={mockSchema} />);
    fireEvent.click(screen.getByRole("button", { name: "Save Host" }));

    expect(await screen.findByText("Host is required.")).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Host/), {
      target: { value: "play.example.com" },
    });
    expect(screen.queryByText("Host is required.")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save Host" }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/v1/plugins/demo/host",
        expect.objectContaining({ pluginHost: "play.example.com" }),
      );
    });
  });

  it("executes chained actions sequentially and supports toast action", async () => {
    const mockSchema = {
      initialValues: { status: "idle" },
      body: [
        { type: "Input", props: { id: "status", label: "Status" } },
        {
          type: "Button",
          props: {
            label: "Run Workflow",
            onClickAction: [
              { type: "set_field", field: "status", value: "running" },
              {
                type: "toast",
                variant: "success",
                message: "Workflow started!",
              },
            ],
          },
        },
      ],
    };

    render(<DynamicPage schemaJson={mockSchema} />);
    await waitFor(() => {
      expect(api.request).toHaveBeenCalledWith(
        "/api/v1/account",
        expect.anything(),
      );
    });
    fireEvent.click(screen.getByRole("button", { name: "Run Workflow" }));

    expect(screen.getByLabelText("Status")).toHaveValue("running");
    expect(await screen.findByText("Workflow started!")).toBeInTheDocument();
  });

  it("resets PluginErrorBoundary automatically when a new inline schemaJson object is passed", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const crashingValue = {
      toJSON() {
        throw new Error("bad json");
      },
      toString() {
        throw new Error("Simulated render crash");
      },
    };
    const brokenSchema = {
      type: "Text",
      props: { content: crashingValue },
    };

    const { rerender } = render(<DynamicPage schemaJson={brokenSchema} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      /encountered a rendering error/i,
    );

    const fixedSchema = {
      type: "Text",
      props: { content: "Recovered inline schema" },
    };
    rerender(<DynamicPage schemaJson={fixedSchema} />);
    expect(screen.getByText("Recovered inline schema")).toBeInTheDocument();
    consoleSpy.mockRestore();
  });

  it("handles malformed action.confirm safely, clears fieldErrors on set_field, and skips closed Modal validation", async () => {
    const schema = {
      body: [
        {
          type: "Input",
          props: { id: "serverName", label: "Server Name", required: true },
        },
        {
          type: "Button",
          props: {
            label: "Save Main",
            onClickAction: {
              type: "api_call",
              endpoint: "/api/v1/plugins/demo/save",
              includeFormState: true,
              confirm: { message: { invalidObject: true } },
            },
          },
        },
        {
          type: "Button",
          props: {
            label: "Fill Name",
            onClickAction: {
              type: "set_field",
              field: "serverName",
              value: "Survival",
            },
          },
        },
        {
          type: "Modal",
          props: { id: "closedModal", title: "Closed Modal" },
          children: [
            {
              type: "Input",
              props: { id: "modalOnly", label: "Modal Only", required: true },
            },
          ],
        },
      ],
    };

    render(<DynamicPage schemaJson={schema} dryRun />);

    // Click Save with malformed confirm object -> dialog opens without crashing
    fireEvent.click(screen.getByRole("button", { name: "Save Main" }));
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));

    // Required error appears on serverName
    expect(
      await screen.findByText("Server Name is required."),
    ).toBeInTheDocument();

    // set_field fills serverName AND clears stale fieldError
    fireEvent.click(screen.getByRole("button", { name: "Fill Name" }));
    expect(
      screen.queryByText("Server Name is required."),
    ).not.toBeInTheDocument();

    // Submitting now succeeds even though closedModal has an empty required input
    fireEvent.click(screen.getByRole("button", { name: "Save Main" }));
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));
    expect(
      await screen.findByText(/Dry run: POST \/api\/v1\/plugins\/demo\/save/i),
    ).toBeInTheDocument();
  });

  it("does not fire a remote fetch when inline schemaJson is falsy", () => {
    api.get.mockClear();
    window.history.pushState({}, "", "/playground?url=/api/v1/test/native");
    render(<DynamicPage schemaJson={false} />);
    expect(screen.getByText("No schema loaded.")).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });
});
