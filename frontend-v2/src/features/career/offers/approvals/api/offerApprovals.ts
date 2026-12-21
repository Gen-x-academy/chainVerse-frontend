import { apiClient } from "@/src/lib/api-client";
import {
  assertOnline,
  CareerWorkflowError,
  emitCareerAnalytics,
  normalizeWorkflowError,
  WORKFLOW_ERROR_MESSAGES,
} from "@/src/features/career/shared/career-guards";
import {
  APPROVAL_STAGES,
  detectMaterialChange,
  type ApprovalDecision,
  type ApprovalStage,
  type OfferApprovalBundle,
  type OfferVersion,
} from "./types";
import type { OfferDraft } from "@/src/features/career/offers/drafts/types";

export { detectMaterialChange };

const BASE = "/career/offer-approvals";

export interface SubmitApprovalDecisionInput {
  offerId: string;
  tenantId: string;
  stage: ApprovalStage;
  decision: "approved" | "rejected";
  actorId: string;
  reason: string;
  expectedVersion: number;
  idempotencyKey: string;
  timestamp?: string;
}

export interface CreateNewOfferVersionInput {
  offerId: string;
  tenantId: string;
  previousSnapshot: OfferDraft;
  nextSnapshot: OfferDraft;
  actorId: string;
  reason: string;
  expectedVersion: number;
  idempotencyKey: string;
  timestamp?: string;
}

/**
 * Pure helper enforcing immutable prior versions and resetting approvals
 * to `reapproval_required` whenever a material change is detected.
 */
export function applyMaterialChangeReset(
  decisions: ApprovalDecision[],
  previousSnapshot: OfferDraft,
  nextSnapshot: OfferDraft,
  newVersion: number,
  reason: string,
): ApprovalDecision[] {
  const result = detectMaterialChange(previousSnapshot, nextSnapshot);
  if (!result.materialChangeDetected) return decisions;

  return APPROVAL_STAGES.map((stage) => {
    const existing = decisions.find((d) => d.stage === stage);
    if (!existing) {
      return {
        stage,
        actorId: null,
        status: "reapproval_required",
        reason: `Material change detected: ${reason}`,
        decidedAt: null,
        version: newVersion,
      };
    }
    return {
      ...existing,
      status: "reapproval_required",
      reason: `Material change detected: ${reason}`,
      version: newVersion,
    };
  });
}

export interface OfferApprovalsApiClient {
  listOfferVersions(offerId: string, tenantId: string): Promise<OfferApprovalBundle>;
  submitApprovalDecision(input: SubmitApprovalDecisionInput): Promise<OfferApprovalBundle>;
  createNewOfferVersion(input: CreateNewOfferVersionInput): Promise<OfferVersion>;
}

export const offerApprovalsApi: OfferApprovalsApiClient = {
  async listOfferVersions(offerId, tenantId) {
    try {
      const bundle = await apiClient.get<OfferApprovalBundle>(
        `${BASE}/${encodeURIComponent(offerId)}/versions?tenantId=${encodeURIComponent(tenantId)}`,
      );
      if (bundle.tenantId !== tenantId) {
        throw new CareerWorkflowError("FORBIDDEN", WORKFLOW_ERROR_MESSAGES.FORBIDDEN, {
          status: 403,
        });
      }
      return bundle;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async submitApprovalDecision(input) {
    assertOnline();
    if (!input.reason.trim()) {
      throw new CareerWorkflowError(
        "VALIDATION_ERROR",
        "A reason is required for every approval or rejection decision.",
      );
    }
    try {
      const bundle = await apiClient.post<OfferApprovalBundle>(
        `${BASE}/${encodeURIComponent(input.offerId)}/decisions`,
        {
          tenantId: input.tenantId,
          stage: input.stage,
          status: input.decision,
          actorId: input.actorId,
          reason: input.reason.trim(),
          timestamp: input.timestamp ?? new Date().toISOString(),
          version: input.expectedVersion,
        },
        { idempotencyKey: input.idempotencyKey, expectedVersion: input.expectedVersion },
      );
      emitCareerAnalytics({
        event: "career_offer_approval_decision",
        opaqueId: input.offerId,
        tenantScope: input.tenantId,
        category: input.stage,
        outcome: input.decision,
      });
      return bundle;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async createNewOfferVersion(input) {
    assertOnline();
    if (!input.reason.trim()) {
      throw new CareerWorkflowError(
        "VALIDATION_ERROR",
        "A reason is required when creating a new offer version.",
      );
    }
    const diff = detectMaterialChange(input.previousSnapshot, input.nextSnapshot);
    try {
      const created = await apiClient.post<OfferVersion>(
        `${BASE}/${encodeURIComponent(input.offerId)}/versions`,
        {
          tenantId: input.tenantId,
          actorId: input.actorId,
          reason: input.reason.trim(),
          diffFromPrevious: diff.diffs,
          materialChangeDetected: diff.materialChangeDetected,
          snapshot: input.nextSnapshot,
          timestamp: input.timestamp ?? new Date().toISOString(),
          version: input.expectedVersion,
        },
        { idempotencyKey: input.idempotencyKey, expectedVersion: input.expectedVersion },
      );
      emitCareerAnalytics({
        event: "career_offer_version_created",
        opaqueId: input.offerId,
        tenantScope: input.tenantId,
        outcome: diff.materialChangeDetected ? "material_change" : "minor_change",
      });
      return created;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },
};
