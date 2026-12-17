import type { CareerScreenConfig } from "../shared/CareerScreen";

export interface OutboxEvent {
  eventId: string;
  type: string;
  subjectId: string;
  version: number;
  occurredAt: string;
  attempts: number;
  status: "pending" | "delivered" | "dead-letter";
}

export const MAX_ATTEMPTS = 8;

/** Ids only: the event carries no private payload. */
export function buildEvent(type: string, subjectId: string, version: number, occurredAt: string): OutboxEvent {
  return { eventId: `${type}:${subjectId}:${version}`, type, subjectId, version, occurredAt, attempts: 0, status: "pending" };
}

/** Appending the same change twice is a no-op, so retried writes are replay-safe. */
export function append(outbox: readonly OutboxEvent[], event: OutboxEvent): OutboxEvent[] {
  return outbox.some((e) => e.eventId === event.eventId) ? [...outbox] : [...outbox, event];
}

export function recordAttempt(event: OutboxEvent, delivered: boolean): OutboxEvent {
  if (event.status !== "pending") return event;
  const attempts = event.attempts + 1;
  return { ...event, attempts, status: delivered ? "delivered" : attempts >= MAX_ATTEMPTS ? "dead-letter" : "pending" };
}

export const retryDelayMs = (attempts: number) => Math.min(1000 * 2 ** attempts, 3_600_000);

export const config: CareerScreenConfig = {
  resource: "events",
  title: "Career event outbox",
  description: "Events are delivered after the write succeeds; failures never undo it.",
  viewRoles: ["administrator"],
  actions: [
    { id: "replay", label: "Replay", from: ["dead-letter"], to: "pending", roles: ["administrator"], requiresReason: true },
    { id: "discard", label: "Discard", from: ["dead-letter"], to: "discarded", roles: ["administrator"], requiresReason: true },
  ],
  summary: (record) => [String(record.type), `Subject ${String(record.subjectId)}, attempts ${String(record.attempts ?? 0)}`],
  emptyText: "The outbox is empty.",
};
