import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { displayComponents } from "../../../src/features/plugins/components/display";
import { layoutComponents } from "../../../src/features/plugins/components/layout";

vi.mock("../../../src/utils/pluginUrl", () => ({
  resolvePluginUrl: (url) => url,
}));
vi.mock("../../../src/contexts/WebSocketContext", () => ({
  useWebSocket: () => ({ addMessageListener: () => () => {} }),
}));

it("keeps scripted plugin frames isolated from the application origin", () => {
  const Frame = displayComponents.iframe;
  render(<Frame src="https://example.com/plugin" title="Plugin frame" />);
  const permissions = screen
    .getByTitle("Plugin frame")
    .getAttribute("sandbox")
    .split(" ");
  expect(permissions).toContain("allow-scripts");
  expect(permissions).not.toContain("allow-same-origin");
});

it("renders nested tab children and ignores conditional empty children", () => {
  const Tabs = layoutComponents.Tabs;
  render(
    <Tabs activeTab="second">
      {false}
      {[
        <div id="first" label="First" key="first">
          First content
        </div>,
        [
          <div id="second" label="Second" key="second">
            Second content
          </div>,
        ],
      ]}
    </Tabs>,
  );
  expect(screen.getByRole("tab", { name: "Second" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.getByText("Second content")).toBeVisible();
  expect(screen.queryByText("First content")).not.toBeInTheDocument();
});

it("safely ignores Object.prototype component names and evaluates visibleIf on StatCard", async () => {
  const { default: PluginRenderer } =
    await import("../../../src/features/plugins/PluginRenderer");
  render(
    <PluginRenderer
      schema={[
        { type: "constructor", props: {} },
        { type: "toString", props: {} },
        {
          type: "StatCard",
          props: {
            label: "Hidden metric",
            value: "42",
            visibleIf: { field: "show", equals: true },
          },
        },
        {
          type: "StatCard",
          props: {
            label: "Visible metric",
            value: "99",
            visibleIf: { field: "show", equals: false },
          },
        },
      ]}
      formState={{ show: false }}
    />,
  );
  expect(
    screen.getByText("Unknown component: constructor"),
  ).toBeInTheDocument();
  expect(screen.getByText("Unknown component: toString")).toBeInTheDocument();
  expect(screen.queryByText("Hidden metric")).not.toBeInTheDocument();
  expect(screen.getByText("Visible metric")).toBeInTheDocument();
});

it("defaults to the first string-id tab when activeTab is omitted", () => {
  const Tabs = layoutComponents.Tabs;
  render(
    <Tabs>
      <div id="first" label="First">
        First content
      </div>
      <div id="second" label="Second">
        Second content
      </div>
    </Tabs>,
  );
  expect(screen.getByRole("tab", { name: "First" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.getByText("First content")).toBeVisible();
});
