import type { CareerActor } from "@/src/features/career/shared/workflow";
import type { ReferenceRequest } from "@/src/features/career/references/requests/types";
import { makeAttestationIntent, type ReferenceAttestation } from "./types";

export const FIXTURE_REFEREE_133: CareerActor = {
  id: "actor-referee-133",
  tenantId: "tenant-acme",
  roles: ["career-coach"],
};

export const FIXTURE_OTHER_REFEREE_133: CareerActor = {
  id: "actor-referee-other-133",
  tenantId: "tenant-acme",
  roles: ["career-coach"],
};

export const FIXTURE_ASSIGNED_REQUEST: ReferenceRequest = {
  id: "refreq-133-1",
  tenantId: "tenant-acme",
  candidateId: "actor-candidate-133",
  refereeId: "actor-referee-133",
  refereeLabel: "Referee Name",
  refereeContact: "referee@example.test",
  refereeChannel: "email",
  opportunityId: "opp-133-1",
  purpose: "opportunity",
  requestedClaims: ["worked_directly", "technical_skill"],
  reminderDays: [3],
  expiresAt: "2099-02-01T00:00:00Z",
  visibility: "shared_with_employer",
  status: "pending_consent",
  version: 2,
  createdAt: "2026-12-18T10:00:00Z",
  updatedAt: "2026-12-19T10:00:00Z",
  revokedAt: null,
  declineReason: null,
};

const ISSUED_AT = "2026-12-19T12:00:00Z";
const EXPIRES_AT = "2099-02-01T00:00:00Z";

export const FIXTURE_ACCEPTED_ATTESTATION: ReferenceAttestation = {
  id: "attest-133-1",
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
  version: 1,
  reusePolicy: "same_purpose",
  issuedAt: ISSUED_AT,
  expiresAt: EXPIRES_AT,
  status: "accepted",
  revokedAt: null,
  declineReason: null,
  signedIntent: makeAttestationIntent({
    tenantId: "tenant-acme",
    requestId: FIXTURE_ASSIGNED_REQUEST.id,
    subjectCandidateId: FIXTURE_ASSIGNED_REQUEST.candidateId,
    issuerId: FIXTURE_REFEREE_133.id,
    relationshipContext: "manager",
    claims: [
      { claim: "worked_directly", rating: "strongly_agree" },
      { claim: "technical_skill", rating: "agree" },
    ],
    purpose: "opportunity",
    opportunityId: "opp-133-1",
    sourceRequestVersion: 2,
    issuedAt: ISSUED_AT,
    expiresAt: EXPIRES_AT,
    reusePolicy: "same_purpose",
  }),
};
