import { apiClient } from "@/src/lib/api-client";
import {
  CareerWorkflowError,
  emitCareerAnalytics,
  normalizeWorkflowError,
  WORKFLOW_ERROR_MESSAGES,
} from "@/src/features/career/shared/career-guards";
import {
  DEFAULT_SUPPRESSION_THRESHOLD,
  suppressedCell,
  type AuditValue,
  type FairnessAuditQuery,
  type FairnessAuditReport,
} from "./types";

const BASE = "/career/interview-fairness-audit";

function enforceCellSuppression<T>(
  cell: AuditValue<T>,
  threshold: number,
): AuditValue<T> {
  if (cell.suppressed || cell.cohortSize < threshold) {
    return suppressedCell();
  }
  return cell;
}

/** Defense-in-depth: re-suppress any cell below threshold even if returned by API. */
export function sanitizeFairnessReport(
  report: FairnessAuditReport,
  minThreshold = DEFAULT_SUPPRESSION_THRESHOLD,
): FairnessAuditReport {
  const threshold = Math.max(report.query.suppressionThreshold, minThreshold);
  return {
    ...report,
    stageTimings: report.stageTimings.map((row) => ({
      ...row,
      medianHours: enforceCellSuppression(row.medianHours, threshold),
      p90Hours: enforceCellSuppression(row.p90Hours, threshold),
    })),
    scoringVariances: report.scoringVariances.map((row) => ({
      ...row,
      variance: enforceCellSuppression(row.variance, threshold),
      meanScore: enforceCellSuppression(row.meanScore, threshold),
    })),
    dropOffs: report.dropOffs.map((row) => ({
      ...row,
      completionRatePct: enforceCellSuppression(row.completionRatePct, threshold),
      dropOffRatePct: enforceCellSuppression(row.dropOffRatePct, threshold),
    })),
    accommodations: report.accommodations.map((row) => ({
      ...row,
      fulfillmentRatePct: enforceCellSuppression(row.fulfillmentRatePct, threshold),
      avgTurnaroundHours: enforceCellSuppression(row.avgTurnaroundHours, threshold),
    })),
    outcomes: report.outcomes.map((row) => ({
      ...row,
      advanceRatePct: enforceCellSuppression(row.advanceRatePct, threshold),
      offerRatePct: enforceCellSuppression(row.offerRatePct, threshold),
      withdrawalRatePct: enforceCellSuppression(row.withdrawalRatePct, threshold),
    })),
  };
}

export interface FairnessAuditApiClient {
  fetchReport(query: FairnessAuditQuery): Promise<FairnessAuditReport>;
}

export const fairnessAuditApi: FairnessAuditApiClient = {
  async fetchReport(query) {
    const threshold = Math.max(query.suppressionThreshold, DEFAULT_SUPPRESSION_THRESHOLD);
    const params = new URLSearchParams({
      tenantId: query.tenantId,
      start: query.dateRange.start,
      end: query.dateRange.end,
      dimension: query.authorizedDimension,
      suppressionThreshold: String(threshold),
    });

    try {
      const report = await apiClient.get<FairnessAuditReport>(`${BASE}?${params.toString()}`);
      if (report.tenantId !== query.tenantId) {
        throw new CareerWorkflowError("FORBIDDEN", WORKFLOW_ERROR_MESSAGES.FORBIDDEN, {
          status: 403,
        });
      }
      const sanitized = sanitizeFairnessReport(report, threshold);
      emitCareerAnalytics({
        event: "career_fairness_audit_viewed",
        opaqueId: `${query.tenantId}:${query.authorizedDimension}`,
        tenantScope: query.tenantId,
        category: query.authorizedDimension,
        count: sanitized.outcomes.length,
      });
      return sanitized;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },
};
