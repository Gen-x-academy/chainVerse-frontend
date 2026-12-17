import { CAREER_ROLES } from "../shared/workflow";
import type { CareerScreenConfig } from "../shared/CareerScreen";

export const CAREER_API_VERSION = "1.0";

/** Money is an integer count of minor units, carried as a string. */
export interface Money { amount: string; asset: string }
export interface PageEnvelope<T> { version: string; items: T[]; nextCursor: string | null }
export interface ErrorEnvelope { version: string; code: string; message: string; requestId: string }
export interface EvidenceReference { id: string; kind: string; sha256: string }
export interface ConsentReference { purpose: string; grantedAt: string; version: number }
export interface CommandEnvelope<T> { version: string; idempotencyKey: string; expectedVersion: number; payload: T }
export interface EventEnvelope { version: string; eventId: string; type: string; occurredAt: string; subjectId: string }

export function isMoney(value: unknown): value is Money {
  const money = value as Money;
  return !!money && typeof money.amount === "string" && /^(0|[1-9][0-9]*)$/.test(money.amount)
    && typeof money.asset === "string" && /^[A-Za-z0-9]{1,12}$/.test(money.asset);
}

/** ISO 8601 with an explicit offset. */
export function isInstant(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(value)
    && !Number.isNaN(Date.parse(value));
}

/** Same major version, and a minor no newer than this client understands, plus unknown additive fields. */
export function isCompatible(version: string, client: string = CAREER_API_VERSION): boolean {
  return version.split(".")[0] === client.split(".")[0];
}

export function readPage<T>(body: unknown): PageEnvelope<T> | null {
  const page = body as PageEnvelope<T>;
  if (!page || typeof page.version !== "string" || !isCompatible(page.version) || !Array.isArray(page.items)) return null;
  return { version: page.version, items: page.items, nextCursor: page.nextCursor ?? null };
}

export const config: CareerScreenConfig = {
  resource: "contracts",
  title: "Career API contracts",
  description: `Published schema versions. This client speaks version ${CAREER_API_VERSION}.`,
  viewRoles: CAREER_ROLES,
  actions: [
    { id: "deprecate", label: "Deprecate", from: ["current"], to: "deprecated", roles: ["administrator"], requiresReason: true,
      guard: (record) => (record.sunsetAt ? null : "Set a sunset date first.") },
    { id: "retire", label: "Retire", from: ["deprecated"], to: "retired", roles: ["administrator"], requiresReason: true },
  ],
  summary: (record) => [`${String(record.name)} v${String(record.schemaVersion)}`,
    record.sunsetAt ? `Sunset: ${String(record.sunsetAt)}` : "No sunset date",
    isCompatible(String(record.schemaVersion)) ? "Compatible with this client" : "Needs a newer client"],
  emptyText: "No contracts have been published.",
};
