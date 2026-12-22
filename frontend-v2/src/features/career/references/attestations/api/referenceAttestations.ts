import { apiClient } from "@/src/lib/api-client";
import {
  assertOnline,
  CareerWorkflowError,
  emitCareerAnalytics,
  normalizeWorkflowError,
  WORKFLOW_ERROR_MESSAGES,
} from "@/src/features/career/shared/career-guards";
import type { ReferenceRequest } from "@/src/features/career/references/requests/types";
import {
  validateAttestationInput,
  type AttestationInput,
  type ReferenceAttestation,
} from "../types";

const BASE = "/career/reference-attestations";

export interface AttestationMutationMeta {
  actorId: string;
  idempotencyKey: string;
  expectedVersion: number;
  timestamp?: string;
}

export interface RecordAttestationInput extends AttestationInput {
  signedIntent: string;
  request: Pick<ReferenceRequest, "requestedClaims" | "version" | "expiresAt" | "purpose" | "opportunityId">;
}

export interface ReferenceAttestationsApiClient {
  listAssignedRequests(tenantId: string, refereeId: string): Promise<ReferenceRequest[]>;
  listAttestations(tenantId: string, refereeId: string): Promise<ReferenceAttestation[]>;
  recordAttestation(
    input: RecordAttestationInput,
    meta: AttestationMutationMeta,
  ): Promise<ReferenceAttestation>;
  declineAttestation(
    requestId: string,
    tenantId: string,
    reason: string,
    meta: AttestationMutationMeta,
  ): Promise<ReferenceAttestation>;
  revokeAttestation(
    id: string,
    tenantId: string,
    meta: AttestationMutationMeta,
  ): Promise<ReferenceAttestation>;
}

export const referenceAttestationsApi: ReferenceAttestationsApiClient = {
  async listAssignedRequests(tenantId, refereeId) {
    try {
      const data = await apiClient.get<{ items: ReferenceRequest[] }>(
        `/career/reference-requests?tenantId=${encodeURIComponent(
          tenantId,
        )}&refereeId=${encodeURIComponent(refereeId)}`,
      );
      return (data.items ?? []).filter(
        (item) =>
          item.tenantId === tenantId &&
          item.refereeId === refereeId &&
          item.candidateId !== refereeId,
      );
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async listAttestations(tenantId, refereeId) {
    try {
      const data = await apiClient.get<{ items: ReferenceAttestation[] }>(
        `${BASE}?tenantId=${encodeURIComponent(tenantId)}&issuerId=${encodeURIComponent(refereeId)}`,
      );
      return (data.items ?? []).filter(
        (item) => item.tenantId === tenantId && item.issuerId === refereeId,
      );
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async recordAttestation(input, meta) {
    assertOnline();
    const errors = validateAttestationInput(input, input.request);
    if (Object.keys(errors).length > 0) {
      throw new CareerWorkflowError("VALIDATION_ERROR", WORKFLOW_ERROR_MESSAGES.VALIDATION_ERROR);
    }
    try {
      const created = await apiClient.post<ReferenceAttestation>(
        BASE,
        {
          tenantId: input.tenantId,
          requestId: input.requestId,
          subjectCandidateId: input.subjectCandidateId,
          issuerId: input.issuerId,
          issuerLabel: input.issuerLabel,
          relationshipContext: input.relationshipContext,
          relationshipNote: input.relationshipNote,
          claims: input.claims,
          purpose: input.purpose,
          opportunityId: input.opportunityId,
          sourceRequestVersion: input.sourceRequestVersion,
          reusePolicy: input.reusePolicy,
          issuedAt: input.issuedAt,
          expiresAt: input.expiresAt,
          signedIntent: input.signedIntent,
          actorId: meta.actorId,
          timestamp: meta.timestamp ?? new Date().toISOString(),
          version: meta.expectedVersion,
        },
        { idempotencyKey: meta.idempotencyKey, expectedVersion: meta.expectedVersion },
      );
      emitCareerAnalytics({
        event: "career_reference_attestation_recorded",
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

  async declineAttestation(requestId, tenantId, reason, meta) {
    assertOnline();
    if (!reason.trim()) {
      throw new CareerWorkflowError("VALIDATION_ERROR", "A reason is required to decline consent.");
    }
    try {
      const declined = await apiClient.post<ReferenceAttestation>(
        `${BASE}/${encodeURIComponent(requestId)}/decline`,
        {
          tenantId,
          actorId: meta.actorId,
          reason: reason.trim(),
          timestamp: meta.timestamp ?? new Date().toISOString(),
          version: meta.expectedVersion,
        },
        { idempotencyKey: meta.idempotencyKey, expectedVersion: meta.expectedVersion },
      );
      emitCareerAnalytics({
        event: "career_reference_attestation_declined",
        opaqueId: declined.id,
        tenantScope: tenantId,
        outcome: declined.status,
      });
      return declined;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async revokeAttestation(id, tenantId, meta) {
    assertOnline();
    try {
      const revoked = await apiClient.post<ReferenceAttestation>(
        `${BASE}/${encodeURIComponent(id)}/revoke`,
        {
          tenantId,
          actorId: meta.actorId,
          reason: "Referee revoked attestation.",
          timestamp: meta.timestamp ?? new Date().toISOString(),
          version: meta.expectedVersion,
        },
        { idempotencyKey: meta.idempotencyKey, expectedVersion: meta.expectedVersion },
      );
      emitCareerAnalytics({
        event: "career_reference_attestation_revoked",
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
