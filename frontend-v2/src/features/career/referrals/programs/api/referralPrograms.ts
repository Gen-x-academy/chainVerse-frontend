import { apiClient } from "@/src/lib/api-client";
import {
  assertOnline,
  CareerWorkflowError,
  emitCareerAnalytics,
  normalizeWorkflowError,
  WORKFLOW_ERROR_MESSAGES,
} from "@/src/features/career/shared/career-guards";
import {
  validateReferralProgramInput,
  type ReferralProgram,
  type ReferralProgramInput,
} from "../types";

const BASE = "/career/referral-programs";

export interface ReferralProgramMutationMeta {
  actorId: string;
  reason: string;
  idempotencyKey: string;
  expectedVersion?: number;
  timestamp?: string;
}

export interface ReferralProgramsApiClient {
  listReferralPrograms(tenantId: string): Promise<ReferralProgram[]>;
  createReferralProgram(
    input: ReferralProgramInput,
    meta: ReferralProgramMutationMeta,
  ): Promise<ReferralProgram>;
  updateReferralProgram(
    id: string,
    input: ReferralProgramInput,
    meta: ReferralProgramMutationMeta & { expectedVersion: number },
  ): Promise<ReferralProgram>;
  publishReferralProgram(
    id: string,
    tenantId: string,
    meta: ReferralProgramMutationMeta & { expectedVersion: number },
  ): Promise<ReferralProgram>;
}

export const referralProgramsApi: ReferralProgramsApiClient = {
  async listReferralPrograms(tenantId) {
    try {
      const data = await apiClient.get<{ items: ReferralProgram[] }>(
        `${BASE}?tenantId=${encodeURIComponent(tenantId)}`,
      );
      return (data.items ?? []).filter((program) => program.tenantId === tenantId);
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async createReferralProgram(input, meta) {
    assertOnline();
    if (Object.keys(validateReferralProgramInput(input)).length > 0) {
      throw new CareerWorkflowError("VALIDATION_ERROR", WORKFLOW_ERROR_MESSAGES.VALIDATION_ERROR);
    }
    try {
      const created = await apiClient.post<ReferralProgram>(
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
        event: "career_referral_program_created",
        opaqueId: created.id,
        tenantScope: input.tenantId,
        outcome: created.status,
      });
      return created;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async updateReferralProgram(id, input, meta) {
    assertOnline();
    if (Object.keys(validateReferralProgramInput(input)).length > 0) {
      throw new CareerWorkflowError("VALIDATION_ERROR", WORKFLOW_ERROR_MESSAGES.VALIDATION_ERROR);
    }
    try {
      const updated = await apiClient.patch<ReferralProgram>(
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
        event: "career_referral_program_version_created",
        opaqueId: updated.id,
        tenantScope: input.tenantId,
        outcome: updated.status,
      });
      return updated;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async publishReferralProgram(id, tenantId, meta) {
    assertOnline();
    try {
      const published = await apiClient.post<ReferralProgram>(
        `${BASE}/${encodeURIComponent(id)}/publish`,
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
        event: "career_referral_program_published",
        opaqueId: published.id,
        tenantScope: tenantId,
        outcome: published.status,
      });
      return published;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },
};
