import { apiClient } from "@/src/lib/api-client";
import {
  assertOnline,
  CareerWorkflowError,
  emitCareerAnalytics,
  normalizeWorkflowError,
  WORKFLOW_ERROR_MESSAGES,
} from "@/src/features/career/shared/career-guards";
import {
  validateOfferDraft,
  type OfferDraft,
  type OfferDraftInput,
} from "./types";

const BASE = "/career/offer-drafts";

export interface OfferDraftMutationMeta {
  actorId: string;
  reason: string;
  idempotencyKey: string;
  expectedVersion?: number;
  timestamp?: string;
}

export interface OfferDraftsApiClient {
  listOfferDrafts(tenantId: string): Promise<OfferDraft[]>;
  getOfferDraft(id: string, tenantId: string): Promise<OfferDraft>;
  createOfferDraft(input: OfferDraftInput, meta: OfferDraftMutationMeta): Promise<OfferDraft>;
  updateOfferDraft(
    id: string,
    input: OfferDraftInput,
    meta: OfferDraftMutationMeta & { expectedVersion: number },
  ): Promise<OfferDraft>;
  submitDraftForApproval(
    id: string,
    tenantId: string,
    meta: OfferDraftMutationMeta & { expectedVersion: number },
  ): Promise<OfferDraft>;
}

export const offerDraftsApi: OfferDraftsApiClient = {
  async listOfferDrafts(tenantId) {
    try {
      const data = await apiClient.get<{ items: OfferDraft[] }>(
        `${BASE}?tenantId=${encodeURIComponent(tenantId)}`,
      );
      return (data.items ?? []).filter((d) => d.tenantId === tenantId);
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async getOfferDraft(id, tenantId) {
    try {
      const draft = await apiClient.get<OfferDraft>(`${BASE}/${encodeURIComponent(id)}`);
      if (draft.tenantId !== tenantId) {
        throw new CareerWorkflowError("FORBIDDEN", WORKFLOW_ERROR_MESSAGES.FORBIDDEN, {
          status: 403,
        });
      }
      return draft;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async createOfferDraft(input, meta) {
    assertOnline();
    const errors = validateOfferDraft(input);
    if (Object.keys(errors).length > 0) {
      throw new CareerWorkflowError("VALIDATION_ERROR", WORKFLOW_ERROR_MESSAGES.VALIDATION_ERROR);
    }
    try {
      const created = await apiClient.post<OfferDraft>(
        BASE,
        {
          ...input,
          actorId: meta.actorId,
          reason: meta.reason,
          timestamp: meta.timestamp ?? new Date().toISOString(),
          version: meta.expectedVersion ?? 0,
        },
        { idempotencyKey: meta.idempotencyKey },
      );
      emitCareerAnalytics({
        event: "career_offer_draft_created",
        opaqueId: created.id,
        tenantScope: input.tenantId,
        category: input.workMode,
        outcome: created.status,
      });
      return created;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async updateOfferDraft(id, input, meta) {
    assertOnline();
    const errors = validateOfferDraft(input);
    if (Object.keys(errors).length > 0) {
      throw new CareerWorkflowError("VALIDATION_ERROR", WORKFLOW_ERROR_MESSAGES.VALIDATION_ERROR);
    }
    try {
      const updated = await apiClient.patch<OfferDraft>(
        `${BASE}/${encodeURIComponent(id)}`,
        {
          ...input,
          actorId: meta.actorId,
          reason: meta.reason,
          timestamp: meta.timestamp ?? new Date().toISOString(),
          version: meta.expectedVersion,
        },
        { idempotencyKey: meta.idempotencyKey, expectedVersion: meta.expectedVersion },
      );
      emitCareerAnalytics({
        event: "career_offer_draft_updated",
        opaqueId: updated.id,
        tenantScope: input.tenantId,
        category: input.workMode,
        outcome: updated.status,
      });
      return updated;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async submitDraftForApproval(id, tenantId, meta) {
    assertOnline();
    try {
      const submitted = await apiClient.post<OfferDraft>(
        `${BASE}/${encodeURIComponent(id)}/submit`,
        {
          tenantId,
          actorId: meta.actorId,
          reason: meta.reason,
          timestamp: meta.timestamp ?? new Date().toISOString(),
          version: meta.expectedVersion,
        },
        { idempotencyKey: meta.idempotencyKey, expectedVersion: meta.expectedVersion },
      );
      emitCareerAnalytics({
        event: "career_offer_draft_submitted",
        opaqueId: submitted.id,
        tenantScope: tenantId,
        outcome: submitted.status,
      });
      return submitted;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },
};
