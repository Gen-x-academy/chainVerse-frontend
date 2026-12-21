import { apiClient } from "@/src/lib/api-client";
import {
  assertOnline,
  CareerWorkflowError,
  emitCareerAnalytics,
  normalizeWorkflowError,
  WORKFLOW_ERROR_MESSAGES,
} from "@/src/features/career/shared/career-guards";
import {
  validateReferenceRequestInput,
  type ReferenceRequest,
  type ReferenceRequestInput,
} from "../types";

const BASE = "/career/reference-requests";

export interface ReferenceRequestMutationMeta {
  actorId: string;
  reason: string;
  idempotencyKey: string;
  expectedVersion?: number;
  timestamp?: string;
}

export interface ReferenceRequestsApiClient {
  listReferenceRequests(tenantId: string): Promise<ReferenceRequest[]>;
  createReferenceRequest(
    input: ReferenceRequestInput,
    meta: ReferenceRequestMutationMeta,
  ): Promise<ReferenceRequest>;
  revokeReferenceRequest(
    id: string,
    tenantId: string,
    meta: ReferenceRequestMutationMeta & { expectedVersion: number },
  ): Promise<ReferenceRequest>;
}

export const referenceRequestsApi: ReferenceRequestsApiClient = {
  async listReferenceRequests(tenantId) {
    try {
      const data = await apiClient.get<{ items: ReferenceRequest[] }>(
        `${BASE}?tenantId=${encodeURIComponent(tenantId)}`,
      );
      return (data.items ?? []).filter((item) => item.tenantId === tenantId);
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async createReferenceRequest(input, meta) {
    assertOnline();
    const errors = validateReferenceRequestInput(input);
    if (Object.keys(errors).length > 0) {
      throw new CareerWorkflowError("VALIDATION_ERROR", WORKFLOW_ERROR_MESSAGES.VALIDATION_ERROR);
    }
    try {
      const created = await apiClient.post<ReferenceRequest>(
        BASE,
        {
          ...input,
          opportunityId: input.purpose === "opportunity" ? input.opportunityId.trim() : null,
          refereeContact: input.refereeContact.trim(),
          actorId: meta.actorId,
          reason: meta.reason,
          timestamp: meta.timestamp ?? new Date().toISOString(),
          version: meta.expectedVersion ?? 0,
        },
        { idempotencyKey: meta.idempotencyKey },
      );
      emitCareerAnalytics({
        event: "career_reference_request_created",
        opaqueId: created.id,
        tenantScope: input.tenantId,
        category: input.purpose,
        outcome: created.status,
      });
      return created;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async revokeReferenceRequest(id, tenantId, meta) {
    assertOnline();
    try {
      const revoked = await apiClient.post<ReferenceRequest>(
        `${BASE}/${encodeURIComponent(id)}/revoke`,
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
        event: "career_reference_request_revoked",
        opaqueId: revoked.id,
        tenantScope: tenantId,
        outcome: revoked.status,
      });
      return revoked;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },
};
