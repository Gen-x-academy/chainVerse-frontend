/**
 * CAREER-136: API client for reference and referral dispute endpoints.
 *
 * All commands include an idempotency key so retries cannot duplicate
 * attestations, events, or remedies. Private fields are only sent to the
 * server and must never be stored in the client state tree, logged, or
 * emitted to analytics.
 */
import { apiClient, ApiClientError, ApiConflictError, newIdempotencyKey } from "@/src/lib/api-client";
import type {
  AppealDisputePayload,
  ApplyRemedyPayload,
  DecideDisputePayload,
  FileDisputePayload,
  ReferenceDispute,
  RespondToDisputePayload,
} from "./types";

export { newIdempotencyKey };

export interface DisputePage {
  items: ReferenceDispute[];
  nextCursor: string | null;
}

export interface DisputeTransitionPayload {
  reason: string;
}

/** Errors safe to display — no request payloads, no private fields. */
export function describeDisputeError(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.status === 403) return "You do not have permission to do that.";
    if (error.status === 404) return "That dispute was not found.";
    if (error.status === 410) return "This dispute has expired and can no longer be modified.";
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

export function isDisputeConflict(error: unknown): boolean {
  return error instanceof ApiConflictError;
}

export const referenceDisputeApi = {
  /** Current actor session. */
  session: () => apiClient.get<{ id: string; tenantId: string; roles: string[] }>("/career/me"),

  /** Paginated dispute list, optionally filtered by reference or referral id. */
  list: (params?: { referenceId?: string; referralId?: string; cursor?: string }) => {
    const qs = new URLSearchParams();
    if (params?.referenceId) qs.set("referenceId", params.referenceId);
    if (params?.referralId) qs.set("referralId", params.referralId);
    if (params?.cursor) qs.set("cursor", params.cursor);
    const query = qs.toString();
    return apiClient.get<DisputePage>(
      `/career/reference-disputes${query ? `?${query}` : ""}`,
    );
  },

  /** Fetch a single dispute by id. */
  get: (disputeId: string) =>
    apiClient.get<ReferenceDispute>(
      `/career/reference-disputes/${encodeURIComponent(disputeId)}`,
    ),

  /**
   * File a new dispute. The privateClaimNarrative is forwarded to the server
   * only and must never be stored in the UI state tree or logged.
   */
  file: (payload: FileDisputePayload, idempotencyKey: string) =>
    apiClient.post<ReferenceDispute>(
      "/career/reference-disputes",
      payload,
      { idempotencyKey },
    ),

  /** Record a response to a dispute. The privateNote is server-only. */
  respond: (payload: RespondToDisputePayload, expectedVersion: number, idempotencyKey: string) =>
    apiClient.post<ReferenceDispute>(
      `/career/reference-disputes/${encodeURIComponent(payload.disputeId)}/responses`,
      payload,
      { idempotencyKey, expectedVersion },
    ),

  /** Transition a dispute through a lifecycle step (e.g. request_response, start investigation). */
  transition: (
    disputeId: string,
    action: string,
    payload: DisputeTransitionPayload,
    expectedVersion: number,
    idempotencyKey: string,
  ) =>
    apiClient.post<ReferenceDispute>(
      `/career/reference-disputes/${encodeURIComponent(disputeId)}/actions/${encodeURIComponent(action)}`,
      payload,
      { idempotencyKey, expectedVersion },
    ),

  /** Record a decision on a dispute. The privateRationale is server-only. */
  decide: (payload: DecideDisputePayload, expectedVersion: number, idempotencyKey: string) =>
    apiClient.post<ReferenceDispute>(
      `/career/reference-disputes/${encodeURIComponent(payload.disputeId)}/decision`,
      payload,
      { idempotencyKey, expectedVersion },
    ),

  /** File an appeal against a decided dispute. The privateNote is server-only. */
  appeal: (payload: AppealDisputePayload, expectedVersion: number, idempotencyKey: string) =>
    apiClient.post<ReferenceDispute>(
      `/career/reference-disputes/${encodeURIComponent(payload.disputeId)}/appeal`,
      payload,
      { idempotencyKey, expectedVersion },
    ),

  /**
   * Apply a remedy. Idempotent — the same idempotency key safe to retry
   * without duplicating the remedy action.
   */
  applyRemedy: (payload: ApplyRemedyPayload, expectedVersion: number, idempotencyKey: string) =>
    apiClient.post<ReferenceDispute>(
      `/career/reference-disputes/${encodeURIComponent(payload.disputeId)}/remedy`,
      payload,
      { idempotencyKey, expectedVersion },
    ),
};

export type ReferenceDisputeApiClient = typeof referenceDisputeApi;
