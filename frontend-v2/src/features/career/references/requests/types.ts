import type { CareerActor, CareerRole } from "@/src/features/career/shared/workflow";
import { isRoleAllowed, isSameTenant } from "@/src/features/career/shared/career-guards";

export const REFERENCE_PURPOSES = ["opportunity", "reusable_career"] as const;
export type ReferencePurpose = (typeof REFERENCE_PURPOSES)[number];

export const REFERENCE_CHANNELS = ["email", "sms", "in_app"] as const;
export type ReferenceChannel = (typeof REFERENCE_CHANNELS)[number];

export const REFERENCE_VISIBILITIES = [
  "private_to_candidate_and_referee",
  "shared_with_employer",
] as const;
export type ReferenceVisibility = (typeof REFERENCE_VISIBILITIES)[number];

export const REFERENCE_CLAIMS = [
  "worked_directly",
  "leadership",
  "technical_skill",
  "collaboration",
  "delivery",
  "reliability",
] as const;
export type ReferenceClaimKey = (typeof REFERENCE_CLAIMS)[number];

export const REFERENCE_REQUEST_STATUSES = [
  "pending_consent",
  "consented",
  "declined",
  "expired",
  "revoked",
  "blocked",
] as const;
export type ReferenceRequestStatus = (typeof REFERENCE_REQUEST_STATUSES)[number];

export const PURPOSE_LABELS: Readonly<Record<ReferencePurpose, string>> = {
  opportunity: "Reference for a specific opportunity",
  reusable_career: "Reusable career reference",
};

export const CHANNEL_LABELS: Readonly<Record<ReferenceChannel, string>> = {
  email: "Email",
  sms: "SMS",
  in_app: "In-app",
};

export const VISIBILITY_LABELS: Readonly<Record<ReferenceVisibility, string>> = {
  private_to_candidate_and_referee: "Private to candidate and referee",
  shared_with_employer: "Shared with the employer for this opportunity",
};

export const CLAIM_LABELS: Readonly<Record<ReferenceClaimKey, string>> = {
  worked_directly: "Worked directly together",
  leadership: "Leadership and mentoring",
  technical_skill: "Technical skills",
  collaboration: "Collaboration",
  delivery: "Delivery and outcomes",
  reliability: "Reliability",
};

export const REQUEST_STATUS_LABELS: Readonly<Record<ReferenceRequestStatus, string>> = {
  pending_consent: "Pending referee consent",
  consented: "Consent granted",
  declined: "Declined by referee",
  expired: "Expired",
  revoked: "Revoked by candidate",
  blocked: "Blocked",
};

export const REFERENCE_CANDIDATE_ROLES: readonly CareerRole[] = ["student", "alumni"];

export interface ReferenceRequest {
  id: string;
  tenantId: string;
  candidateId: string;
  refereeId: string;
  refereeLabel: string;
  refereeContact: string;
  refereeChannel: ReferenceChannel;
  /** Omitted for reusable career references. */
  opportunityId: string | null;
  purpose: ReferencePurpose;
  requestedClaims: ReferenceClaimKey[];
  reminderDays: number[];
  expiresAt: string;
  visibility: ReferenceVisibility;
  status: ReferenceRequestStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
  revokedAt: string | null;
  declineReason: string | null;
}

export interface ReferenceRequestInput {
  tenantId: string;
  candidateId: string;
  refereeId: string;
  refereeLabel: string;
  refereeContact: string;
  refereeChannel: ReferenceChannel;
  opportunityId: string;
  purpose: ReferencePurpose;
  requestedClaims: ReferenceClaimKey[];
  reminderDays: number[];
  expiresAt: string;
  visibility: ReferenceVisibility;
}

export interface ReferenceRequestValidationErrors {
  refereeId?: string;
  refereeLabel?: string;
  refereeContact?: string;
  refereeChannel?: string;
  opportunityId?: string;
  purpose?: string;
  requestedClaims?: string;
  reminderDays?: string;
  expiresAt?: string;
  visibility?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateReferenceRequestInput(
  input: ReferenceRequestInput,
  nowIso: string = new Date().toISOString(),
): ReferenceRequestValidationErrors {
  const errors: ReferenceRequestValidationErrors = {};

  if (!input.refereeId.trim()) {
    errors.refereeId = "Referee ID is required.";
  } else if (input.candidateId && input.refereeId.trim() === input.candidateId.trim()) {
    errors.refereeId = "You cannot request a reference from yourself.";
  }

  if (!input.refereeLabel.trim()) {
    errors.refereeLabel = "Referee display name is required.";
  }

  if (!input.refereeContact.trim()) {
    errors.refereeContact = "Referee contact is required.";
  } else if (input.refereeChannel === "email" && !EMAIL_PATTERN.test(input.refereeContact.trim())) {
    errors.refereeContact = "Enter a valid email address.";
  }

  if (!REFERENCE_CHANNELS.includes(input.refereeChannel)) {
    errors.refereeChannel = "Select a delivery channel.";
  }

  if (!REFERENCE_PURPOSES.includes(input.purpose)) {
    errors.purpose = "Select a reference purpose.";
  }

  if (input.purpose === "opportunity" && !input.opportunityId.trim()) {
    errors.opportunityId = "Opportunity ID is required for an opportunity reference.";
  }

  if (input.requestedClaims.length === 0) {
    errors.requestedClaims = "Select at least one claim for the referee to answer.";
  } else if (input.requestedClaims.some((c) => !REFERENCE_CLAIMS.includes(c))) {
    errors.requestedClaims = "Only approved structured claims can be requested.";
  }

  if (
    input.reminderDays.some(
      (day) => !Number.isInteger(day) || day <= 0 || day > 60,
    )
  ) {
    errors.reminderDays = "Reminder days must be whole numbers between 1 and 60.";
  } else if (new Set(input.reminderDays).size !== input.reminderDays.length) {
    errors.reminderDays = "Reminder days cannot repeat.";
  }

  if (!input.expiresAt) {
    errors.expiresAt = "Expiry date is required.";
  } else {
    const expiry = Date.parse(input.expiresAt);
    const now = Date.parse(nowIso);
    if (Number.isNaN(expiry)) {
      errors.expiresAt = "Enter a valid expiry date.";
    } else if (expiry <= now) {
      errors.expiresAt = "Expiry date must be in the future.";
    }
  }

  if (!REFERENCE_VISIBILITIES.includes(input.visibility)) {
    errors.visibility = "Select who can see the reference.";
  }

  return errors;
}

export function isReferenceRequestExpired(
  request: Pick<ReferenceRequest, "status" | "expiresAt">,
  nowIso: string = new Date().toISOString(),
): boolean {
  if (request.status === "expired") return true;
  const expiry = Date.parse(request.expiresAt);
  if (Number.isNaN(expiry)) return true;
  return expiry <= Date.parse(nowIso);
}

/** Duplicate = same candidate, referee/contact, purpose, and opportunity still active. */
export function findDuplicateReferenceRequest(
  requests: readonly ReferenceRequest[],
  input: ReferenceRequestInput,
  nowIso: string = new Date().toISOString(),
): ReferenceRequest | null {
  return (
    requests.find((request) => {
      if (request.candidateId !== input.candidateId) return false;
      if (request.tenantId !== input.tenantId) return false;
      if (request.purpose !== input.purpose) return false;
      if ((request.opportunityId ?? "") !== (input.purpose === "opportunity" ? input.opportunityId : "")) {
        return false;
      }
      const sameReferee =
        request.refereeId === input.refereeId ||
        request.refereeContact.toLowerCase() === input.refereeContact.trim().toLowerCase();
      if (!sameReferee) return false;
      if (isReferenceRequestExpired(request, nowIso)) return false;
      return request.status === "pending_consent" || request.status === "consented";
    }) ?? null
  );
}

/** Only the candidate who owns the request may initiate, revoke, or cancel it. */
export function canCandidateManageRequest(
  actor: CareerActor | null | undefined,
  request: Pick<ReferenceRequest, "candidateId" | "tenantId">,
): boolean {
  if (!isRoleAllowed(actor, REFERENCE_CANDIDATE_ROLES)) return false;
  if (!isSameTenant(actor, request.tenantId)) return false;
  return actor?.id === request.candidateId;
}

export function canRevokeReferenceRequest(
  actor: CareerActor | null | undefined,
  request: ReferenceRequest,
  nowIso: string = new Date().toISOString(),
): boolean {
  if (!canCandidateManageRequest(actor, request)) return false;
  if (isReferenceRequestExpired(request, nowIso)) return false;
  return request.status === "pending_consent" || request.status === "consented";
}

export interface ConsentPreview {
  purposeLabel: string;
  disclosure: string;
  claims: string[];
  visibilityLabel: string;
  expiresAt: string;
  reminderDays: number[];
}

/** Exact disclosure shown to the referee before they answer. */
export function buildConsentPreview(
  request: Pick<
    ReferenceRequest,
    "purpose" | "requestedClaims" | "visibility" | "expiresAt" | "reminderDays" | "opportunityId"
  >,
): ConsentPreview {
  const purposeLabel =
    request.purpose === "opportunity" && request.opportunityId
      ? `${PURPOSE_LABELS.opportunity} (${request.opportunityId})`
      : PURPOSE_LABELS[request.purpose];
  const disclosure =
    request.purpose === "opportunity"
      ? "Your structured answers will be used only to assess this specific opportunity."
      : "Your structured answers may be reused by the candidate for future career purposes until the expiry date.";
  return {
    purposeLabel,
    disclosure,
    claims: request.requestedClaims.map((claim) => CLAIM_LABELS[claim]),
    visibilityLabel: VISIBILITY_LABELS[request.visibility],
    expiresAt: request.expiresAt,
    reminderDays: request.reminderDays,
  };
}
