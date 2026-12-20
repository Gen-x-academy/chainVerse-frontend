import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CareerWorkflowError } from "@/src/features/career/shared/career-guards";
import { OfferApprovalsView } from "../OfferApprovalsView";
import { applyMaterialChangeReset, type OfferApprovalsApiClient } from "../api/offerApprovals";
import {
  FIXTURE_APPROVAL_BUNDLE_FIVE_STAGE,
  FIXTURE_FINANCE_APPROVER,
  FIXTURE_FULL_APPROVED_BUNDLE,
  FIXTURE_VERSION_1,
  FIXTURE_VERSION_2,
} from "../fixtures";

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function makeMockApi(overrides?: Partial<OfferApprovalsApiClient>): OfferApprovalsApiClient {
  return {
    listOfferVersions: vi.fn().mockResolvedValue(FIXTURE_APPROVAL_BUNDLE_FIVE_STAGE),
    submitApprovalDecision: vi.fn().mockResolvedValue(FIXTURE_FULL_APPROVED_BUNDLE),
    createNewOfferVersion: vi.fn().mockResolvedValue(FIXTURE_VERSION_2),
    ...overrides,
  };
}

describe("CAREER-084 OfferApprovalsView", () => {
  it("resets approvals to reapproval_required on material changes", () => {
    const updated = applyMaterialChangeReset(
      FIXTURE_FULL_APPROVED_BUNDLE.decisions,
      FIXTURE_VERSION_1.snapshot,
      FIXTURE_VERSION_2.snapshot,
      2,
      "Compensation adjusted",
    );
    expect(updated.every((d) => d.status === "reapproval_required")).toBe(true);
    expect(updated.every((d) => d.version === 2)).toBe(true);
  });

  it("enforces stage-gated authorization and displays immutable version diffs", () => {
    renderWithQuery(
      <OfferApprovalsView
        api={makeMockApi()}
        actorOverride={FIXTURE_FINANCE_APPROVER}
        initialBundle={FIXTURE_APPROVAL_BUNDLE_FIVE_STAGE}
      />,
    );

    // Finance actor can act on compensation & finance stages, NOT legal or executive.
    expect(screen.getByRole("button", { name: /approve finance/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /approve compensation/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /approve legal/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /approve executive/i })).not.toBeInTheDocument();

    // Material change diff is highlighted
    expect(screen.getByText(/Material change — reapproval required/i)).toBeInTheDocument();
    expect(screen.getByText("compensation.base")).toBeInTheDocument();
    expect(screen.getByText("180000")).toBeInTheDocument();
  });

  it("surfaces stale-version conflict when submitting an approval decision", async () => {
    const user = userEvent.setup();
    const api = makeMockApi({
      submitApprovalDecision: vi
        .fn()
        .mockRejectedValue(
          new CareerWorkflowError("STALE_VERSION", "Offer terms changed. Refresh first.", {
            status: 409,
            currentVersion: 3,
          }),
        ),
    });

    renderWithQuery(
      <OfferApprovalsView
        api={api}
        actorOverride={FIXTURE_FINANCE_APPROVER}
        initialBundle={FIXTURE_APPROVAL_BUNDLE_FIVE_STAGE}
      />,
    );

    await user.click(screen.getByRole("button", { name: /approve finance/i }));
    await user.type(screen.getByLabelText(/decision reason/i), "Budget verified.");
    await user.click(screen.getByRole("button", { name: /confirm approval/i }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/conflict detected/i),
    );
  });
});
