import type { CareerRecord } from "../shared/workflow";
import type { CareerScreenConfig, FormValues } from "../shared/CareerScreen";

export function validateDomain(values: FormValues): string[] {
  return /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i.test(String(values.domain))
    ? [] : ["Enter a domain such as example.org."];
}

/** An approval past its expiry is not a verification. */
export function isVerified(record: CareerRecord, now: number): boolean {
  return record.state === "verified" && Date.parse(String(record.expiresAt ?? "")) > now;
}

export const config: CareerScreenConfig = {
  resource: "employer-verifications",
  title: "Employer verification",
  description: "Documents go to the verification provider and are never shown here.",
  viewRoles: ["employer", "moderator", "administrator"],
  createRoles: ["employer"],
  createLabel: "Request verification",
  fields: [
    { name: "legalName", label: "Legal name", type: "text", required: true },
    { name: "domain", label: "Organization domain", type: "text", required: true },
    { name: "contactUserIds", label: "Authorized contacts (user ids)", type: "tags", required: true },
  ],
  validate: validateDomain,
  actions: [
    { id: "approve", label: "Approve", from: ["in-review"], to: "verified", roles: ["moderator"],
      guard: (record) => (record.domainConfirmed === true ? null : "Domain control is not confirmed.") },
    { id: "reject", label: "Reject", from: ["in-review"], to: "rejected", roles: ["moderator"], requiresReason: true },
    { id: "suspend", label: "Suspend", from: ["verified"], to: "suspended", roles: ["moderator"], requiresReason: true },
    { id: "reverify", label: "Re-verify", from: ["verified", "rejected", "suspended", "expired"], to: "in-review", roles: ["employer"] },
  ],
  summary: (record) => [String(record.legalName), String(record.domain), `Expires: ${String(record.expiresAt ?? "not set")}`],
  emptyText: "No verification requests yet.",
};
