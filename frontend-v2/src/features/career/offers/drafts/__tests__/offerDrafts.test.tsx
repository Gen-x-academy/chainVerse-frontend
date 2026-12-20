import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CareerWorkflowError } from "@/src/features/career/shared/career-guards";
import { OfferDraftsView } from "../OfferDraftsView";
import type { OfferDraftsApiClient } from "../api/offerDrafts";
import {
  FIXTURE_INCOMPLETE_DRAFT_INPUT,
  FIXTURE_OFFER_AUTHOR,
  FIXTURE_VALID_OFFER_DRAFT,
} from "../fixtures";
import { validateOfferDraft } from "../types";

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function makeMockApi(overrides?: Partial<OfferDraftsApiClient>): OfferDraftsApiClient {
  return {
    listOfferDrafts: vi.fn().mockResolvedValue([FIXTURE_VALID_OFFER_DRAFT]),
    getOfferDraft: vi.fn().mockResolvedValue(FIXTURE_VALID_OFFER_DRAFT),
    createOfferDraft: vi.fn().mockResolvedValue(FIXTURE_VALID_OFFER_DRAFT),
    updateOfferDraft: vi.fn().mockResolvedValue({ ...FIXTURE_VALID_OFFER_DRAFT, version: 2 }),
    submitDraftForApproval: vi
      .fn()
      .mockResolvedValue({ ...FIXTURE_VALID_OFFER_DRAFT, status: "ready_for_approval", version: 2 }),
    ...overrides,
  };
}

describe("CAREER-083 OfferDraftsView", () => {
  it("validates incomplete offer drafts with clear inline field errors", () => {
    const errors = validateOfferDraft(FIXTURE_INCOMPLETE_DRAFT_INPUT, "2026-12-20");
    expect(errors.roleId).toBeDefined();
    expect(errors.base).toBeDefined();
    expect(errors.expiresAt).toBeDefined();
    expect(errors.authorizedSigners).toBeDefined();
  });

  it("shows inline ARIA errors when submitting an invalid form", async () => {
    const user = userEvent.setup();
    renderWithQuery(
      <OfferDraftsView
        api={makeMockApi()}
        actorOverride={FIXTURE_OFFER_AUTHOR}
        initialDrafts={[]}
      />,
    );

    await user.click(screen.getByRole("button", { name: /save draft/i }));
    expect(await screen.findByText(/Role ID is required/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Role ID/i)).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText(/Role ID/i)).toHaveAttribute("aria-describedby", "offer-role-id-err");
  });

  it("loads a valid draft, previews summary, and handles 409 conflict recovery", async () => {
    const user = userEvent.setup();
    const api = makeMockApi({
      updateOfferDraft: vi
        .fn()
        .mockRejectedValue(
          new CareerWorkflowError("STALE_VERSION", "Offer draft changed elsewhere.", {
            status: 409,
            currentVersion: 3,
          }),
        ),
    });

    renderWithQuery(
      <OfferDraftsView
        api={api}
        actorOverride={FIXTURE_OFFER_AUTHOR}
        initialDrafts={[FIXTURE_VALID_OFFER_DRAFT]}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Senior Protocol Engineer/i }));
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/conflict detected/i),
    );
    expect(screen.getByRole("button", { name: /refresh latest version/i })).toBeInTheDocument();
  });
});
