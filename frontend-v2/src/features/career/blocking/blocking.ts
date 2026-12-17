import type { CareerScreenConfig } from "../shared/CareerScreen";

export const RESTRICTED = ["discovery", "outreach", "publishing", "interviewing", "offers", "payment"] as const;
export type RestrictedCapability = (typeof RESTRICTED)[number];

/** Only an active employer may act. Unknown status is treated as blocked. Records stay readable. */
export function employerMay(status: string | null | undefined, capability: RestrictedCapability): boolean {
  return status === "active" && RESTRICTED.includes(capability);
}

export const config: CareerScreenConfig = {
  resource: "employer-standing",
  title: "Employer blocking and suspension",
  description: "Suspension stops new activity everywhere and deletes nothing.",
  viewRoles: ["moderator", "administrator"],
  actions: [
    { id: "suspend", label: "Suspend", from: ["active"], to: "suspended", roles: ["moderator", "administrator"], requiresReason: true },
    { id: "block", label: "Block", from: ["active", "suspended"], to: "blocked", roles: ["administrator"], requiresReason: true },
    { id: "reinstate", label: "Reinstate", from: ["suspended", "blocked"], to: "active", roles: ["administrator"], requiresReason: true },
  ],
  summary: (record) => [
    String(record.name),
    record.state === "active" ? "No restrictions" : `Blocked: ${RESTRICTED.join(", ")}`,
  ],
  emptyText: "No employers to review.",
};
