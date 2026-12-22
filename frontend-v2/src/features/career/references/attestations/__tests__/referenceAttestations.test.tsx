import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReferenceAttestationsView } from "../ReferenceAttestationsView";
import type { ReferenceAttestationsApiClient } from "../api/referenceAttestations";
import {
  FIXTURE_ACCEPTED_ATTESTATION,
  FIXTURE_ASSIGNED_REQUEST,
  FIXTURE_OTHER_REFEREE_133,
  FIXTURE_REFEREE_133,
} from "../fixtures";
import {
  ATTESTATION_DOMAIN,
  buildAttestationIntent,
  canRevokeAttestation,
  isAssignedVerifiedReferee,
  makeAttestationIntent,
  validateAttestationInput,
  type AttestationInput,
} from "../types";

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function makeMockApi(overrides?: Partial<ReferenceAttestationsApiClient>): ReferenceAttestationsApiClient {
  return {
    listAssignedRequests: vi.fn().mockResolvedValue([FIXTURE_ASSIGNED_REQUEST]),
    listAttestations: vi.fn().mockResolvedValue([FIXTURE_ACCEPTED_ATTESTATION]),
    recordAttestation: vi.fn().mockResolvedValue({
      ...FIXTURE_ACCEPTED_ATTESTATION,
      id: "attest-133-created",
    }),
    declineAttestation: vi.fn().mockResolvedValue({
      ...FIXTURE_ACCEPTED_ATTESTATION,
      id: "attest-133-declined",
      status: "declined",
    }),
    revokeAttestation: vi.fn().mockResolvedValue({
      ...FIXTURE_ACCEPTED_ATTESTATION,
      status: "revoked",
      version: 2,
    }),
    ...overrides,
  };
}

const SIGN_INPUT: AttestationInput = {
  tenantId: "tenant-acme",
  requestId: FIXTURE_ASSIGNED_REQUEST.id,
  subjectCandidateId: FIXTURE_ASSIGNED_REQUEST.candidateId,
  issuerId: FIXTURE_REFEREE_133.id,
  issuerLabel: "Referee Name",
  relationshipContext: "manager",
  relationshipNote: "Private narrative.",
  claims: [
    { claim: "worked_directly", rating: "strongly_agree" },
    { claim: "technical_skill", rating: "agree" },
  ],
  purpose: "opportunity",
  opportunityId: "opp-133-1",
  sourceRequestVersion: 2,
  reusePolicy: "same_purpose",
  issuedAt: "2026-12-19T12:00:00Z",
  expiresAt: "2099-02-01T00:00:00Z",
};

describe("CAREER-133 reference consent and attestations", () => {
  it("validates exact version binding, claim subset, reuse policy, and expiry", () => {
    expect(validateAttestationInput(SIGN_INPUT, FIXTURE_ASSIGNED_REQUEST, "2026-12-20T00:00:00Z")).toEqual({});
    const errors = validateAttestationInput(
      {
        ...SIGN_INPUT,
        sourceRequestVersion: 1,
        claims: [{ claim: "leadership", rating: "agree" }],
        reusePolicy: "no_reuse",
        expiresAt: "2020-01-01T00:00:00Z",
      },
      FIXTURE_ASSIGNED_REQUEST,
      "2026-12-20T00:00:00Z",
    );
    expect(errors.version).toBeDefined();
    expect(errors.claims).toBeDefined();
    expect(errors.expiresAt).toBeDefined();
  });

  it("domain-separates signed intents and binds all fields", () => {
    const base = makeAttestationIntent(SIGN_INPUT);
    expect(base.startsWith(ATTESTATION_DOMAIN)).toBe(true);
    const changedVersion = makeAttestationIntent({ ...SIGN_INPUT, sourceRequestVersion: 3 });
    const changedPurpose = makeAttestationIntent({ ...SIGN_INPUT, purpose: "reusable_career" });
    expect(base).not.toBe(changedVersion);
    expect(base).not.toBe(changedPurpose);
    const preview = buildAttestationIntent({
      ...SIGN_INPUT,
      issueTime: SIGN_INPUT.issuedAt,
    });
    expect(preview).toContain(`requestVersion=2`);
    expect(preview).toContain(`reusePolicy=same_purpose`);
  });

  it("only the assigned verified referee can respond or revoke", () => {
    expect(isAssignedVerifiedReferee(FIXTURE_REFEREE_133, FIXTURE_ASSIGNED_REQUEST)).toBe(true);
    expect(isAssignedVerifiedReferee(FIXTURE_OTHER_REFEREE_133, FIXTURE_ASSIGNED_REQUEST)).toBe(false);
    expect(
      canRevokeAttestation(FIXTURE_REFEREE_133, FIXTURE_ACCEPTED_ATTESTATION, "2026-12-20T00:00:00Z"),
    ).toBe(true);
    expect(
      canRevokeAttestation(
        FIXTURE_OTHER_REFEREE_133,
        FIXTURE_ACCEPTED_ATTESTATION,
        "2026-12-20T00:00:00Z",
      ),
    ).toBe(false);
  });

  it("shows exact consent disclosure and signs an attestation", async () => {
    const user = userEvent.setup();
    const api = makeMockApi();
    renderWithQuery(
      <ReferenceAttestationsView
        api={api}
        actorOverride={FIXTURE_REFEREE_133}
        initialRequests={[FIXTURE_ASSIGNED_REQUEST]}
        initialAttestations={[]}
        now={() => "2026-12-20T00:00:00Z"}
      />,
    );

    await user.click(screen.getByRole("button", { name: /review and sign consent/i }));
    expect(screen.getByRole("dialog")).toHaveTextContent(/specific opportunity/i);
    expect(screen.getByRole("dialog")).toHaveTextContent(/version 2/i);

    await user.selectOptions(screen.getByLabelText(/Worked directly together/i), "strongly_agree");
    await user.selectOptions(screen.getByLabelText(/Technical skills/i), "agree");
    await user.type(screen.getByLabelText(/Private narrative/i), "Private details");
    await user.click(screen.getByLabelText(/I am the verified referee/i));
    await user.click(screen.getByRole("button", { name: /sign attestation/i }));

    await waitFor(() => expect(api.recordAttestation).toHaveBeenCalledTimes(1));
    const payload = vi.mocked(api.recordAttestation).mock.calls[0][0];
    expect(payload.signedIntent.startsWith(ATTESTATION_DOMAIN)).toBe(true);
    expect(payload.sourceRequestVersion).toBe(2);
    expect(payload.requestId).toBe(FIXTURE_ASSIGNED_REQUEST.id);
  });

  it("denies unauthorized users and supports revoking an accepted attestation", async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithQuery(
      <ReferenceAttestationsView api={makeMockApi()} actorOverride={null} />,
    );
    expect(
      screen.getByText(/Only verified referees/i),
    ).toBeInTheDocument();
    unmount();

    const api = makeMockApi();
    renderWithQuery(
      <ReferenceAttestationsView
        api={api}
        actorOverride={FIXTURE_REFEREE_133}
        initialRequests={[]}
        initialAttestations={[FIXTURE_ACCEPTED_ATTESTATION]}
        now={() => "2026-12-20T00:00:00Z"}
      />,
    );
    await user.click(screen.getByRole("button", { name: /revoke attestation attest-133-1/i }));
    await waitFor(() => expect(api.revokeAttestation).toHaveBeenCalledTimes(1));
  });
});
