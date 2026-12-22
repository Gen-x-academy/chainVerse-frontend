import type { CareerActor, CareerRole } from "@/src/features/career/shared/workflow";
import { isRoleAllowed, isSameTenant } from "@/src/features/career/shared/career-guards";
import type {
  ReferenceClaimKey,
  ReferencePurpose,
  ReferenceRequest,
} from "@/src/features/career/references/requests/types";

export const ATTESTATION_DOMAIN = "chainverse.career.reference_attestation.v1";

export const ATTESTATION_STATUSES = ["accepted", "declined", "revoked", "expired"] as const;
export type AttestationStatus = (typeof ATTESTATION_STATUSES)[number];

export const RELATIONSHIP_CONTEXTS = [
  "manager",
  "peer",
  "direct_report",
  "client",
  "mentor",
  "other",
] as const;
export type RelationshipContext = (typeof RELATIONSHIP_CONTEXTS)[number];

export const RELATIONSHIP_LABELS: Readonly<Record<RelationshipContext, string>> = {
  manager: "Manager",
  peer: "Peer or teammate",
  direct_report: "Direct report",
  client: "Client",
  mentor: "Mentor",
  other: "Other professional relationship",
};

export const CLAIM_RATINGS = [
  "strongly_agree",
  "agree",
  "neutral",
  "cannot_assess",
] as const;
export type ClaimRating = (typeof CLAIM_RATINGS)[number];

export const CLAIM_RATING_LABELS: Readonly<Record<ClaimRating, string>> = {
  strongly_agree: "Strongly agree",
  agree: "Agree",
  neutral: "Neutral",
  cannot_assess: "Cannot assess",
};

export const REUSE_POLICIES = ["no_reuse", "same_purpose", "any_career"] as const;
export type ReusePolicy = (typeof REUSE_POLICIES)[number];

export const REUSE_POLICY_LABELS: Readonly<Record<ReusePolicy, string>> = {
  no_reuse: "No reuse - single purpose only",
  same_purpose: "Reuse for the same purpose",
  any_career: "Reuse for any career purpose",
};

export const ATTESTATION_STATUS_LABELS: Readonly<Record<AttestationStatus, string>> = {
  accepted: "Attestation signed",
  declined: "Consent declined",
  revoked: "Attestation revoked",
  expired: "Attestation expired",
};

/** Roles that may act as a verified referee when bound to the request referee ID. */
export const REFEREE_ROLE_ALLOWLIST: readonly CareerRole[] = [
  "alumni",
  "career-coach",
  "interviewer",
  "recruiter",
  "hiring-manager",
  "employer",
  "administrator",
];

export interface ClaimAnswer {
  claim: ReferenceClaimKey;
  rating: ClaimRating;
}

export interface ReferenceAttestation {
  id: string;
  tenantId: string;
  requestId: string;
  subjectCandidateId: string;
  issuerId: string;
  issuerLabel: string;
  relationshipContext: RelationshipContext;
  /** Private narrative; never logged, emitted to analytics, or exported publicly. */
  relationshipNote: string;
  claims: ClaimAnswer[];
  purpose: ReferencePurpose;
  opportunityId: string | null;
  sourceRequestVersion: number;
  version: number;
  reusePolicy: ReusePolicy;
  issuedAt: string;
  expiresAt: string;
  status: AttestationStatus;
  revokedAt: string | null;
  declineReason: string | null;
  signedIntent: string;
}

export interface AttestationInput {
  tenantId: string;
  requestId: string;
  subjectCandidateId: string;
  issuerId: string;
  issuerLabel: string;
  relationshipContext: RelationshipContext;
  relationshipNote: string;
  claims: ClaimAnswer[];
  purpose: ReferencePurpose;
  opportunityId: string | null;
  sourceRequestVersion: number;
  reusePolicy: ReusePolicy;
  issuedAt: string;
  expiresAt: string;
}

export interface AttestationValidationErrors {
  relationshipContext?: string;
  claims?: string;
  reusePolicy?: string;
  expiresAt?: string;
  signature?: string;
  version?: string;
}

export interface AttestationIntentFields {
  domain: string;
  tenantId: string;
  requestId: string;
  subjectCandidateId: string;
  issuerId: string;
  relationshipContext: RelationshipContext;
  claims: ClaimAnswer[];
  purpose: ReferencePurpose;
  opportunityId: string | null;
  sourceRequestVersion: number;
  issueTime: string;
  expiresAt: string;
  reusePolicy: ReusePolicy;
}

/** Canonical, deterministic string that binds every signed field. */
export function buildAttestationIntent(
  fields: Omit<AttestationIntentFields, "domain" | "claims"> & { claims: ClaimAnswer[] },
): string {
  const sortedClaims = [...fields.claims]
    .sort((a, b) => a.claim.localeCompare(b.claim))
    .map((item) => `${item.claim}:${item.rating}`)
    .join("|");
  return [
    ATTESTATION_DOMAIN,
    `tenant=${fields.tenantId}`,
    `request=${fields.requestId}`,
    `subject=${fields.subjectCandidateId}`,
    `issuer=${fields.issuerId}`,
    `relationship=${fields.relationshipContext}`,
    `claims=${sortedClaims}`,
    `purpose=${fields.purpose}`,
    `opportunity=${fields.opportunityId ?? ""}`,
    `requestVersion=${fields.sourceRequestVersion}`,
    `issuedAt=${fields.issueTime}`,
    `expiresAt=${fields.expiresAt}`,
    `reusePolicy=${fields.reusePolicy}`,
  ].join("\n");
}

function fnv1aHex(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/** Domain-separated signed intent for the exact attestation version. */
export function signAttestationIntent(fields: AttestationIntentFields): string {
  const canonical = buildAttestationIntent(fields);
  return `${fields.domain}:${fnv1aHex(canonical)}`;
}

export function validateAttestationInput(
  input: AttestationInput,
  request: Pick<ReferenceRequest, "requestedClaims" | "version" | "expiresAt" | "purpose" | "opportunityId">,
  nowIso: string = new Date().toISOString(),
): AttestationValidationErrors {
  const errors: AttestationValidationErrors = {};

  if (input.sourceRequestVersion !== request.version) {
    errors.version = "This request changed. Refresh to sign the exact current version.";
  }

  if (!RELATIONSHIP_CONTEXTS.includes(input.relationshipContext)) {
    errors.relationshipContext = "Confirm your working relationship.";
  }

  if (input.claims.length === 0) {
    errors.claims = "Provide at least one structured claim answer.";
  } else {
    const requested = new Set(request.requestedClaims);
    const hasInvalidClaim = input.claims.some(
      (answer) => !requested.has(answer.claim) || !CLAIM_RATINGS.includes(answer.rating),
    );
    const uniqueClaims = new Set(input.claims.map((answer) => answer.claim)).size;
    if (hasInvalidClaim) {
      errors.claims = "Answer only the claims requested for this reference.";
    } else if (uniqueClaims !== input.claims.length) {
      errors.claims = "Each claim can only be answered once.";
    }
  }

  if (!REUSE_POLICIES.includes(input.reusePolicy)) {
    errors.reusePolicy = "Select a reuse policy.";
  }

  if (!input.expiresAt) {
    errors.expiresAt = "Expiry date is required.";
  } else {
    const expires = Date.parse(input.expiresAt);
    const now = Date.parse(nowIso);
    const requestExpiry = Date.parse(request.expiresAt);
    if (Number.isNaN(expires)) {
      errors.expiresAt = "Enter a valid expiry date.";
    } else if (expires <= now) {
      errors.expiresAt = "Expiry date must be in the future.";
    } else if (!Number.isNaN(requestExpiry) && expires > requestExpiry) {
      errors.expiresAt = "Attestation expiry cannot exceed the reference request expiry.";
    }
  }

  return errors;
}

export function isAttestationExpired(
  attestation: Pick<ReferenceAttestation, "status" | "expiresAt">,
  nowIso: string = new Date().toISOString(),
): boolean {
  if (attestation.status === "expired") return true;
  const expiry = Date.parse(attestation.expiresAt);
  if (Number.isNaN(expiry)) return true;
  return expiry <= Date.parse(nowIso);
}

/** The verified referee bound to the request is the only actor who can respond. */
export function isAssignedVerifiedReferee(
  actor: CareerActor | null | undefined,
  request: Pick<ReferenceRequest, "refereeId" | "candidateId" | "tenantId">,
): boolean {
  if (!isRoleAllowed(actor, REFEREE_ROLE_ALLOWLIST)) return false;
  if (!isSameTenant(actor, request.tenantId)) return false;
  if (!actor) return false;
  if (actor.id === request.candidateId) return false;
  return actor.id === request.refereeId;
}

export function canRevokeAttestation(
  actor: CareerActor | null | undefined,
  attestation: ReferenceAttestation,
  nowIso: string = new Date().toISOString(),
): boolean {
  if (!actor || !isRoleAllowed(actor, REFEREE_ROLE_ALLOWLIST)) return false;
  if (!isSameTenant(actor, attestation.tenantId)) return false;
  if (actor.id !== attestation.issuerId) return false;
  if (isAttestationExpired(attestation, nowIso)) return false;
  return attestation.status === "accepted";
}

export function makeAttestationIntent(fields: {
  tenantId: string;
  requestId: string;
  subjectCandidateId: string;
  issuerId: string;
  relationshipContext: RelationshipContext;
  claims: ClaimAnswer[];
  purpose: ReferencePurpose;
  opportunityId: string | null;
  sourceRequestVersion: number;
  issuedAt: string;
  expiresAt: string;
  reusePolicy: ReusePolicy;
}): string {
  const { issuedAt, ...rest } = fields;
  return signAttestationIntent({
    ...rest,
    issueTime: issuedAt,
    domain: ATTESTATION_DOMAIN,
  });
}
