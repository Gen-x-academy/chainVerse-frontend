import { CAREER_ROLES } from "../shared/workflow";
import type { CareerScreenConfig } from "../shared/CareerScreen";

export const BADGE_TYPES = ["domain", "identity", "payment", "response", "policy"] as const;

export interface Badge { type: string; issuer: string; issuedAt: string; expiresAt: string; revoked?: boolean }

export type BadgeStatus = "verified" | "expiring" | "expired" | "revoked";

const SOON_MS = 30 * 86_400_000;

export function badgeStatus(badge: Badge, now: number): BadgeStatus {
  if (badge.revoked) return "revoked";
  const expires = Date.parse(badge.expiresAt);
  if (!(expires > now)) return "expired";
  return expires - now <= SOON_MS ? "expiring" : "verified";
}

export const config: CareerScreenConfig = {
  resource: "employer-badges",
  title: "Employer verification badges",
  description: "Each badge says what was checked, who issued it and when it ends.",
  viewRoles: CAREER_ROLES,
  summary: (record) => [
    `${String(record.badgeType)}: ${badgeStatus(record as unknown as Badge, Date.now())}`,
    `Issued by ${String(record.issuer)}`,
    `Expires ${String(record.expiresAt)}`,
  ],
  emptyText: "This employer has no badges.",
};
