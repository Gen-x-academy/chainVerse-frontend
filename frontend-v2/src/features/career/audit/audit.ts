import type { CareerScreenConfig } from "../shared/CareerScreen";

export interface AuditContext {
  actorId: string;
  tenantId: string;
  requestId: string;
  causationId: string;
  correlationId: string;
  source: "api" | "job" | "event" | "callback";
}

export type AuditOutcome = "succeeded" | "rejected" | "failed";

/** A follow-on step keeps the correlation id and names its parent as cause. */
export function childContext(parent: AuditContext, requestId: string, source: AuditContext["source"]): AuditContext {
  return { ...parent, requestId, source, causationId: parent.requestId };
}

export function contextHeaders(context: AuditContext): Record<string, string> {
  return {
    "X-Request-Id": context.requestId,
    "X-Causation-Id": context.causationId,
    "X-Correlation-Id": context.correlationId,
    "X-Source": context.source,
  };
}

/** Allow-list: anything not named here (such as a payload) is dropped. */
export function auditEntry(context: AuditContext, action: string, outcome: AuditOutcome, at: string) {
  const { actorId, tenantId, requestId, causationId, correlationId, source } = context;
  return { actorId, tenantId, requestId, causationId, correlationId, source, action, outcome, at };
}

export const config: CareerScreenConfig = {
  resource: "audit",
  title: "Career audit trail",
  description: "Who did what, from where, and what caused it. Payloads are never stored.",
  viewRoles: ["administrator", "moderator"],
  summary: (record) => [
    `${String(record.action)} (${String(record.outcome)})`,
    `Actor ${String(record.actorId)} via ${String(record.source)}`,
    `Correlation ${String(record.correlationId)}, caused by ${String(record.causationId)}`,
  ],
  emptyText: "No audited actions yet.",
};
