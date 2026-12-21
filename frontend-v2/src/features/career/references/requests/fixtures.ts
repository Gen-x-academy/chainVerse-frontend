import type { CareerActor } from "@/src/features/career/shared/workflow";
import type { ReferenceRequest, ReferenceRequestInput } from "./types";

export const FIXTURE_CANDIDATE_132: CareerActor = {
  id: "actor-candidate-132",
  tenantId: "tenant-acme",
  roles: ["alumni"],
};

export const FIXTURE_OTHER_CANDIDATE_132: CareerActor = {
  id: "actor-other-132",
  tenantId: "tenant-acme",
  roles: ["student"],
};

export const FIXTURE_REFEREE_ACTOR_132: CareerActor = {
  id: "actor-referee-132",
  tenantId: "tenant-acme",
  roles: ["career-coach"],
};

export const FIXTURE_VALID_REQUEST_INPUT: ReferenceRequestInput = {
  tenantId: "tenant-acme",
  candidateId: "actor-candidate-132",
  refereeId: "actor-referee-132",
  refereeLabel: "Ada Lovelace",
  refereeContact: "ada@example.test",
  refereeChannel: "email",
  opportunityId: "opp-132-1",
  purpose: "opportunity",
  requestedClaims: ["worked_directly", "technical_skill", "reliability"],
  reminderDays: [3, 7],
  expiresAt: "2099-01-15T00:00:00Z",
  visibility: "shared_with_employer",
};

export const FIXTURE_PENDING_REQUEST: ReferenceRequest = {
  id: "refreq-132-1",
  tenantId: "tenant-acme",
  candidateId: "actor-candidate-132",
  refereeId: "actor-referee-132",
  refereeLabel: "Ada Lovelace",
  refereeContact: "ada@example.test",
  refereeChannel: "email",
  opportunityId: "opp-132-1",
  purpose: "opportunity",
  requestedClaims: ["worked_directly", "technical_skill", "reliability"],
  reminderDays: [3, 7],
  expiresAt: "2099-01-15T00:00:00Z",
  visibility: "shared_with_employer",
  status: "pending_consent",
  version: 1,
  createdAt: "2026-12-18T10:00:00Z",
  updatedAt: "2026-12-18T10:00:00Z",
  revokedAt: null,
  declineReason: null,
};

export const FIXTURE_EXPIRED_REQUEST: ReferenceRequest = {
  ...FIXTURE_PENDING_REQUEST,
  id: "refreq-132-expired",
  status: "expired",
  expiresAt: "2020-01-15T00:00:00Z",
};

export const FIXTURE_CONSENTED_REQUEST: ReferenceRequest = {
  ...FIXTURE_PENDING_REQUEST,
  id: "refreq-132-consented",
  status: "consented",
  version: 2,
};
