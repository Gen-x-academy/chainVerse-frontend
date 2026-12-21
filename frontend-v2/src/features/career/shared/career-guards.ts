import { ApiClientError, ApiConflictError, newIdempotencyKey } from "@/src/lib/api-client";
import type { CareerActor, CareerRole } from "./workflow";

export { newIdempotencyKey };

export type CareerWorkflowErrorCode =
  | "STALE_VERSION"
  | "INVALID_TRANSITION"
  | "CONFLICT"
  | "FORBIDDEN"
  | "OFFLINE"
  | "VALIDATION_ERROR";

export interface AuditMetadata {
  actorId: string;
  reason: string;
  timestamp: string;
  version: number;
}

export class CareerWorkflowError extends Error {
  public readonly code: CareerWorkflowErrorCode;
  public readonly status?: number;
  public readonly currentVersion?: string | number;

  constructor(
    code: CareerWorkflowErrorCode,
    message: string,
    options?: { status?: number; currentVersion?: string | number },
  ) {
    super(message);
    this.name = "CareerWorkflowError";
    this.code = code;
    this.status = options?.status;
    this.currentVersion = options?.currentVersion;
  }
}

export const WORKFLOW_ERROR_MESSAGES: Readonly<Record<CareerWorkflowErrorCode, string>> = {
  STALE_VERSION: "This record was modified by someone else. Refresh to load the latest version.",
  INVALID_TRANSITION: "That action is not allowed from the current state.",
  CONFLICT: "A conflict occurred while saving. Refresh and review the latest state before retrying.",
  FORBIDDEN: "Your role does not have permission to perform this action.",
  OFFLINE: "You appear to be offline. Reconnect before saving changes.",
  VALIDATION_ERROR: "Please fix the highlighted validation errors before continuing.",
};

export function normalizeWorkflowError(error: unknown): CareerWorkflowError {
  if (error instanceof CareerWorkflowError) return error;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return new CareerWorkflowError("OFFLINE", WORKFLOW_ERROR_MESSAGES.OFFLINE);
  }
  if (error instanceof ApiConflictError) {
    const code: CareerWorkflowErrorCode =
      error.code === "STALE_VERSION" ? "STALE_VERSION" : "CONFLICT";
    return new CareerWorkflowError(
      code,
      error.message || WORKFLOW_ERROR_MESSAGES[code],
      { status: error.status, currentVersion: error.currentVersion },
    );
  }
  if (error instanceof ApiClientError) {
    if (error.status === 403) {
      return new CareerWorkflowError("FORBIDDEN", WORKFLOW_ERROR_MESSAGES.FORBIDDEN, {
        status: error.status,
      });
    }
    if (error.status === 409 || error.status === 412) {
      return new CareerWorkflowError(
        "STALE_VERSION",
        error.message || WORKFLOW_ERROR_MESSAGES.STALE_VERSION,
        { status: error.status },
      );
    }
    if (error.code === "INVALID_TRANSITION") {
      return new CareerWorkflowError(
        "INVALID_TRANSITION",
        error.message || WORKFLOW_ERROR_MESSAGES.INVALID_TRANSITION,
        { status: error.status },
      );
    }
    return new CareerWorkflowError("CONFLICT", error.message || "Request failed. Please try again.", {
      status: error.status,
    });
  }
  return new CareerWorkflowError("CONFLICT", "Something went wrong. Please try again.");
}

export function isOfflineNow(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function assertOnline(): void {
  if (isOfflineNow()) {
    throw new CareerWorkflowError("OFFLINE", WORKFLOW_ERROR_MESSAGES.OFFLINE);
  }
}

/** Deny-by-default role allowlist check. */
export function isRoleAllowed(
  actor: CareerActor | null | undefined,
  allowlist: readonly CareerRole[],
): boolean {
  if (!actor || !actor.id || !actor.tenantId || !Array.isArray(actor.roles)) return false;
  if (allowlist.length === 0) return false;
  return actor.roles.some((role) => allowlist.includes(role));
}

/** Strict tenant scoping check. */
export function isSameTenant(
  actor: CareerActor | null | undefined,
  tenantId: string | null | undefined,
): boolean {
  if (!actor?.tenantId || !tenantId) return false;
  return actor.tenantId === tenantId;
}

export function assertAuthorized(
  actor: CareerActor | null | undefined,
  allowlist: readonly CareerRole[],
  tenantId?: string,
): void {
  if (!isRoleAllowed(actor, allowlist)) {
    throw new CareerWorkflowError("FORBIDDEN", WORKFLOW_ERROR_MESSAGES.FORBIDDEN, { status: 403 });
  }
  if (tenantId !== undefined && !isSameTenant(actor, tenantId)) {
    throw new CareerWorkflowError("FORBIDDEN", WORKFLOW_ERROR_MESSAGES.FORBIDDEN, { status: 403 });
  }
}

export function assertExpectedVersion(actualVersion: number, expectedVersion: number): void {
  if (actualVersion !== expectedVersion) {
    throw new CareerWorkflowError(
      "STALE_VERSION",
      WORKFLOW_ERROR_MESSAGES.STALE_VERSION,
      { status: 409, currentVersion: actualVersion },
    );
  }
}

// ---------------------------------------------------------------------------
// Privacy-safe analytics helper
// ---------------------------------------------------------------------------

export interface CareerAnalyticsPayload {
  event: string;
  opaqueId: string;
  tenantScope?: string;
  category?: string;
  outcome?: string;
  count?: number;
}

const FORBIDDEN_ANALYTICS_KEYS = new Set([
  "resume",
  "resumeUrl",
  "resumeText",
  "answers",
  "applicationAnswers",
  "identityEvidence",
  "accommodation",
  "accommodations",
  "accommodationNote",
  "interviewNote",
  "interviewNotes",
  "notes",
  "reasonNote",
  "attendanceEvidence",
  "financialDocument",
  "financialDocuments",
  "email",
  "phone",
  "name",
  "fullName",
  "gender",
  "race",
  "ethnicity",
  "age",
  "disability",
  "religion",
  "nationality",
]);

export type CareerAnalyticsSink = (event: CareerAnalyticsPayload) => void;

const defaultSink: CareerAnalyticsSink = () => {
  // No-op in production until a privacy-reviewed telemetry sink is registered.
};

let activeSink: CareerAnalyticsSink = defaultSink;

export function setCareerAnalyticsSink(sink: CareerAnalyticsSink | null): void {
  activeSink = sink ?? defaultSink;
}

/**
 * Emits only allowlisted opaque IDs, event names, and non-PII enums/counts.
 * Strips any unexpected fields and blocks prohibited PII / protected attributes.
 */
export function sanitizeCareerAnalyticsEvent(
  raw: Record<string, unknown>,
): CareerAnalyticsPayload {
  const sanitized: CareerAnalyticsPayload = {
    event: typeof raw.event === "string" ? raw.event : "unknown",
    opaqueId: typeof raw.opaqueId === "string" ? raw.opaqueId : "",
  };
  if (typeof raw.tenantScope === "string") sanitized.tenantScope = raw.tenantScope;
  if (typeof raw.category === "string") sanitized.category = raw.category;
  if (typeof raw.outcome === "string") sanitized.outcome = raw.outcome;
  if (typeof raw.count === "number" && Number.isFinite(raw.count)) sanitized.count = raw.count;

  for (const key of Object.keys(sanitized)) {
    if (FORBIDDEN_ANALYTICS_KEYS.has(key)) {
      delete (sanitized as unknown as Record<string, unknown>)[key];
    }
  }
  return sanitized;
}

export function emitCareerAnalytics(event: CareerAnalyticsPayload): CareerAnalyticsPayload {
  const safe = sanitizeCareerAnalyticsEvent(event as unknown as Record<string, unknown>);
  activeSink(safe);
  return safe;
}
