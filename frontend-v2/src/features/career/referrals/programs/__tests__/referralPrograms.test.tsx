import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReferralProgramsView } from "../ReferralProgramsView";
import type { ReferralProgramsApiClient } from "../api/referralPrograms";
import {
  FIXTURE_DRAFT_PROGRAM,
  FIXTURE_EMPLOYER_134,
  FIXTURE_INVALID_PROGRAM_INPUT,
  FIXTURE_PUBLISHED_PROGRAM,
  FIXTURE_VALID_PROGRAM_INPUT,
} from "../fixtures";
import {
  appendProgramVersion,
  canManageReferralPrograms,
  evaluateReferralAttribution,
  validateReferralProgramInput,
} from "../types";

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function makeMockApi(overrides?: Partial<ReferralProgramsApiClient>): ReferralProgramsApiClient {
  return {
    listReferralPrograms: vi.fn().mockResolvedValue([FIXTURE_DRAFT_PROGRAM]),
    createReferralProgram: vi.fn().mockResolvedValue(FIXTURE_DRAFT_PROGRAM),
    updateReferralProgram: vi
      .fn()
      .mockResolvedValue({ ...FIXTURE_DRAFT_PROGRAM, currentVersion: 2 }),
    publishReferralProgram: vi.fn().mockResolvedValue(FIXTURE_PUBLISHED_PROGRAM),
    ...overrides,
  };
}

describe("CAREER-134 employer referral programs", () => {
  it("validates required configuration, caps, consent, and mandatory exclusions", () => {
    const errors = validateReferralProgramInput({
      ...FIXTURE_INVALID_PROGRAM_INPUT,
      candidateConsentRequired: false as unknown as true,
    });
    expect(errors.name).toBeDefined();
    expect(errors.eligibleRoles).toBeDefined();
    expect(errors.allowedReferrerRoles).toBeDefined();
    expect(errors.attributionWindowDays).toBeDefined();
    expect(errors.rewardConditions).toBeDefined();
    expect(errors.exclusions).toBeDefined();
    expect(errors.publishedTerms).toBeDefined();
    expect(errors.candidateConsentRequired).toBeDefined();

    expect(validateReferralProgramInput(FIXTURE_VALID_PROGRAM_INPUT)).toEqual({});
    const capErrors = validateReferralProgramInput({
      ...FIXTURE_VALID_PROGRAM_INPUT,
      reward: { asset: "USDC", amountMinor: 200000, feeBps: 0 },
      caps: { perReferralMinor: 100000, perProgramMinor: 50000, maxReferrals: 1 },
    });
    expect(capErrors.perReferralMinor).toBeDefined();
    expect(capErrors.amountMinor).toBeDefined();
  });

  it("keeps prior program versions immutable and appends new versions", () => {
    const originalSnapshot = FIXTURE_DRAFT_PROGRAM.versions[0];
    const updated = appendProgramVersion(
      FIXTURE_DRAFT_PROGRAM,
      { ...FIXTURE_VALID_PROGRAM_INPUT, name: "Updated Program" },
      { actorId: "actor-employer-134", reason: "Terms change", createdAt: "2026-12-20T00:00:00Z" },
    );
    expect(updated.currentVersion).toBe(2);
    expect(updated.versions).toHaveLength(2);
    expect(updated.versions[0]).toEqual(originalSnapshot);
    expect(updated.versions[0].isImmutable).toBe(true);
    expect(updated.versions[1].isImmutable).toBe(true);
    expect(updated.versions[1].name).toBe("Updated Program");
    expect(updated.versions[1].createdBy).toBe("actor-employer-134");
  });

  it("rejects self-referrals, undisclosed conflicts, and duplicates with version binding", () => {
    const snapshot = FIXTURE_DRAFT_PROGRAM.versions[0];
    const self = evaluateReferralAttribution(
      snapshot,
      { candidateId: "same", referrerId: "same", conflictDisclosureSubmitted: true },
      "role-eng-1",
    );
    expect(self).toMatchObject({
      eligible: false,
      reason: "self_referral",
      programVersion: 1,
      opportunityVersion: 3,
    });

    const conflict = evaluateReferralAttribution(
      snapshot,
      { candidateId: "cand", referrerId: "ref", conflictDisclosureSubmitted: false },
      "role-eng-1",
    );
    expect(conflict.eligible).toBe(false);
    expect(conflict.reason).toBe("undisclosed_conflict");

    const duplicate = evaluateReferralAttribution(
      { ...snapshot, duplicateHandling: "reject_duplicate" },
      {
        candidateId: "cand",
        referrerId: "ref",
        conflictDisclosureSubmitted: true,
        existingReferral: { candidateId: "cand", referrerId: "ref", status: "active" },
      },
      "role-eng-1",
    );
    expect(duplicate.eligible).toBe(false);
    expect(duplicate.reason).toBe("duplicate_referral");

    const allowed = evaluateReferralAttribution(
      snapshot,
      { candidateId: "cand", referrerId: "ref", conflictDisclosureSubmitted: true },
      "role-eng-1",
    );
    expect(allowed).toMatchObject({
      eligible: true,
      reason: "eligible",
      programVersion: 1,
      opportunityVersion: 3,
    });
  });

  it("denies unauthorized roles and allows the employer to save and publish a program", async () => {
    const user = userEvent.setup();
    expect(canManageReferralPrograms(FIXTURE_EMPLOYER_134, "tenant-acme")).toBe(true);
    expect(canManageReferralPrograms(FIXTURE_EMPLOYER_134, "other-tenant")).toBe(false);

    const { unmount } = renderWithQuery(
      <ReferralProgramsView api={makeMockApi()} actorOverride={null} />,
    );
    expect(
      screen.getByText(/Only verified employers/i),
    ).toBeInTheDocument();
    unmount();

    const api = makeMockApi();
    renderWithQuery(
      <ReferralProgramsView
        api={api}
        actorOverride={FIXTURE_EMPLOYER_134}
        initialPrograms={[FIXTURE_DRAFT_PROGRAM]}
      />,
    );

    await user.click(screen.getByRole("button", { name: /save referral program/i }));
    expect(await screen.findByText(/Program name is required/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Program name/i)).toHaveAttribute("aria-invalid", "true");

    await user.click(screen.getByRole("button", { name: /publish program refprog-134-1/i }));
    await waitFor(() => expect(api.publishReferralProgram).toHaveBeenCalledTimes(1));
  });
});
