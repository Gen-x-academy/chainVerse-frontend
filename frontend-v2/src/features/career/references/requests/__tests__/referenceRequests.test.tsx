import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReferenceRequestsView } from "../ReferenceRequestsView";
import type { ReferenceRequestsApiClient } from "../api/referenceRequests";
import {
  FIXTURE_CANDIDATE_132,
  FIXTURE_EXPIRED_REQUEST,
  FIXTURE_OTHER_CANDIDATE_132,
  FIXTURE_PENDING_REQUEST,
  FIXTURE_REFEREE_ACTOR_132,
  FIXTURE_VALID_REQUEST_INPUT,
} from "../fixtures";
import {
  canCandidateManageRequest,
  canRevokeReferenceRequest,
  findDuplicateReferenceRequest,
  validateReferenceRequestInput,
} from "../types";

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function makeMockApi(overrides?: Partial<ReferenceRequestsApiClient>): ReferenceRequestsApiClient {
  return {
    listReferenceRequests: vi.fn().mockResolvedValue([FIXTURE_PENDING_REQUEST]),
    createReferenceRequest: vi
      .fn()
      .mockResolvedValue({ ...FIXTURE_PENDING_REQUEST, id: "refreq-132-created" }),
    revokeReferenceRequest: vi
      .fn()
      .mockResolvedValue({ ...FIXTURE_PENDING_REQUEST, status: "revoked", version: 2 }),
    ...overrides,
  };
}

describe("CAREER-132 reference requests", () => {
  it("validates required fields, purpose, expiry, and claims", () => {
    const errors = validateReferenceRequestInput(
      {
        ...FIXTURE_VALID_REQUEST_INPUT,
        refereeId: "",
        refereeContact: "bad-email",
        opportunityId: "",
        requestedClaims: [],
        expiresAt: "2020-01-01T00:00:00Z",
        reminderDays: [3, 3],
      },
      "2026-12-20T00:00:00Z",
    );
    expect(errors.refereeId).toBeDefined();
    expect(errors.refereeContact).toBeDefined();
    expect(errors.opportunityId).toBeDefined();
    expect(errors.requestedClaims).toBeDefined();
    expect(errors.expiresAt).toBeDefined();
    expect(errors.reminderDays).toBeDefined();
  });

  it("detects duplicate active requests and ignores expired ones", () => {
    expect(
      findDuplicateReferenceRequest([FIXTURE_PENDING_REQUEST], FIXTURE_VALID_REQUEST_INPUT, "2026-12-20T00:00:00Z")
        ?.id,
    ).toBe(FIXTURE_PENDING_REQUEST.id);
    expect(
      findDuplicateReferenceRequest([FIXTURE_EXPIRED_REQUEST], FIXTURE_VALID_REQUEST_INPUT, "2026-12-20T00:00:00Z"),
    ).toBeNull();
  });

  it("denies management and revocation to other actors and expired requests", () => {
    expect(canCandidateManageRequest(FIXTURE_CANDIDATE_132, FIXTURE_PENDING_REQUEST)).toBe(true);
    expect(canCandidateManageRequest(FIXTURE_OTHER_CANDIDATE_132, FIXTURE_PENDING_REQUEST)).toBe(false);
    expect(canCandidateManageRequest(FIXTURE_REFEREE_ACTOR_132, FIXTURE_PENDING_REQUEST)).toBe(false);
    expect(
      canRevokeReferenceRequest(FIXTURE_CANDIDATE_132, FIXTURE_EXPIRED_REQUEST, "2026-12-20T00:00:00Z"),
    ).toBe(false);
  });

  it("shows inline ARIA errors, sends a valid request, and supports revoke", async () => {
    const user = userEvent.setup();
    const api = makeMockApi();
    renderWithQuery(
      <ReferenceRequestsView
        api={api}
        actorOverride={FIXTURE_CANDIDATE_132}
        initialRequests={[FIXTURE_PENDING_REQUEST]}
        now={() => "2026-12-20T00:00:00Z"}
      />,
    );

    await user.click(screen.getByRole("button", { name: /send reference request/i }));
    expect(await screen.findByText(/Referee ID is required/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Referee ID/i)).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText(/Referee ID/i)).toHaveAttribute("aria-describedby", "referee-id-err");

    await user.type(screen.getByLabelText(/Referee ID/i), "actor-referee-new");
    await user.type(screen.getByLabelText(/Referee name/i), "Grace Hopper");
    await user.type(screen.getByLabelText(/Referee contact/i), "grace@example.test");
    await user.type(screen.getByLabelText(/Opportunity ID/i), "opp-new");
    await user.type(screen.getByLabelText(/Expiry date/i), "2099-01-15T00:00");
    await user.click(screen.getByLabelText(/Technical skills/i));
    await user.click(screen.getByRole("button", { name: /send reference request/i }));

    await waitFor(() => expect(api.createReferenceRequest).toHaveBeenCalledTimes(1));

    await user.click(
      screen.getByRole("button", { name: /Revoke request for Ada Lovelace/i }),
    );
    await waitFor(() => expect(api.revokeReferenceRequest).toHaveBeenCalledTimes(1));
  });

  it("denies unauthorized roles and prevents duplicate submission", async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithQuery(
      <ReferenceRequestsView api={makeMockApi()} actorOverride={FIXTURE_REFEREE_ACTOR_132} />,
    );
    expect(
      screen.getByText(/Only candidates can create or revoke/i),
    ).toBeInTheDocument();
    unmount();

    const api = makeMockApi();
    renderWithQuery(
      <ReferenceRequestsView
        api={api}
        actorOverride={FIXTURE_CANDIDATE_132}
        initialRequests={[FIXTURE_PENDING_REQUEST]}
        now={() => "2026-12-20T00:00:00Z"}
      />,
    );
    await user.type(screen.getByLabelText(/Referee ID/i), "actor-referee-132");
    await user.type(screen.getByLabelText(/Referee name/i), "Ada Lovelace");
    await user.type(screen.getByLabelText(/Referee contact/i), "ada@example.test");
    await user.type(screen.getByLabelText(/Opportunity ID/i), "opp-132-1");
    await user.type(screen.getByLabelText(/Expiry date/i), "2099-01-15T00:00");
    await user.click(screen.getByLabelText(/Technical skills/i));
    await user.click(screen.getByRole("button", { name: /send reference request/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/already exists/i);
    expect(api.createReferenceRequest).not.toHaveBeenCalled();
  });
});
