import type { CareerActor } from "@/src/features/career/shared/workflow";
import {
  applySuppressionThreshold,
  DEFAULT_SUPPRESSION_THRESHOLD,
  type FairnessAuditReport,
} from "./types";

export const FIXTURE_ADMIN_AUDITOR: CareerActor = {
  id: "actor-admin-082",
  tenantId: "tenant-acme",
  roles: ["administrator"],
};

export const FIXTURE_HIRING_MANAGER_AUDITOR: CareerActor = {
  id: "actor-hm-082",
  tenantId: "tenant-acme",
  roles: ["hiring-manager"],
};

export const FIXTURE_CANDIDATE_DENIED: CareerActor = {
  id: "actor-student-082",
  tenantId: "tenant-acme",
  roles: ["student"],
};

export const FIXTURE_FAIRNESS_REPORT: FairnessAuditReport = {
  tenantId: "tenant-acme",
  generatedAt: "2026-12-18T14:00:00Z",
  version: 1,
  query: {
    tenantId: "tenant-acme",
    dateRange: { start: "2026-10-01", end: "2026-12-18" },
    authorizedDimension: "department",
    suppressionThreshold: DEFAULT_SUPPRESSION_THRESHOLD,
  },
  stageTimings: [
    {
      id: "st-1",
      cohortLabel: "Engineering",
      stage: "Technical Screen",
      medianHours: applySuppressionThreshold(42, 24),
      p90Hours: applySuppressionThreshold(96, 24),
    },
    {
      id: "st-2",
      cohortLabel: "Legal (small cohort)",
      stage: "Technical Screen",
      medianHours: applySuppressionThreshold(18, 3),
      p90Hours: applySuppressionThreshold(30, 3),
    },
  ],
  scoringVariances: [
    {
      id: "sv-1",
      cohortLabel: "Engineering",
      competency: "System Design",
      variance: applySuppressionThreshold(0.42, 24),
      meanScore: applySuppressionThreshold(3.8, 24),
    },
    {
      id: "sv-2",
      cohortLabel: "Legal (small cohort)",
      competency: "Domain Review",
      variance: applySuppressionThreshold(0.95, 2),
      meanScore: applySuppressionThreshold(4.1, 2),
    },
  ],
  dropOffs: [
    {
      id: "do-1",
      cohortLabel: "Engineering",
      stage: "Onsite Loop",
      completionRatePct: applySuppressionThreshold(88, 24),
      dropOffRatePct: applySuppressionThreshold(12, 24),
    },
    {
      id: "do-2",
      cohortLabel: "Design",
      stage: "Onsite Loop",
      completionRatePct: applySuppressionThreshold(79, 14),
      dropOffRatePct: applySuppressionThreshold(21, 14),
    },
  ],
  accommodations: [
    {
      id: "ac-1",
      cohortLabel: "Engineering",
      fulfillmentRatePct: applySuppressionThreshold(100, 8),
      avgTurnaroundHours: applySuppressionThreshold(11, 8),
    },
    {
      id: "ac-2",
      cohortLabel: "Legal (small cohort)",
      fulfillmentRatePct: applySuppressionThreshold(100, 1),
      avgTurnaroundHours: applySuppressionThreshold(6, 1),
    },
  ],
  outcomes: [
    {
      id: "oc-1",
      cohortLabel: "Engineering",
      advanceRatePct: applySuppressionThreshold(46, 24),
      offerRatePct: applySuppressionThreshold(21, 24),
      withdrawalRatePct: applySuppressionThreshold(8, 24),
    },
    {
      id: "oc-2",
      cohortLabel: "Design",
      advanceRatePct: applySuppressionThreshold(50, 14),
      offerRatePct: applySuppressionThreshold(29, 14),
      withdrawalRatePct: applySuppressionThreshold(7, 14),
    },
    {
      id: "oc-3",
      cohortLabel: "Legal (small cohort)",
      advanceRatePct: applySuppressionThreshold(67, 3),
      offerRatePct: applySuppressionThreshold(33, 3),
      withdrawalRatePct: applySuppressionThreshold(0, 3),
    },
  ],
};
