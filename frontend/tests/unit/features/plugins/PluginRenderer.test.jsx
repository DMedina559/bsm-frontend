import { render, renderHook, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ToastProvider } from "../../../../src/contexts/ToastContext";
import PluginRenderer from "../../../../src/features/plugins/PluginRenderer";
import { PluginIcon } from "../../../../src/features/plugins/components/icons";
import { usePluginSubscriptions } from "../../../../src/features/plugins/usePluginPage";
import {
  PluginStreamSimulatorContext,
  createStreamSimulatorBus,
} from "../../../../src/features/plugins/streamSimulator";

const mockSubscribe = vi.fn();
const mockUnsubscribe = vi.fn();

vi.mock("../../../../src/contexts/WebSocketContext", () => ({
  useWebSocket: () => ({
    isConnected: true,
    subscribe: mockSubscribe,
    unsubscribe: mockUnsubscribe,
    addMessageListener: () => () => {},
  }),
}));

describe("PluginRenderer & plugin components", () => {
  beforeEach(() => {
    mockSubscribe.mockClear();
    mockUnsubscribe.mockClear();
  });
  it("handles malformed nodes, primitives, single-node children, and strips meta-props", () => {
    const { container } = render(
      <ToastProvider>
        <PluginRenderer
          schema={[
            null,
            false,
            42,
            "plain text",
            {
              type: "Container",
              props: {
                visibleIf: { field: "show", equals: true },
              },
              children: {
                type: "Text",
                props: { content: "Single child node", variant: "h4" },
              },
            },
          ]}
          formState={{ show: true }}
        />
      </ToastProvider>,
    );

    expect(screen.getByText("Single child node").tagName).toBe("H4");
    expect(container.textContent).toContain("42");
    expect(container.textContent).toContain("plain text");
    expect(container.querySelector("[visibleif]")).toBeNull();
  });

  it("ignores Object.prototype keys in PluginIcon", () => {
    const { container } = render(
      <>
        <PluginIcon name="toString" />
        <PluginIcon name="constructor" />
        <PluginIcon name="Server" ariaLabel="Server status icon" />
      </>,
    );
    expect(container.querySelectorAll("svg")).toHaveLength(3);
    expect(screen.getByLabelText("Server status icon")).toBeInTheDocument();
  });

  it("supports keyboard navigation and onTabChangeAction in Tabs", () => {
    const handleAction = vi.fn();
    render(
      <PluginRenderer
        handleAction={handleAction}
        schema={{
          type: "Tabs",
          props: {
            activeTab: "first",
            ariaLabel: "Sections",
            onTabChangeAction: {
              type: "navigate",
              dynamicParam: "tab",
            },
          },
          children: [
            {
              type: "Container",
              props: { id: "first", label: "First" },
              children: [{ type: "Text", props: { content: "Panel 1" } }],
            },
            {
              type: "Container",
              props: { id: "second", label: "Second" },
              children: [{ type: "Text", props: { content: "Panel 2" } }],
            },
          ],
        }}
      />,
    );

    const firstTab = screen.getByRole("tab", { name: "First" });
    fireEvent.keyDown(firstTab, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Second" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("Panel 2")).toBeVisible();
    expect(handleAction).toHaveBeenCalledWith({
      type: "navigate",
      dynamicParam: "tab",
      params: { tab: "second" },
    });
  });

  it("renders accessible Accordion controls and toggles content", () => {
    render(
      <PluginRenderer
        schema={{
          type: "Accordion",
          props: { title: "Advanced Options" },
          children: [{ type: "Text", props: { content: "Hidden details" } }],
        }}
      />,
    );
    const trigger = screen.getByRole("button", { name: "Advanced Options" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Hidden details")).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const region = screen.getByRole("region", { name: "Advanced Options" });
    expect(region).toHaveTextContent("Hidden details");
  });

  it("renders responsive Table with data-label, safe object cell fallback, and empty state", () => {
    const { container } = render(
      <PluginRenderer
        schema={[
          {
            type: "Table",
            props: {
              headers: ["Name", "Meta"],
              rows: [["Alpha", { nested: true }]],
            },
          },
          {
            type: "Table",
            props: {
              headers: ["Col A"],
              rows: [],
              emptyMessage: "Nothing here yet.",
            },
          },
        ]}
      />,
    );

    const cells = container.querySelectorAll("tbody td");
    expect(cells[0]).toHaveAttribute("data-label", "Name");
    expect(cells[1]).toHaveAttribute("data-label", "Meta");
    expect(cells[1]).toHaveTextContent('{"nested":true}');
    expect(screen.getByText("Nothing here yet.")).toBeInTheDocument();
  });

  it("renders internal SPA Links, external Links, blocked Links, and blocked Image fallbacks", () => {
    render(
      <MemoryRouter>
        <PluginRenderer
          schema={[
            {
              type: "Link",
              props: { href: "/app/monitor", label: "Go Monitor" },
            },
            {
              type: "Link",
              props: {
                href: "https://example.com/docs",
                label: "Docs",
                target: "_blank",
              },
            },
            {
              type: "Link",
              props: { href: "javascript:alert(1)", label: "Unsafe Link" },
            },
            {
              type: "Image",
              props: { src: "javascript:alert(1)", alt: "Bad image" },
            },
          ]}
        />
      </MemoryRouter>,
    );

    const spaLink = screen.getByRole("link", { name: "Go Monitor" });
    expect(spaLink).toHaveAttribute("href", "/monitor");

    const extLink = screen.getByRole("link", { name: "Docs" });
    expect(extLink).toHaveAttribute("target", "_blank");
    expect(extLink).toHaveAttribute("rel", "noopener noreferrer");

    expect(screen.queryByRole("link", { name: "Unsafe Link" })).toBeNull();
    expect(screen.getByText("Unsafe Link")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByText("Blocked unsafe image source")).toBeInTheDocument();
  });

  it("renders Grid, KeyValueList, EmptyState, and declarative DraggableList items", async () => {
    render(
      <PluginRenderer
        schema={[
          {
            type: "Grid",
            props: { columns: 2, gap: "12px" },
            children: [
              {
                type: "KeyValueList",
                props: {
                  items: [{ label: "Version", value: "1.21", monospace: true }],
                },
              },
              {
                type: "EmptyState",
                props: {
                  title: "No Items",
                  description: "Add an item to begin.",
                },
              },
            ],
          },
          {
            type: "DraggableList",
            props: {
              items: [{ id: "1", title: "Pack A", kind: "Behavior" }],
              itemTemplate: {
                type: "Text",
                props: { content: "{{item.title}} ({{item.kind}})" },
              },
            },
          },
        ]}
      />,
    );

    expect(screen.getByText("Version")).toBeInTheDocument();
    expect(screen.getByText("1.21")).toBeInTheDocument();
    expect(screen.getByText("No Items")).toBeInTheDocument();
    expect(await screen.findByText("Pack A (Behavior)")).toBeInTheDocument();
  });

  it("renders CopyField (with secret toggle and copy) and TagList", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <ToastProvider>
        <PluginRenderer
          schema={[
            {
              type: "CopyField",
              props: {
                label: "API Token",
                value: "secret-token-123",
                secret: true,
                helpText: "Keep this token safe.",
              },
            },
            {
              type: "TagList",
              props: {
                tags: [{ label: "Survival", variant: "success" }, "Bedrock"],
              },
            },
            {
              type: "TagList",
              props: { tags: [], emptyText: "No tags assigned" },
            },
          ]}
        />
      </ToastProvider>,
    );

    const field = screen.getByLabelText("API Token");
    expect(field).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "Show value" }));
    expect(field).toHaveAttribute("type", "text");

    fireEvent.click(screen.getByRole("button", { name: "Copy API Token" }));
    expect(writeText).toHaveBeenCalledWith("secret-token-123");

    expect(screen.getByText("Survival")).toBeInTheDocument();
    expect(screen.getByText("Bedrock")).toBeInTheDocument();
    expect(screen.getByText("No tags assigned")).toBeInTheDocument();
  });

  it("receives simulated WebSocket frames via PluginStreamSimulatorContext", async () => {
    const bus = createStreamSimulatorBus();
    render(
      <PluginStreamSimulatorContext value={bus}>
        <PluginRenderer
          schema={[
            {
              type: "LogViewer",
              props: { socketTopic: "plugin:demo:logs", lines: ["Booted"] },
            },
            {
              type: "StatCard",
              props: {
                label: "TPS",
                value: "19.0",
                socketTopic: "plugin:demo:stats",
                dataKey: "tps",
              },
            },
          ]}
        />
      </PluginStreamSimulatorContext>,
    );

    expect(screen.getByText("Booted")).toBeInTheDocument();
    expect(screen.getByText("19.0")).toBeInTheDocument();

    bus.emit({ topic: "plugin:demo:logs", data: "[INFO] Live frame arrived" });
    bus.emit({ topic: "plugin:demo:stats", data: { tps: "20.0" } });

    expect(
      await screen.findByText("[INFO] Live frame arrived"),
    ).toBeInTheDocument();
    expect(await screen.findByText("20.0")).toBeInTheDocument();

    // Non-primitive object payload at dataKey should render safely instead of crashing React
    bus.emit({
      topic: "plugin:demo:stats",
      data: { tps: { avg: 19.8, min: 19.5 } },
    });
    expect(
      await screen.findByText('{"avg":19.8,"min":19.5}'),
    ).toBeInTheDocument();
  });

  it("renders CodeBlock without ToastProvider and safely formats object Table headers and KeyValueList values", () => {
    render(
      <PluginRenderer
        schema={[
          {
            type: "CodeBlock",
            props: { title: "CLI", content: "bsm --version" },
          },
          {
            type: "Table",
            props: {
              headers: [{ title: "Custom Header" }, "Status"],
              rows: [["Row 1", "OK"]],
            },
          },
          {
            type: "KeyValueList",
            props: {
              items: [{ label: "Config", value: { enabled: true } }],
            },
          },
          {
            type: "Chart",
            props: {
              type: "pie",
              dataKey: "count",
              data: [{ name: "Online", count: 5 }],
            },
          },
        ]}
      />,
    );

    expect(screen.getByText("bsm --version")).toBeInTheDocument();
    expect(screen.getByText('{"title":"Custom Header"}')).toBeInTheDocument();
    expect(screen.getByText('{"enabled":true}')).toBeInTheDocument();
  });

  it("fires FileUpload onChangeAction and applies required attributes on Switch, Checkbox, and FileUpload", () => {
    const handleAction = vi.fn();
    const handleInputChange = vi.fn();
    const { container } = render(
      <PluginRenderer
        handleAction={handleAction}
        handleInputChange={handleInputChange}
        schema={[
          {
            type: "Switch",
            props: { id: "agreeSwitch", label: "Enable Sync", required: true },
          },
          {
            type: "Checkbox",
            props: { id: "agreeBox", label: "Accept Terms", required: true },
          },
          {
            type: "FileUpload",
            props: {
              id: "packFile",
              label: "Pack Archive",
              required: true,
              onChangeAction: {
                type: "toast",
                message: "File selected",
              },
            },
          },
        ]}
      />,
    );

    const toggle = screen.getByRole("switch", { name: /Enable Sync/i });
    const checkbox = screen.getByRole("checkbox", { name: /Accept Terms/i });
    expect(toggle).toBeRequired();
    expect(checkbox).toBeRequired();

    const fileInput = container.querySelector('input[type="file"]');
    expect(fileInput).toBeRequired();
    const file = new File(["zip"], "pack.mcpack", { type: "application/zip" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    expect(handleInputChange).toHaveBeenCalledWith("packFile", file);
    expect(handleAction).toHaveBeenCalledWith({
      type: "toast",
      message: "File selected",
    });
  });

  it("skips live WebSocket subscriptions when usePluginSubscriptions has enabled: false", () => {
    const schema = {
      websocketSubscriptions: ["plugin:demo:{server}:logs"],
      body: [],
    };

    const { rerender, unmount } = renderHook(
      ({ enabled }) => usePluginSubscriptions(schema, "Survival", { enabled }),
      { initialProps: { enabled: false } },
    );

    expect(mockSubscribe).not.toHaveBeenCalled();

    rerender({ enabled: true });
    expect(mockSubscribe).toHaveBeenCalledWith("plugin:demo:Survival:logs", 0, [
      "plugin:demo:Survival:logs",
    ]);

    unmount();
    expect(mockUnsubscribe).toHaveBeenCalledWith(
      "plugin:demo:Survival:logs",
      0,
      ["plugin:demo:Survival:logs"],
    );
  });

  it("renders booleans in StatCard/Table/KeyValueList, keeps plain JSON objects with type in Table, and guards Modal id=null & Input type=file", () => {
    const { container } = render(
      <MemoryRouter>
        <ToastProvider>
          <PluginRenderer
            dryRun
            schema={[
              {
                type: "StatCard",
                props: { label: "Online", value: true },
              },
              {
                type: "KeyValueList",
                props: { items: [{ label: "Enabled", value: false }] },
              },
              {
                type: "Table",
                props: {
                  headers: ["Flag", "Data"],
                  rows: [[true, { type: "bedrock", port: 19132 }]],
                },
              },
              {
                type: "Modal",
                props: { id: null, title: "Should Stay Closed" },
                children: [
                  { type: "Text", props: { content: "Hidden modal" } },
                ],
              },
              {
                type: "Input",
                props: { id: "safeInput", label: "Safe", type: "file" },
              },
              {
                type: "Slider",
                props: {
                  id: "vol",
                  label: "Volume",
                  min: 10,
                  max: 100,
                  unit: "%",
                },
              },
              {
                type: "LogViewer",
                props: { lines: ["Line 1"], entries: [null] },
              },
            ]}
          />
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(screen.getAllByText("true").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("false")).toBeInTheDocument();
    expect(
      screen.getByText('{"type":"bedrock","port":19132}'),
    ).toBeInTheDocument();
    expect(screen.queryByText("Hidden modal")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Safe")).toHaveAttribute("type", "text");
    expect(screen.getByText("10%")).toBeInTheDocument();
    expect(screen.getByRole("log")).toHaveTextContent("Line 1");
    expect(container.querySelector(".plugin-unknown-component")).toBeNull();
  });
});
