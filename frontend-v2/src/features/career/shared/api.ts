import { ApiClientError, ApiConflictError, apiClient } from "@/src/lib/api-client";
import type { CareerActor, CareerRecord } from "./workflow";

export interface CareerPage {
  items: CareerRecord[];
  nextCursor?: string | null;
}

export const careerApi = {
  session: () => apiClient.get<CareerActor>("/career/me"),
  list: (resource: string, cursor?: string) =>
    apiClient.get<CareerPage>(
      `/career/${resource}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`,
    ),
  create: (resource: string, payload: Record<string, unknown>, idempotencyKey: string) =>
    apiClient.post<CareerRecord>(`/career/${resource}`, payload, { idempotencyKey }),
  act: (
    resource: string,
    record: CareerRecord,
    actionId: string,
    reason: string,
    idempotencyKey: string,
  ) =>
    apiClient.post<CareerRecord>(
      `/career/${resource}/${encodeURIComponent(record.id)}/actions/${actionId}`,
      { reason },
      { idempotencyKey, expectedVersion: record.version },
    ),
};

export function isConflict(error: unknown): boolean {
  return error instanceof ApiConflictError;
}

/** A message safe to show; never echoes request payloads. */
export function describeError(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.status === 403) return "You do not have permission to do that.";
    if (error.status === 404) return "That record was not found.";
    return error.message;
  }
  return "Something went wrong. Please try again.";
}
