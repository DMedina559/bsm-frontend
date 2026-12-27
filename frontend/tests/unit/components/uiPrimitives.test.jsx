import React, { useState } from "react";
import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  PageHeader,
  LoadingState,
  CardGridSkeleton,
  TableSkeleton,
  EmptyState,
  Tabs,
  TabPanel,
  SearchInput,
  CopyButton,
} from "../../../src/components/ui";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Shared UI primitives", () => {
  it("renders PageHeader with title, description, server badge, and actions", () => {
    render(
      <PageHeader
        title="Monitor"
        description="Live server metrics and console."
        serverName="survival"
        actions={<button type="button">Refresh</button>}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "Monitor" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Live server metrics and console."),
    ).toBeInTheDocument();
    expect(screen.getByText("survival")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh" })).toBeInTheDocument();
  });

  it("renders LoadingState and skeleton regions with accessible status roles", () => {
    render(
      <div>
        <LoadingState label="Loading backups..." />
        <CardGridSkeleton count={2} label="Loading fleet..." />
        <TableSkeleton rows={3} columns={3} label="Loading rows..." />
      </div>,
    );
    expect(screen.getByText("Loading backups...")).toBeInTheDocument();
    expect(
      screen.getByRole("status", { name: "Loading fleet..." }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("status", { name: "Loading rows..." }),
    ).toBeInTheDocument();
  });

  it("renders EmptyState with title, description, and CTA action", () => {
    render(
      <EmptyState
        title="No servers installed"
        description="Install your first Bedrock server to get started."
        action={<button type="button">Install Server</button>}
      />,
    );
    expect(screen.getByText("No servers installed")).toBeInTheDocument();
    expect(
      screen.getByText("Install your first Bedrock server to get started."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Install Server" }),
    ).toBeInTheDocument();
  });

  it("supports WAI-ARIA keyboard navigation and roving tabIndex in Tabs", () => {
    function DemoTabs() {
      const [active, setActive] = useState("one");
      return (
        <>
          <Tabs
            idPrefix="demo"
            ariaLabel="Demo sections"
            activeTab={active}
            onChange={setActive}
            tabs={[
              { id: "one", label: "One" },
              { id: "two", label: "Two", disabled: true },
              { id: "three", label: "Three", badge: 4 },
            ]}
          />
          <TabPanel id="one" idPrefix="demo" active={active === "one"}>
            Panel One
          </TabPanel>
          <TabPanel id="three" idPrefix="demo" active={active === "three"}>
            Panel Three
          </TabPanel>
        </>
      );
    }

    render(<DemoTabs />);
    const tabOne = screen.getByRole("tab", { name: "One" });
    const tabThree = screen.getByRole("tab", { name: /Three/ });

    expect(tabOne).toHaveAttribute("tabindex", "0");
    expect(tabThree).toHaveAttribute("tabindex", "-1");
    expect(tabOne).toHaveAttribute("aria-controls", "demo-panel-one");
    expect(screen.getByText("Panel One")).toBeInTheDocument();

    tabOne.focus();
    fireEvent.keyDown(tabOne, { key: "ArrowRight" });
    expect(tabThree).toHaveAttribute("aria-selected", "true");
    expect(tabThree).toHaveAttribute("tabindex", "0");
    expect(screen.getByText("Panel Three")).toBeInTheDocument();

    fireEvent.keyDown(tabThree, { key: "Home" });
    expect(tabOne).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(tabOne, { key: "End" });
    expect(tabThree).toHaveAttribute("aria-selected", "true");
  });

  it("updates and clears value in SearchInput", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <SearchInput
        value=""
        onChange={onChange}
        placeholder="Filter..."
        ariaLabel="Filter items"
      />,
    );
    const input = screen.getByRole("searchbox", { name: "Filter items" });
    fireEvent.change(input, { target: { value: "bedrock" } });
    expect(onChange).toHaveBeenCalledWith("bedrock");

    rerender(
      <SearchInput
        value="bedrock"
        onChange={onChange}
        placeholder="Filter..."
        ariaLabel="Filter items"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("handles clipboard success and unavailable clipboard in CopyButton", async () => {
    const onCopySuccess = vi.fn();
    const onCopyError = vi.fn();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    const { rerender } = render(
      <CopyButton
        value="abc-123"
        onCopySuccess={onCopySuccess}
        onCopyError={onCopyError}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await waitFor(() => expect(onCopySuccess).toHaveBeenCalledTimes(1));
    expect(writeText).toHaveBeenCalledWith("abc-123");

    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });
    rerender(
      <CopyButton
        value="abc-123"
        onCopySuccess={onCopySuccess}
        onCopyError={onCopyError}
      />,
    );
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(onCopyError).toHaveBeenCalledTimes(1));

    const originalExecCommand = document.execCommand;
    document.execCommand = vi.fn(() => true);
    try {
      fireEvent.click(screen.getByRole("button"));
      await waitFor(() => expect(onCopySuccess).toHaveBeenCalledTimes(2));
      expect(document.execCommand).toHaveBeenCalledWith("copy");
    } finally {
      document.execCommand = originalExecCommand;
    }
  });
});
