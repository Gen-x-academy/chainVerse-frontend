/**
 * CAREER-136: Deterministic test fixtures for reference and referral disputes.
 *
 * Fixtures use hard-coded ids and timestamps so test assertions are stable.
 * Private fields are placeholder strings — they must never be asserted in
 * public logs or analytics expectations.
 */
import type { ReferenceDispute } from "./types";

export const FIXTURE_TENANT = "tenant-acme";
export const FIXTURE_CLAIMANT = "user-claimant-136";
export const FIXTURE_RESPONDENT = "user-respondent-136";
export const FIXTURE_MODERATOR = "user-moderator-136";
export const FIXTURE_REFERENCE_ID = "ref_fixture_136";
export const FIXTURE_REFERRAL_ID = "rfl_fixture_136";
export const FIXTURE_EVIDENCE_ID = "ev_fixture_136_a";
export const FIXTURE_DEADLINE = "2027-12-01T23:59:00Z";
export const FIXTURE_APPEAL_DEADLINE = "2027-12-15T23:59:00Z";
export const FIXTURE_CREATED_AT = "2027-11-01T10:00:00Z";

export const FIXTURE_OPEN_DISPUTE: ReferenceDispute = {
  id: "dsp_136_open",
  tenantId: FIXTURE_TENANT,
  employerId: "emp_acme",
  claimantId: FIXTURE_CLAIMANT,
  referenceId: FIXTURE_REFERENCE_ID,
  type: "correction",
  status: "open",
  reasonCode: "factual_error",
  consent: { purpose: "dispute_resolution", grantedAt: FIXTURE_CREATED_AT, version: 1 },
  evidenceRefs: [FIXTURE_EVIDENCE_ID],
  responseDeadline: FIXTURE_DEADLINE,
  appealDeadline: FIXTURE_APPEAL_DEADLINE,
  responses: [],
  history: [
    {
      requestId: "req_136_file",
      actorId: FIXTURE_CLAIMANT,
      actorRole: "student",
      action: "file",
      fromStatus: "open",
      toStatus: "open",
      reason: "Filed dispute",
      at: FIXTURE_CREATED_AT,
      version: 1,
    },
  ],
  version: 1,
  createdAt: FIXTURE_CREATED_AT,
  updatedAt: FIXTURE_CREATED_AT,
};

export const FIXTURE_AWAITING_RESPONSE_DISPUTE: ReferenceDispute = {
  ...FIXTURE_OPEN_DISPUTE,
  id: "dsp_136_awaiting",
  status: "awaiting_response",
  respondentId: FIXTURE_RESPONDENT,
  version: 2,
  history: [
    ...FIXTURE_OPEN_DISPUTE.history,
    {
      requestId: "req_136_request_response",
      actorId: FIXTURE_MODERATOR,
      actorRole: "moderator",
      action: "request_response",
      fromStatus: "open",
      toStatus: "awaiting_response",
      reason: "Requested response from respondent",
      at: "2027-11-02T09:00:00Z",
      version: 2,
    },
  ],
  updatedAt: "2027-11-02T09:00:00Z",
};

export const FIXTURE_DECIDED_DISPUTE: ReferenceDispute = {
  ...FIXTURE_AWAITING_RESPONSE_DISPUTE,
  id: "dsp_136_decided",
  status: "decided",
  outcome: {
    reasonCode: "claim_substantiated",
    remedyCode: "correction_applied",
    decidedBy: FIXTURE_MODERATOR,
    decidedAt: "2027-11-10T14:00:00Z",
  },
  version: 4,
  history: [],
  updatedAt: "2027-11-10T14:00:00Z",
};

export const FIXTURE_REMEDIED_DISPUTE: ReferenceDispute = {
  ...FIXTURE_DECIDED_DISPUTE,
  id: "dsp_136_remedied",
  status: "remedied",
  remedy: {
    remedyCode: "correction_applied",
    requestId: "req_136_remedy",
    appliedBy: FIXTURE_MODERATOR,
    at: "2027-11-11T08:00:00Z",
    idempotencyKey: "idem_136_remedy",
  },
  version: 5,
  updatedAt: "2027-11-11T08:00:00Z",
};

export const FIXTURE_EXPIRED_DISPUTE: ReferenceDispute = {
  ...FIXTURE_OPEN_DISPUTE,
  id: "dsp_136_expired",
  status: "expired",
  responseDeadline: "2020-01-01T00:00:00Z",
  version: 1,
};

export const FIXTURE_PAYMENT_DISPUTE: ReferenceDispute = {
  ...FIXTURE_OPEN_DISPUTE,
  id: "dsp_136_payment",
  type: "payment",
  referralId: FIXTURE_REFERRAL_ID,
  referenceId: undefined,
  reasonCode: "payment_withheld",
  version: 1,
};

export const ALL_FIXTURE_DISPUTES: readonly ReferenceDispute[] = [
  FIXTURE_OPEN_DISPUTE,
  FIXTURE_AWAITING_RESPONSE_DISPUTE,
  FIXTURE_DECIDED_DISPUTE,
  FIXTURE_REMEDIED_DISPUTE,
  FIXTURE_EXPIRED_DISPUTE,
  FIXTURE_PAYMENT_DISPUTE,
];
