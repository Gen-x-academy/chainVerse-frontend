/**
 * Guarded, versioned lifecycle transitions shared by the career screens.
 *
 * Pure and deterministic. The server stays the authority; this mirrors its rules
 * so the UI only offers actions that can succeed and explains why others cannot.
 */

export const CAREER_ROLES = [
  "student",
  "alumni",
  "career-coach",
  "recruiter",
  "hiring-manager",
  "interviewer",
  "employer",
  "moderator",
  "finance",
  "administrator",
] as const;

export type CareerRole = (typeof CAREER_ROLES)[number];

export interface CareerActor {
  id: string;
  tenantId: string;
  roles: readonly CareerRole[];
}

export interface HistoryEntry {
  requestId: string;
  actorId: string;
  action: string;
  reason: string;
  at: string;
  version: number;
}

export interface CareerRecord {
  id: string;
  tenantId: string;
  ownerId?: string;
  state: string;
  version: number;
  history?: HistoryEntry[];
  [field: string]: unknown;
}

export interface CareerAction {
  id: string;
  label: string;
  from: readonly string[];
  to: string;
  roles: readonly CareerRole[];
  requiresReason?: boolean;
  /** Returns a message when the record itself blocks the action. */
  guard?: (record: CareerRecord, actor: CareerActor) => string | null;
}

export type CareerErrorCode =
  | "FORBIDDEN"
  | "WRONG_TENANT"
  | "STALE_VERSION"
  | "INVALID_TRANSITION"
  | "REASON_REQUIRED"
  | "BLOCKED";

export type ApplyResult =
  | { ok: true; record: CareerRecord; replayed: boolean }
  | { ok: false; code: CareerErrorCode; message: string };

export function hasRole(actor: CareerActor | null | undefined, roles: readonly CareerRole[]): boolean {
  if (!actor || !actor.id || !actor.tenantId) return false;
  return actor.roles.some((role) => roles.includes(role));
}

/** Why `actor` cannot run `action` on `record`, or `null` when they can. */
export function blockedReason(
  record: CareerRecord,
  action: CareerAction,
  actor: CareerActor,
): { code: CareerErrorCode; message: string } | null {
  if (record.tenantId !== actor.tenantId) {
    return { code: "WRONG_TENANT", message: "This record belongs to another organization." };
  }
  if (!hasRole(actor, action.roles)) {
    return { code: "FORBIDDEN", message: "Your role does not allow this action." };
  }
  if (!action.from.includes(record.state)) {
    return { code: "INVALID_TRANSITION", message: `"${action.label}" is not allowed while ${record.state}.` };
  }
  const guarded = action.guard?.(record, actor);
  return guarded ? { code: "BLOCKED", message: guarded } : null;
}

export function applyAction(
  record: CareerRecord,
  action: CareerAction,
  command: { requestId: string; actor: CareerActor; expectedVersion: number; reason?: string; now: string },
): ApplyResult {
  const history = record.history ?? [];
  if (record.tenantId !== command.actor.tenantId) {
    return { ok: false, code: "WRONG_TENANT", message: "This record belongs to another organization." };
  }
  if (history.some((entry) => entry.requestId === command.requestId)) {
    return { ok: true, record, replayed: true };
  }
  if (command.expectedVersion !== record.version) {
    return { ok: false, code: "STALE_VERSION", message: "The record changed. Reload it and try again." };
  }
  const blocked = blockedReason(record, action, command.actor);
  if (blocked) return { ok: false, ...blocked };
  const reason = command.reason?.trim() ?? "";
  if (action.requiresReason && !reason) {
    return { ok: false, code: "REASON_REQUIRED", message: "Give a reason for this change." };
  }
  const version = record.version + 1;
  return {
    ok: true,
    replayed: false,
    record: {
      ...record,
      state: action.to,
      version,
      history: [
        ...history,
        { requestId: command.requestId, actorId: command.actor.id, action: action.id, reason, at: command.now, version },
      ],
    },
  };
}
