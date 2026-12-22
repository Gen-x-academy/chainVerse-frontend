/**
 * CAREER-136: Reference and referral dispute types.
 *
 * Private fields (narratives, identity evidence, contact details, payment
 * information) are marked and must never enter logs, analytics, events, or
 * public ledgers.
 */
import type { CareerRole } from "@/src/features/career/shared/workflow";

// ---------------------------------------------------------------------------
// Dispute classification
// ---------------------------------------------------------------------------

export const REFERENCE_DISPUTE_TYPES = [
  "correction",
  "authorship",
  "relationship",
  "attribution",
  "duplicate",
  "fraud",
  "eligibility",
  "payment",
  "retaliation",
] as const;

export type ReferenceDisputeType = (typeof REFERENCE_DISPUTE_TYPES)[number];

export const DISPUTE_TYPE_LABELS: Readonly<Record<ReferenceDisputeType, string>> = {
  correction: "Factual correction",
  authorship: "Authorship dispute",
  relationship: "Relationship dispute",
  attribution: "Attribution dispute",
  duplicate: "Duplicate record",
  fraud: "Fraud allegation",
  eligibility: "Eligibility dispute",
  payment: "Payment dispute",
  retaliation: "Retaliation claim",
};

export type ReferenceDisputeStatus =
  | "open"
  | "awaiting_response"
  | "evidence_review"
  | "investigating"
  | "decided"
  | "appealed"
  | "remedy_pending"
  | "remedied"
  | "closed"
  | "expired";

export const DISPUTE_STATUS_LABELS: Readonly<Record<ReferenceDisputeStatus, string>> = {
  open: "Open",
  awaiting_response: "Awaiting response",
  evidence_review: "Evidence under review",
  investigating: "Investigating",
  decided: "Decided",
  appealed: "Appealed",
  remedy_pending: "Remedy pending",
  remedied: "Remedied",
  closed: "Closed",
  expired: "Expired",
};

export const TERMINAL_DISPUTE_STATUSES: readonly ReferenceDisputeStatus[] = [
  "remedied",
  "closed",
  "expired",
];

export type RemedyCode =
  | "correction_applied"
  | "record_removed"
  | "attribution_updated"
  | "payment_released"
  | "no_action"
  | "escalated_to_legal";

export const REMEDY_LABELS: Readonly<Record<RemedyCode, string>> = {
  correction_applied: "Correction applied",
  record_removed: "Record removed",
  attribution_updated: "Attribution updated",
  payment_released: "Payment released",
  no_action: "No action required",
  escalated_to_legal: "Escalated to legal",
};

// ---------------------------------------------------------------------------
// Evidence — reference is public; content stays server-side
// ---------------------------------------------------------------------------

/**
 * Only the reference id, kind, and a content hash are held in the frontend.
 * The content itself is never stored here and must never appear in logs or
 * analytics events.
 */
export interface EvidenceRef {
  id: string;
  kind: string;
  sha256: string;
  /** True when access is restricted to the submitting party and moderators. */
  isPrivate: boolean;
}

export const EVIDENCE_ID_PATTERN = /^ev_[A-Za-z0-9_-]+$/;

// ---------------------------------------------------------------------------
// Consent
// ---------------------------------------------------------------------------

export interface ConsentRecord {
  purpose: string;
  grantedAt: string;
  version: number;
}

// ---------------------------------------------------------------------------
// Dispute record
// ---------------------------------------------------------------------------

export interface DisputeResponse {
  responseId: string;
  actorId: string;
  actorRole: CareerRole;
  reasonCode: string;
  /**
   * Private narrative — must never be logged, emitted to analytics, or placed
   * on public ledgers.
   */
  privateNote?: string;
  evidenceRefs: readonly string[];
  at: string;
}

export interface DisputeOutcome {
  reasonCode: string;
  remedyCode: RemedyCode;
  decidedBy: string;
  decidedAt: string;
  /** Private rationale — same privacy constraint as privateNote. */
  privateRationale?: string;
}

export interface DisputeAppeal {
  appealId: string;
  by: string;
  byRole: CareerRole;
  reasonCode: string;
  /**
   * Private appeal narrative — same privacy constraint as privateNote.
   */
  privateNote?: string;
  evidenceRefs: readonly string[];
  at: string;
}

export interface DisputeRemedy {
  remedyCode: RemedyCode;
  requestId: string;
  appliedBy: string;
  at: string;
  idempotencyKey: string;
}

export interface DisputeHistoryEntry {
  requestId: string;
  actorId: string;
  actorRole: CareerRole;
  action: string;
  fromStatus: ReferenceDisputeStatus;
  toStatus: ReferenceDisputeStatus;
  reason: string;
  at: string;
  version: number;
}

export interface ReferenceDispute {
  id: string;
  tenantId: string;
  employerId: string;
  claimantId: string;
  respondentId?: string;
  referenceId?: string;
  referralId?: string;
  type: ReferenceDisputeType;
  status: ReferenceDisputeStatus;
  reasonCode: string;
  /**
   * Private claim narrative — must never be logged, emitted to analytics,
   * or placed on public ledgers.
   */
  privateClaimNarrative?: string;
  consent?: ConsentRecord;
  evidenceRefs: readonly string[];
  responseDeadline: string;
  appealDeadline?: string;
  responses: readonly DisputeResponse[];
  outcome?: DisputeOutcome;
  appeal?: DisputeAppeal;
  remedy?: DisputeRemedy;
  history: readonly DisputeHistoryEntry[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// API command payloads
// ---------------------------------------------------------------------------

export interface FileDisputePayload {
  referenceId?: string;
  referralId?: string;
  employerId: string;
  type: ReferenceDisputeType;
  reasonCode: string;
  /**
   * Private — sent to the server but never stored in the frontend state tree,
   * logs, or analytics.
   */
  privateClaimNarrative?: string;
  evidenceRefs: readonly string[];
  consentPurpose: string;
  consentVersion: number;
}

export interface RespondToDisputePayload {
  disputeId: string;
  reasonCode: string;
  /** Private — same constraint as privateClaimNarrative. */
  privateNote?: string;
  evidenceRefs: readonly string[];
}

export interface DecideDisputePayload {
  disputeId: string;
  reasonCode: string;
  remedyCode: RemedyCode;
  /** Private — same constraint as privateClaimNarrative. */
  privateRationale?: string;
}

export interface AppealDisputePayload {
  disputeId: string;
  reasonCode: string;
  /** Private — same constraint as privateClaimNarrative. */
  privateNote?: string;
  evidenceRefs: readonly string[];
}

export interface ApplyRemedyPayload {
  disputeId: string;
  remedyCode: RemedyCode;
}

// ---------------------------------------------------------------------------
// Role allowlists
// ---------------------------------------------------------------------------

export const CLAIMANT_ROLES: readonly CareerRole[] = ["student", "alumni", "employer"];
export const RESPONDENT_ROLES: readonly CareerRole[] = ["employer", "recruiter"];
export const MODERATOR_ROLES: readonly CareerRole[] = ["moderator", "administrator"];
export const FINANCE_ROLES: readonly CareerRole[] = ["finance", "administrator"];
export const VIEW_ROLES: readonly CareerRole[] = [
  "student",
  "alumni",
  "employer",
  "recruiter",
  "moderator",
  "finance",
  "administrator",
];

// ---------------------------------------------------------------------------
// Lifecycle transitions
// ---------------------------------------------------------------------------

export type AllowedTransition = readonly [
  from: ReferenceDisputeStatus,
  to: ReferenceDisputeStatus,
  roles: readonly CareerRole[],
  label: string,
];

export const DISPUTE_TRANSITIONS: readonly AllowedTransition[] = [
  ["open", "awaiting_response", ["moderator", "administrator"], "Request response"],
  ["awaiting_response", "evidence_review", ["moderator", "administrator"], "Start evidence review"],
  ["awaiting_response", "investigating", ["moderator", "administrator"], "Start investigation"],
  ["evidence_review", "investigating", ["moderator", "administrator"], "Escalate to investigation"],
  ["investigating", "decided", ["moderator", "administrator"], "Decide"],
  ["decided", "appealed", ["student", "alumni", "employer"], "Appeal"],
  ["appealed", "investigating", ["moderator", "administrator"], "Reinvestigate"],
  ["decided", "remedy_pending", ["moderator", "administrator"], "Approve remedy"],
  ["appealed", "remedy_pending", ["administrator"], "Approve remedy on appeal"],
  ["remedy_pending", "remedied", ["moderator", "finance", "administrator"], "Apply remedy"],
  ["investigating", "closed", ["moderator", "administrator"], "Close without decision"],
  ["decided", "closed", ["administrator"], "Close after decision"],
];

export function allowedTransitionsFor(
  status: ReferenceDisputeStatus,
  roles: readonly CareerRole[],
): AllowedTransition[] {
  return DISPUTE_TRANSITIONS.filter(
    ([from, , transitionRoles]) =>
      from === status && transitionRoles.some((r) => roles.includes(r)),
  );
}

export function isTerminal(status: ReferenceDisputeStatus): boolean {
  return TERMINAL_DISPUTE_STATUSES.includes(status);
}

export function isExpired(dispute: ReferenceDispute, now: string): boolean {
  if (dispute.status === "expired") return true;
  if (isTerminal(dispute.status)) return false;
  return Date.parse(dispute.responseDeadline) < Date.parse(now);
}
