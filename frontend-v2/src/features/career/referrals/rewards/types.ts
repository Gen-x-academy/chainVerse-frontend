import type { CareerActor, CareerRole } from "@/src/features/career/shared/workflow";
import { isRoleAllowed, isSameTenant } from "@/src/features/career/shared/career-guards";

export const REWARD_STATUSES = [
  "pending",
  "reserved",
  "releasable",
  "released",
  "refunded",
  "frozen",
] as const;
export type RewardStatus = (typeof REWARD_STATUSES)[number];

export const REWARD_STATUS_LABELS: Readonly<Record<RewardStatus, string>> = {
  pending: "Pending conditions",
  reserved: "Reserved",
  releasable: "Ready to release",
  released: "Released",
  refunded: "Refunded",
  frozen: "Frozen during dispute",
};

export const REWARD_ACTION_IDS = ["reserve", "release", "refund"] as const;
export type RewardActionId = (typeof REWARD_ACTION_IDS)[number];

export const REWARD_ACTION_LABELS: Readonly<Record<RewardActionId, string>> = {
  reserve: "Reserve reward",
  release: "Release reward",
  refund: "Refund reward",
};

export const DISPUTE_STATES = ["none", "eligible", "resolved"] as const;
export type DisputeState = (typeof DISPUTE_STATES)[number];

export const SETTLEMENT_ROLES: readonly CareerRole[] = ["finance", "administrator"];

export interface RewardConditions {
  placementVerified: boolean;
  retentionDaysRequired: number;
  retentionDaysCompleted: number;
  verifiedAt: string | null;
}

export interface RewardDispute {
  state: DisputeState;
  note: string | null;
}

export interface ReferralRewardRecord {
  id: string;
  tenantId: string;
  referralId: string;
  programId: string;
  programVersion: number;
  opportunityVersion: number;
  asset: string;
  /** Gross reward in integer minor units. */
  amountMinor: number;
  feeBps: number;
  /** Total funded value for this obligation pool in minor units. */
  fundedMinor: number;
  reservedMinor: number;
  releasedMinor: number;
  refundedMinor: number;
  payer: string;
  recipient: string;
  status: RewardStatus;
  conditions: RewardConditions;
  challengeWindowEndsAt: string;
  dispute: RewardDispute;
  version: number;
  processedRequestIds: string[];
  updatedAt: string;
}

export type RewardErrorCode =
  | "FORBIDDEN"
  | "WRONG_TENANT"
  | "STALE_VERSION"
  | "INVALID_TRANSITION"
  | "CONDITIONS_NOT_MET"
  | "CHALLENGE_WINDOW_OPEN"
  | "DISPUTE_FROZEN"
  | "INSUFFICIENT_FUNDS";

export const REWARD_ERROR_MESSAGES: Readonly<Record<RewardErrorCode, string>> = {
  FORBIDDEN: "Your role cannot settle referral rewards.",
  WRONG_TENANT: "This reward belongs to another organization.",
  STALE_VERSION: "This reward changed. Refresh and review the latest state.",
  INVALID_TRANSITION: "That action is not allowed from the current reward state.",
  CONDITIONS_NOT_MET: "Placement and retention conditions have not passed yet.",
  CHALLENGE_WINDOW_OPEN: "The challenge window has not closed yet.",
  DISPUTE_FROZEN: "Settlement is frozen while an eligible dispute is open.",
  INSUFFICIENT_FUNDS: "There is not enough funded value to settle this reward.",
};

export interface RewardBreakdown {
  grossMinor: number;
  feeMinor: number;
  netMinor: number;
  availableFundedMinor: number;
  payableMinor: number;
  capApplied: boolean;
  solvent: boolean;
}

/** Deterministic round-half-up integer division; safe for non-negative values. */
export function roundHalfUpDiv(numerator: number, denominator: number): number {
  if (numerator <= 0 || denominator <= 0) return 0;
  return Math.floor((numerator + Math.floor(denominator / 2)) / denominator);
}

export function computeRewardBreakdown(
  record: Pick<
    ReferralRewardRecord,
    "amountMinor" | "feeBps" | "fundedMinor" | "releasedMinor" | "refundedMinor"
  >,
): RewardBreakdown {
  const grossMinor = Math.max(0, Math.trunc(record.amountMinor));
  const feeMinor = roundHalfUpDiv(grossMinor * Math.max(0, record.feeBps), 10000);
  const netMinor = Math.max(0, grossMinor - feeMinor);
  const availableFundedMinor = Math.max(
    0,
    record.fundedMinor - record.releasedMinor - record.refundedMinor,
  );
  const payableMinor = Math.min(netMinor, availableFundedMinor);
  return {
    grossMinor,
    feeMinor,
    netMinor,
    availableFundedMinor,
    payableMinor,
    capApplied: payableMinor < netMinor,
    solvent: availableFundedMinor >= netMinor,
  };
}

export function areRewardConditionsMet(
  record: Pick<ReferralRewardRecord, "conditions">,
): boolean {
  const { placementVerified, retentionDaysRequired, retentionDaysCompleted } = record.conditions;
  return (
    placementVerified &&
    Number.isFinite(retentionDaysRequired) &&
    Number.isFinite(retentionDaysCompleted) &&
    retentionDaysCompleted >= retentionDaysRequired
  );
}

export function isChallengeWindowOpen(
  record: Pick<ReferralRewardRecord, "challengeWindowEndsAt">,
  nowIso: string = new Date().toISOString(),
): boolean {
  const ends = Date.parse(record.challengeWindowEndsAt);
  if (Number.isNaN(ends)) return true;
  return Date.parse(nowIso) < ends;
}

export function isDisputeFrozen(record: Pick<ReferralRewardRecord, "dispute" | "status">): boolean {
  return record.dispute.state === "eligible" || record.status === "frozen";
}

/** Returns the stable error code that blocks `action`, or null when allowed. */
export function getRewardActionBlockReason(
  record: ReferralRewardRecord,
  action: RewardActionId,
  actor: CareerActor | null | undefined,
  nowIso: string = new Date().toISOString(),
): RewardErrorCode | null {
  if (!isRoleAllowed(actor, SETTLEMENT_ROLES) || !isSameTenant(actor, record.tenantId)) {
    return "FORBIDDEN";
  }
  if (isDisputeFrozen(record)) return "DISPUTE_FROZEN";
  if (record.status === "released" || record.status === "refunded") {
    return "INVALID_TRANSITION";
  }

  if (action === "reserve") {
    if (record.status !== "pending") return "INVALID_TRANSITION";
    if (!areRewardConditionsMet(record)) return "CONDITIONS_NOT_MET";
    const breakdown = computeRewardBreakdown(record);
    if (breakdown.payableMinor <= 0) return "INSUFFICIENT_FUNDS";
    return null;
  }

  if (action === "release") {
    if (record.status !== "reserved") return "INVALID_TRANSITION";
    if (!areRewardConditionsMet(record)) return "CONDITIONS_NOT_MET";
    if (isChallengeWindowOpen(record, nowIso)) return "CHALLENGE_WINDOW_OPEN";
    const breakdown = computeRewardBreakdown(record);
    const releasable = Math.min(record.reservedMinor, breakdown.availableFundedMinor);
    if (releasable <= 0) return "INSUFFICIENT_FUNDS";
    return null;
  }

  // refund
  if (record.status !== "reserved" && record.status !== "releasable") {
    return "INVALID_TRANSITION";
  }
  if (record.reservedMinor <= 0) return "INSUFFICIENT_FUNDS";
  return null;
}

export interface RewardCommand {
  requestId: string;
  actor: CareerActor;
  expectedVersion: number;
  timestamp: string;
}

export type RewardActionResult =
  | { ok: true; record: ReferralRewardRecord; replayed: boolean }
  | { ok: false; code: RewardErrorCode; message: string };

/**
 * Pure, replay-safe settlement reducer. Retries with the same requestId return
 * the same record without duplicating any money movement or event.
 */
export function applyRewardAction(
  record: ReferralRewardRecord,
  action: RewardActionId,
  command: RewardCommand,
): RewardActionResult {
  if (!isRoleAllowed(command.actor, SETTLEMENT_ROLES)) {
    return { ok: false, code: "FORBIDDEN", message: REWARD_ERROR_MESSAGES.FORBIDDEN };
  }
  if (command.actor.tenantId !== record.tenantId) {
    return { ok: false, code: "WRONG_TENANT", message: REWARD_ERROR_MESSAGES.WRONG_TENANT };
  }
  if (record.processedRequestIds.includes(command.requestId)) {
    return { ok: true, record, replayed: true };
  }
  if (command.expectedVersion !== record.version) {
    return { ok: false, code: "STALE_VERSION", message: REWARD_ERROR_MESSAGES.STALE_VERSION };
  }
  const blocked = getRewardActionBlockReason(record, action, command.actor, command.timestamp);
  if (blocked) {
    return { ok: false, code: blocked, message: REWARD_ERROR_MESSAGES[blocked] };
  }

  const breakdown = computeRewardBreakdown(record);
  const nextVersion = record.version + 1;
  const base = {
    ...record,
    version: nextVersion,
    updatedAt: command.timestamp,
    processedRequestIds: [...record.processedRequestIds, command.requestId],
  };

  if (action === "reserve") {
    const reserved = breakdown.payableMinor;
    return {
      ok: true,
      replayed: false,
      record: {
        ...base,
        status: "reserved",
        reservedMinor: reserved,
      },
    };
  }

  if (action === "release") {
    const payout = Math.min(record.reservedMinor, breakdown.availableFundedMinor);
    const releasedTotal = record.releasedMinor + payout;
    const stillReserved = record.reservedMinor - payout;
    return {
      ok: true,
      replayed: false,
      record: {
        ...base,
        status: stillReserved > 0 ? "reserved" : "released",
        reservedMinor: stillReserved,
        releasedMinor: releasedTotal,
      },
    };
  }

  const refund = record.reservedMinor;
  return {
    ok: true,
    replayed: false,
    record: {
      ...base,
      status: "refunded",
      reservedMinor: 0,
      refundedMinor: record.refundedMinor + refund,
    },
  };
}
