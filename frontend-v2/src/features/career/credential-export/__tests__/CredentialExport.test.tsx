import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiConflictError } from "@/src/lib/api-client";
import { CredentialExport } from "../CredentialExport";
import type { CredentialExportRecord } from "../types";

const record: CredentialExportRecord = {
  id: "export-1",
  tenantId: "tenant-1",
  ownerId: "user-1",
  state: "ready",
  version: 1,
  credentialIds: ["credential-1"],
  format: "json",
  deliveryMethod: "download",
  package: {
    context: ["https://www.w3.org/2018/credentials/v1"],
    type: ["VerifiableCredential"],
    format: "json",
    version: "1.0",
    generatedAt: "2026-12-18T10:00:00Z",
    issuer: {
      name: "ChainVerse",
      did: "did:web:chainverse.example",
    },
    credentials: [
      {
        id: "credential-1",
        title: "Internship completion",
        type: "internship_completion",
        issuer: { name: "ChainVerse" },
        issuedAt: "2026-12-18T09:00:00Z",
        status: "active",
        statusReference: {
          url: "https://example.test/status/credential-1",
          type: "status-list",
        },
      },
    ],
    integrityProof: {
      type: "sha256",
      sha256: "a".repeat(64),
    },
    statusReferences: [
      {
        credentialId: "credential-1",
        url: "https://example.test/status/credential-1",
        type: "status-list",
      },
    ],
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
    credentials: vi.fn().mockResolvedValue({
      items: [
        {
          id: "credential-1",
          title: "Internship completion",
          type: "internship_completion",
          issuer: { name: "ChainVerse" },
          issuedAt: "2026-12-18T09:00:00Z",
          status: "active",
          statusReference: {
            url: "https://example.test/status/credential-1",
            type: "status-list",
          },
        },
      ],
    }),
    list: vi.fn().mockResolvedValue({ items: [] }),
    generate: vi.fn().mockResolvedValue(record),
    deliver: vi.fn(),
  };
}

function renderWorkflow(api: ReturnType<typeof apiFixture>) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <CredentialExport api={api} />
    </QueryClientProvider>,
  );
}

describe("CredentialExport", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("denies a role that cannot export credentials", async () => {
    const api = apiFixture();
    api.session.mockResolvedValue({
      id: "user-1",
      tenantId: "tenant-1",
      roles: ["recruiter"],
    });
    renderWorkflow(api);

    expect(await screen.findByText(/Access Restricted/)).toBeInTheDocument();
    expect(api.credentials).not.toHaveBeenCalled();
    expect(api.list).not.toHaveBeenCalled();
  });

  it("shows an empty state when no credentials are available", async () => {
    const api = apiFixture();
    api.credentials.mockResolvedValue({ items: [] });
    renderWorkflow(api);

    expect(await screen.findByText("No career credentials")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Generate credential package" }))
      .not.toBeInTheDocument();
  });

  it("requires a recipient for email delivery", async () => {
    const api = apiFixture();
    renderWorkflow(api);
    const user = userEvent.setup();

    await user.selectOptions(await screen.findByLabelText("Delivery"), "email");
    await user.click(
      screen.getByRole("button", { name: "Generate credential package" }),
    );

    expect(await screen.findByText("Recipient email is required.")).toBeInTheDocument();
    expect(api.generate).not.toHaveBeenCalled();
  });

  it("generates a package with issuer metadata and integrity proof", async () => {
    const api = apiFixture();
    api.list
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValue({ items: [record] });
    renderWorkflow(api);
    const user = userEvent.setup();

    await screen.findByLabelText("Package format");
    await user.click(
      screen.getByRole("button", { name: "Generate credential package" }),
    );

    await waitFor(() =>
      expect(api.generate).toHaveBeenCalledWith(
        {
          credentialIds: ["credential-1"],
          format: "json",
          deliveryMethod: "download",
        },
        expect.any(String),
      ),
    );
    expect(await screen.findByText("Credential package generated.")).toBeInTheDocument();
    expect(
      await screen.findByRole("article", { name: "Credential package preview" }),
    ).toHaveTextContent("ChainVerse");
    expect(screen.getByRole("article", { name: "Credential package preview" }))
      .toHaveTextContent("sha256");
  });

  it("renders a conflict state for stale delivery", async () => {
    const api = apiFixture();
    api.list.mockResolvedValue({ items: [record] });
    api.deliver.mockRejectedValue(
      new ApiConflictError(409, "The package changed.", 2, "STALE_VERSION"),
    );
    renderWorkflow(api);
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Prepare download" }),
    );

    expect(await screen.findByText(/Conflict detected/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Refresh latest version" }),
    ).toBeInTheDocument();
  });
});
