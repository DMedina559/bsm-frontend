import React from "react";
import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Logs from "../../../src/pages/Logs";
import { render } from "../../support/utils";
import * as api from "../../support/httpFixtures";
import { fixtureResponse } from "../../support/fixtures";

vi.mock("../../../src/api/transport", async (importOriginal) => {
  const { createHttpTransport } = await import("../../support/httpFixtures");
  return createHttpTransport(await importOriginal());
});

describe("Logs workspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const respond = (url) =>
      Promise.resolve(fixtureResponse(new URL(url, "http://bsm.test")));
    api.get.mockImplementation(respond);
    api.request.mockImplementation(respond);
  });

  it("opens Application Log by default and lets users add, maximize, and close server log panes", async () => {
    render(<Logs />);

    expect(
      await screen.findByRole("heading", { name: "Application Log" }),
    ).toBeInTheDocument();

    const addSelect = await screen.findByLabelText("Select log source to add");
    fireEvent.change(addSelect, { target: { value: "server:Survival" } });
    fireEvent.click(screen.getByRole("button", { name: /Add pane/i }));

    expect(
      await screen.findByRole("heading", { name: "Server: Survival" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Maximize Server: Survival" }),
    );
    expect(
      screen.queryByRole("heading", { name: "Application Log" }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Restore Server: Survival" }),
    );
    expect(
      screen.getByRole("heading", { name: "Application Log" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Close Server: Survival" }),
    );
    expect(
      screen.queryByRole("heading", { name: "Server: Survival" }),
    ).not.toBeInTheDocument();
  });
});
