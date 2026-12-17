import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CareerScreen, type CareerScreenConfig } from "../CareerScreen";
import { careerApi } from "../api";

const config: CareerScreenConfig = {
  resource: "things",
  title: "Things",
  description: "Test screen",
  viewRoles: ["administrator"],
  summary: (record) => [record.id],
  emptyText: "No things.",
};

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CareerScreen config={config} />
    </QueryClientProvider>,
  );
}

describe("CareerScreen", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("denies a role that may not view, without listing", async () => {
    vi.spyOn(careerApi, "session").mockResolvedValue({ id: "u", tenantId: "t", roles: ["student"] });
    const list = vi.spyOn(careerApi, "list");
    renderScreen();
    expect(await screen.findByText(/Access Restricted/)).toBeInTheDocument();
    expect(list).not.toHaveBeenCalled();
  });

  it("hides another tenant's records", async () => {
    vi.spyOn(careerApi, "session").mockResolvedValue({ id: "u", tenantId: "t", roles: ["administrator"] });
    vi.spyOn(careerApi, "list").mockResolvedValue({
      items: [{ id: "foreign", tenantId: "other", state: "draft", version: 1 }],
    });
    renderScreen();
    expect(await screen.findByText("No things.")).toBeInTheDocument();
    expect(screen.queryByText("foreign")).not.toBeInTheDocument();
  });
});
