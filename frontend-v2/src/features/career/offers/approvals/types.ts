import type { CareerRole } from "@/src/features/career/shared/workflow";
import type { OfferDraft } from "@/src/features/career/offers/drafts/types";

export const APPROVAL_STAGES = [
  "hiring",
  "compensation",
  "finance",
  "legal",
  "executive",
] as const;

export type ApprovalStage = (typeof APPROVAL_STAGES)[number];

export type ApprovalStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "reapproval_required";

export interface VersionFieldDiff {
  field: string;
  previousValue: string;
  nextValue: string;
  isMaterial: boolean;
}

export interface OfferVersion {
  offerId: string;
  tenantId: string;
  versionNumber: number;
  isImmutable: true;
  diffFromPrevious: VersionFieldDiff[];
  materialChangeDetected: boolean;
  createdBy: string;
  createdAt: string;
  reason: string;
  snapshot: OfferDraft;
}

export interface ApprovalDecision {
  stage: ApprovalStage;
  actorId: string | null;
  status: ApprovalStatus;
  reason: string;
  decidedAt: string | null;
  version: number;
}

export interface OfferApprovalBundle {
  offerId: string;
  tenantId: string;
  currentVersion: number;
  versions: OfferVersion[];
  decisions: ApprovalDecision[];
}

export const STAGE_LABELS: Readonly<Record<ApprovalStage, string>> = {
  hiring: "Hiring",
  compensation: "Compensation",
  finance: "Finance",
  legal: "Legal",
  executive: "Executive",
};

export const APPROVAL_STATUS_LABELS: Readonly<Record<ApprovalStatus, string>> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  reapproval_required: "Reapproval required",
};

export const OFFER_APPROVAL_ROLE_ALLOWLIST: readonly CareerRole[] = [
  "hiring-manager",
  "recruiter",
  "finance",
  "employer",
  "administrator",
];

/**
 * Deny-by-default authorization map linking career roles to the approval stages
 * they are allowed to decide.
 */
export const STAGE_ROLE_ALLOWLIST: Readonly<Record<ApprovalStage, readonly CareerRole[]>> = {
  hiring: ["hiring-manager", "recruiter", "administrator"],
  compensation: ["finance", "administrator"],
  finance: ["finance", "administrator"],
  legal: ["administrator"],
  executive: ["employer", "administrator"],
};

export function canApproveStage(
  roles: readonly CareerRole[],
  stage: ApprovalStage,
): boolean {
  const allowed = STAGE_ROLE_ALLOWLIST[stage];
  return roles.some((r) => allowed.includes(r));
}

export interface MaterialChangeResult {
  materialChangeDetected: boolean;
  diffs: VersionFieldDiff[];
  affectedStages: ApprovalStage[];
}

/**
 * Detects differences between two offer snapshots and flags material changes
 * (compensation, equity, start date, conditions, work mode, or signers).
 */
export function detectMaterialChange(
  previous: OfferDraft,
  next: OfferDraft,
): MaterialChangeResult {
  const diffs: VersionFieldDiff[] = [];

  const check = (field: string, prevVal: string, nextVal: string, isMaterial: boolean) => {
    if (prevVal !== nextVal) {
      diffs.push({ field, previousValue: prevVal, nextValue: nextVal, isMaterial });
    }
  };

  check(
    "compensation.base",
    String(previous.compensation.base),
    String(next.compensation.base),
    true,
  );
  check(
    "compensation.currency",
    previous.compensation.currency,
    next.compensation.currency,
    true,
  );
  check(
    "compensation.bonus",
    String(previous.compensation.bonus),
    String(next.compensation.bonus),
    true,
  );
  check(
    "compensation.equity",
    previous.compensation.equity,
    next.compensation.equity,
    true,
  );
  check("startDate", previous.startDate, next.startDate, true);
  check("workMode", previous.workMode, next.workMode, true);
  check("conditions", previous.conditions.join(", "), next.conditions.join(", "), true);
  check(
    "authorizedSigners",
    previous.authorizedSigners.join(", "),
    next.authorizedSigners.join(", "),
    true,
  );
  check("location", previous.location, next.location, false);
  check("benefits", previous.benefits.join(", "), next.benefits.join(", "), false);
  check("expiresAt", previous.expiresAt, next.expiresAt, false);

  const materialChangeDetected = diffs.some((d) => d.isMaterial);
  const affectedStages: ApprovalStage[] = materialChangeDetected ? [...APPROVAL_STAGES] : [];

  return { materialChangeDetected, diffs, affectedStages };
}
