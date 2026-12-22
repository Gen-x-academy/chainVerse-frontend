import type { CareerActor, CareerRole } from "@/src/features/career/shared/workflow";
import { isRoleAllowed, isSameTenant } from "@/src/features/career/shared/career-guards";

export const REFERRAL_PROGRAM_STATUSES = ["draft", "published", "archived"] as const;
export type ReferralProgramStatus = (typeof REFERRAL_PROGRAM_STATUSES)[number];

export const DUPLICATE_HANDLING = [
  "first_valid",
  "latest_valid",
  "reject_duplicate",
] as const;
export type DuplicateHandling = (typeof DUPLICATE_HANDLING)[number];

export const DUPLICATE_HANDLING_LABELS: Readonly<Record<DuplicateHandling, string>> = {
  first_valid: "Keep the first valid referral",
  latest_valid: "Keep the latest valid referral",
  reject_duplicate: "Reject duplicate referrals",
};

export const REFERRAL_EXCLUSIONS = [
  "self_referral",
  "undisclosed_conflict",
  "current_employees",
  "former_employees",
] as const;
export type ReferralExclusion = (typeof REFERRAL_EXCLUSIONS)[number];

export const REFERRAL_EXCLUSION_LABELS: Readonly<Record<ReferralExclusion, string>> = {
  self_referral: "Self-referrals are rejected",
  undisclosed_conflict: "Undisclosed conflicts of interest are rejected",
  current_employees: "Current employees are excluded",
  former_employees: "Former employees are excluded",
};

export const MANDATORY_EXCLUSIONS: readonly ReferralExclusion[] = [
  "self_referral",
  "undisclosed_conflict",
];

export const REFERRER_ROLE_OPTIONS = ["alumni", "student", "employee", "recruiter"] as const;
export type ReferrerRole = (typeof REFERRER_ROLE_OPTIONS)[number];

export const REFERRAL_CONDITION_TYPES = ["placement_verified", "retention_days"] as const;
export type ReferralConditionType = (typeof REFERRAL_CONDITION_TYPES)[number];

export const REFERRAL_CONDITION_LABELS: Readonly<Record<ReferralConditionType, string>> = {
  placement_verified: "Verified placement",
  retention_days: "Retention period completed",
};

export const EMPLOYER_PROGRAM_ROLES: readonly CareerRole[] = ["employer", "administrator"];

export interface EligibleRoleBinding {
  roleId: string;
  opportunityVersion: number;
}

export interface RewardCondition {
  type: ReferralConditionType;
  /** Required when type is retention_days. */
  retentionDays: number | null;
}

export interface RewardRule {
  asset: string;
  amountMinor: number;
  feeBps: number;
}

export interface ProgramCaps {
  perReferralMinor: number;
  perProgramMinor: number;
  maxReferrals: number;
}

export interface ReferrerRules {
  allowedReferrerRoles: ReferrerRole[];
  maxReferralsPerReferrer: number;
}

export interface ReferralProgramInput {
  tenantId: string;
  employerId: string;
  name: string;
  eligibleRoles: EligibleRoleBinding[];
  referrerRules: ReferrerRules;
  candidateConsentRequired: true;
  attributionWindowDays: number;
  duplicateHandling: DuplicateHandling;
  rewardConditions: RewardCondition[];
  reward: RewardRule;
  caps: ProgramCaps;
  exclusions: ReferralExclusion[];
  challengeWindowDays: number;
  publishedTerms: string;
  termsVersion: string;
}

export interface ReferralProgramSnapshot extends ReferralProgramInput {
  version: number;
  isImmutable: true;
  createdBy: string;
  createdAt: string;
  reason: string;
}

export interface ReferralProgram {
  id: string;
  tenantId: string;
  employerId: string;
  status: ReferralProgramStatus;
  currentVersion: number;
  versions: ReferralProgramSnapshot[];
  updatedAt: string;
}

export interface ReferralProgramValidationErrors {
  name?: string;
  eligibleRoles?: string;
  allowedReferrerRoles?: string;
  maxReferralsPerReferrer?: string;
  candidateConsentRequired?: string;
  attributionWindowDays?: string;
  duplicateHandling?: string;
  rewardConditions?: string;
  asset?: string;
  amountMinor?: string;
  feeBps?: string;
  perReferralMinor?: string;
  perProgramMinor?: string;
  maxReferrals?: string;
  exclusions?: string;
  challengeWindowDays?: string;
  publishedTerms?: string;
  termsVersion?: string;
}

export function validateReferralProgramInput(
  input: ReferralProgramInput,
): ReferralProgramValidationErrors {
  const errors: ReferralProgramValidationErrors = {};

  if (!input.name.trim()) errors.name = "Program name is required.";

  if (input.eligibleRoles.length === 0) {
    errors.eligibleRoles = "Add at least one eligible role.";
  } else if (
    input.eligibleRoles.some(
      (role) => !role.roleId.trim() || !Number.isInteger(role.opportunityVersion) || role.opportunityVersion < 1,
    )
  ) {
    errors.eligibleRoles = "Each role needs a role ID and an opportunity version of 1 or higher.";
  } else if (
    new Set(input.eligibleRoles.map((role) => role.roleId.trim())).size !==
    input.eligibleRoles.length
  ) {
    errors.eligibleRoles = "Eligible roles cannot repeat.";
  }

  if (input.referrerRules.allowedReferrerRoles.length === 0) {
    errors.allowedReferrerRoles = "Select at least one eligible referrer role.";
  }

  if (
    !Number.isInteger(input.referrerRules.maxReferralsPerReferrer) ||
    input.referrerRules.maxReferralsPerReferrer < 1
  ) {
    errors.maxReferralsPerReferrer = "Max referrals per referrer must be at least 1.";
  }

  if (input.candidateConsentRequired !== true) {
    errors.candidateConsentRequired =
      "Candidate consent is required and cannot be disabled.";
  }

  if (
    !Number.isInteger(input.attributionWindowDays) ||
    input.attributionWindowDays < 1 ||
    input.attributionWindowDays > 365
  ) {
    errors.attributionWindowDays = "Attribution window must be between 1 and 365 days.";
  }

  if (!DUPLICATE_HANDLING.includes(input.duplicateHandling)) {
    errors.duplicateHandling = "Select a duplicate handling rule.";
  }

  const hasPlacement = input.rewardConditions.some((c) => c.type === "placement_verified");
  const retention = input.rewardConditions.find((c) => c.type === "retention_days");
  if (!hasPlacement || !retention) {
    errors.rewardConditions =
      "Reward conditions must include verified placement and retention.";
  } else if (
    retention.retentionDays === null ||
    !Number.isInteger(retention.retentionDays) ||
    retention.retentionDays < 0
  ) {
    errors.rewardConditions = "Retention days must be a whole number of 0 or more.";
  } else if (
    input.rewardConditions.some(
      (c) => c.type === "retention_days" && (c.retentionDays === null || c.retentionDays < 0),
    )
  ) {
    errors.rewardConditions = "Retention days must be a whole number of 0 or more.";
  }

  if (!input.reward.asset.trim()) errors.asset = "Reward asset is required.";
  if (!Number.isInteger(input.reward.amountMinor) || input.reward.amountMinor < 1) {
    errors.amountMinor = "Reward amount must be a positive integer in minor units.";
  }
  if (
    !Number.isInteger(input.reward.feeBps) ||
    input.reward.feeBps < 0 ||
    input.reward.feeBps > 10000
  ) {
    errors.feeBps = "Fee must be between 0 and 10000 basis points.";
  }

  if (!Number.isInteger(input.caps.perReferralMinor) || input.caps.perReferralMinor < 1) {
    errors.perReferralMinor = "Per-referral cap must be at least 1 minor unit.";
  }
  if (!Number.isInteger(input.caps.perProgramMinor) || input.caps.perProgramMinor < 1) {
    errors.perProgramMinor = "Program cap must be at least 1 minor unit.";
  }
  if (
    Number.isInteger(input.caps.perReferralMinor) &&
    Number.isInteger(input.caps.perProgramMinor) &&
    input.caps.perReferralMinor > input.caps.perProgramMinor
  ) {
    errors.perReferralMinor = "Per-referral cap cannot exceed the program cap.";
  }
  if (Number.isInteger(input.reward.amountMinor) && Number.isInteger(input.caps.perReferralMinor)) {
    if (input.reward.amountMinor > input.caps.perReferralMinor) {
      errors.amountMinor = "Reward amount cannot exceed the per-referral cap.";
    }
  }
  if (!Number.isInteger(input.caps.maxReferrals) || input.caps.maxReferrals < 1) {
    errors.maxReferrals = "Max referrals must be at least 1.";
  }

  for (const mandatory of MANDATORY_EXCLUSIONS) {
    if (!input.exclusions.includes(mandatory)) {
      errors.exclusions = "Self-referrals and undisclosed conflicts must be excluded.";
    }
  }

  if (!Number.isInteger(input.challengeWindowDays) || input.challengeWindowDays < 0 || input.challengeWindowDays > 60) {
    errors.challengeWindowDays = "Challenge window must be between 0 and 60 days.";
  }

  if (!input.publishedTerms.trim()) {
    errors.publishedTerms = "Published terms are required.";
  }
  if (!input.termsVersion.trim()) {
    errors.termsVersion = "Terms version is required.";
  }

  return errors;
}

/** Immutable program versions: each change appends a new version, never edits prior ones. */
export function appendProgramVersion(
  program: Pick<ReferralProgram, "versions" | "currentVersion" | "id" | "tenantId" | "employerId">,
  input: ReferralProgramInput,
  meta: { actorId: string; reason: string; createdAt?: string },
): ReferralProgram {
  const version = program.currentVersion + 1;
  const snapshot: ReferralProgramSnapshot = {
    ...input,
    eligibleRoles: input.eligibleRoles.map((role) => ({ ...role })),
    rewardConditions: input.rewardConditions.map((condition) => ({ ...condition })),
    exclusions: [...input.exclusions],
    reward: { ...input.reward },
    caps: { ...input.caps },
    referrerRules: {
      allowedReferrerRoles: [...input.referrerRules.allowedReferrerRoles],
      maxReferralsPerReferrer: input.referrerRules.maxReferralsPerReferrer,
    },
    version,
    isImmutable: true,
    createdBy: meta.actorId,
    createdAt: meta.createdAt ?? new Date().toISOString(),
    reason: meta.reason,
  };
  return {
    id: program.id,
    tenantId: program.tenantId,
    employerId: program.employerId,
    status: "draft",
    currentVersion: version,
    versions: [...program.versions.map((existing) => ({ ...existing })), snapshot],
    updatedAt: snapshot.createdAt,
  };
}

export function canManageReferralPrograms(
  actor: CareerActor | null | undefined,
  tenantId: string,
): boolean {
  return isRoleAllowed(actor, EMPLOYER_PROGRAM_ROLES) && isSameTenant(actor, tenantId);
}

export interface ReferralAttributionCheckInput {
  candidateId: string;
  referrerId: string;
  conflictDisclosureSubmitted: boolean;
  existingReferral?: { referrerId: string; candidateId: string; status: string } | null;
}

export type ReferralAttributionReason =
  | "self_referral"
  | "undisclosed_conflict"
  | "duplicate_referral"
  | "eligible";

export interface ReferralAttributionDecision {
  eligible: boolean;
  reason: ReferralAttributionReason;
  programVersion: number;
  opportunityVersion: number | null;
}

/**
 * Enforces self-referral rejection, conflict disclosure, duplicate handling, and
 * immutable version binding for a referral against a program snapshot.
 */
export function evaluateReferralAttribution(
  snapshot: Pick<
    ReferralProgramSnapshot,
    "version" | "eligibleRoles" | "exclusions" | "duplicateHandling"
  >,
  input: ReferralAttributionCheckInput,
  roleId: string,
): ReferralAttributionDecision {
  const opportunityVersion =
    snapshot.eligibleRoles.find((role) => role.roleId === roleId)?.opportunityVersion ?? null;

  if (input.candidateId === input.referrerId && snapshot.exclusions.includes("self_referral")) {
    return {
      eligible: false,
      reason: "self_referral",
      programVersion: snapshot.version,
      opportunityVersion,
    };
  }
  if (
    !input.conflictDisclosureSubmitted &&
    snapshot.exclusions.includes("undisclosed_conflict")
  ) {
    return {
      eligible: false,
      reason: "undisclosed_conflict",
      programVersion: snapshot.version,
      opportunityVersion,
    };
  }
  const existing = input.existingReferral;
  if (
    existing &&
    existing.candidateId === input.candidateId &&
    existing.status !== "rejected" &&
    snapshot.duplicateHandling === "reject_duplicate"
  ) {
    return {
      eligible: false,
      reason: "duplicate_referral",
      programVersion: snapshot.version,
      opportunityVersion,
    };
  }
  return {
    eligible: true,
    reason: "eligible",
    programVersion: snapshot.version,
    opportunityVersion,
  };
}
