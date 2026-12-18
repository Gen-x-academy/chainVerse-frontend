import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiConflictError } from "@/src/lib/api-client";
import { ResumeGeneration } from "../ResumeGeneration";
import type { ResumeRecord } from "../types";

const record: ResumeRecord = {
  id: "resume-1",
  tenantId: "tenant-1",
  ownerId: "user-1",
  state: "ready",
  version: 1,
  targetRole: "Frontend Engineer",
  template: "classic",
  sourceIds: ["source-1"],
  preview: {
    name: "Ada Lovelace",
    headline: "Frontend Engineer",
    summary: "Accessible interface engineer.",
    experience: [],
    education: [],
    skills: ["TypeScript"],
    credentials: ["Verified certificate"],
  },
  createdAt: "2026-12-18T10:00:00Z",
  updatedAt: "2026-12-18T10:00:00Z",
};

function apiFixture() {
  return {
    session: vi.fn().mockResolvedValue({
      id: "user-1",
      tenantId: "tenant-1",
      roles: ["student"],
    }),
    profileSources: vi.fn().mockResolvedValue({
      items: [
        {
          id: "source-1",
          kind: "profile",
          label: "Verified profile",
          verifiedAt: "2026-12-18T09:00:00Z",
          content: "Ada Lovelace",
        },
      ],
    }),
    list: vi.fn().mockResolvedValue({ items: [] }),
    generate: vi.fn().mockResolvedValue(record),
    createVersion: vi.fn(),
    export: vi.fn(),
  };
}

function renderWorkflow(api: ReturnType<typeof apiFixture>) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ResumeGeneration api={api} />
    </QueryClientProvider>,
  );
}

describe("ResumeGeneration", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("denies a role that cannot generate resumes", async () => {
    const api = apiFixture();
    api.session.mockResolvedValue({ id: "u", tenantId: "tenant-1", roles: ["recruiter"] });
    renderWorkflow(api);

    expect(await screen.findByText(/Access Restricted/)).toBeInTheDocument();
    expect(api.profileSources).not.toHaveBeenCalled();
    expect(api.list).not.toHaveBeenCalled();
  });

  it("generates a role-targeted resume from selected verified data", async () => {
    const api = apiFixture();
    api.list
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValue({ items: [record] });
    renderWorkflow(api);
    const user = userEvent.setup();

    const role = await screen.findByLabelText("Target role");
    await user.type(role, "Frontend Engineer");
    await user.click(screen.getByRole("button", { name: "Generate resume" }));

    await waitFor(() =>
      expect(api.generate).toHaveBeenCalledWith(
        {
          targetRole: "Frontend Engineer",
          template: "classic",
          sourceIds: ["source-1"],
        },
        expect.any(String),
      ),
    );
    expect(await screen.findByText("Resume generated.")).toBeInTheDocument();
    expect(await screen.findByRole("article", { name: "Resume preview" })).toHaveTextContent("Ada Lovelace");
  });

  it("renders a conflict state for stale resume mutations", async () => {
    const api = apiFixture();
    api.generate.mockRejectedValue(
      new ApiConflictError(409, "The resume changed.", 2, "STALE_VERSION"),
    );
    renderWorkflow(api);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText("Target role"), "Frontend Engineer");
    await user.click(screen.getByRole("button", { name: "Generate resume" }));

    expect(await screen.findByText(/Conflict detected/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh latest version" })).toBeInTheDocument();
  });
});
