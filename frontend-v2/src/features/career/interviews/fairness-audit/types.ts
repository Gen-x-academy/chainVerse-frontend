import type { CareerRole } from "@/src/features/career/shared/workflow";

/**
 * Authorized non-protected audit dimensions only.
 * Protected attributes (gender, race, ethnicity, age, disability, religion, etc.)
 * are explicitly disallowed from filtering, screening, or ranking.
 */
export type AuthorizedAuditDimension =
  | "department"
  | "interview_stage"
  | "role_family"
  | "region"
  | "panel_format";

export const AUTHORIZED_DIMENSIONS_BY_ROLE: Readonly<
  Partial<Record<CareerRole, readonly AuthorizedAuditDimension[]>>
> = {
  administrator: ["department", "interview_stage", "role_family", "region", "panel_format"],
  recruiter: ["department", "interview_stage", "role_family", "panel_format"],
  "hiring-manager": ["interview_stage", "panel_format"],
};

export const FAIRNESS_AUDIT_ROLE_ALLOWLIST: readonly CareerRole[] = [
  "administrator",
  "recruiter",
  "hiring-manager",
];

export const DIMENSION_LABELS: Readonly<Record<AuthorizedAuditDimension, string>> = {
  department: "Department",
  interview_stage: "Interview stage",
  role_family: "Role family",
  region: "Region",
  panel_format: "Panel format",
};

export const DEFAULT_SUPPRESSION_THRESHOLD = 5;

export interface FairnessAuditQuery {
  tenantId: string;
  dateRange: {
    start: string;
    end: string;
  };
  authorizedDimension: AuthorizedAuditDimension;
  suppressionThreshold: number;
}

export interface SuppressedCell {
  suppressed: true;
  cohortSize: null;
  reason: "cohort_below_threshold";
  label: "Suppressed (cohort below threshold)";
}

export type AuditValue<T> =
  | { suppressed: false; cohortSize: number; value: T }
  | SuppressedCell;

export interface StageTimingMetric {
  id: string;
  cohortLabel: string;
  stage: string;
  medianHours: AuditValue<number>;
  p90Hours: AuditValue<number>;
}

export interface ScoringVarianceMetric {
  id: string;
  cohortLabel: string;
  competency: string;
  variance: AuditValue<number>;
  meanScore: AuditValue<number>;
}

export interface DropOffMetric {
  id: string;
  cohortLabel: string;
  stage: string;
  completionRatePct: AuditValue<number>;
  dropOffRatePct: AuditValue<number>;
}

export interface AccommodationMetric {
  id: string;
  cohortLabel: string;
  fulfillmentRatePct: AuditValue<number>;
  avgTurnaroundHours: AuditValue<number>;
}

export interface OutcomeSummary {
  id: string;
  cohortLabel: string;
  advanceRatePct: AuditValue<number>;
  offerRatePct: AuditValue<number>;
  withdrawalRatePct: AuditValue<number>;
}

export interface FairnessAuditReport {
  tenantId: string;
  generatedAt: string;
  version: number;
  query: FairnessAuditQuery;
  stageTimings: StageTimingMetric[];
  scoringVariances: ScoringVarianceMetric[];
  dropOffs: DropOffMetric[];
  accommodations: AccommodationMetric[];
  outcomes: OutcomeSummary[];
}

export function suppressedCell(): SuppressedCell {
  return {
    suppressed: true,
    cohortSize: null,
    reason: "cohort_below_threshold",
    label: "Suppressed (cohort below threshold)",
  };
}

/**
 * Enforces minimum cohort suppression threshold.
 * When n < threshold, the value is omitted completely and never exposed raw.
 */
export function applySuppressionThreshold<T>(
  value: T,
  cohortSize: number,
  threshold: number = DEFAULT_SUPPRESSION_THRESHOLD,
): AuditValue<T> {
  if (!Number.isFinite(cohortSize) || cohortSize < threshold) {
    return suppressedCell();
  }
  return {
    suppressed: false,
    cohortSize,
    value,
  };
}

export function getAllowedDimensionsForRoles(
  roles: readonly CareerRole[],
): AuthorizedAuditDimension[] {
  const allowed = new Set<AuthorizedAuditDimension>();
  for (const role of roles) {
    for (const dim of AUTHORIZED_DIMENSIONS_BY_ROLE[role] ?? []) {
      allowed.add(dim);
    }
  }
  return Array.from(allowed);
}
