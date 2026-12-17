import type { CareerScreenConfig, FormValues } from "../shared/CareerScreen";

export const REJECTION_REASONS = ["document-unreadable", "name-mismatch", "not-eligible", "expired-document"] as const;

export function requireConsent(values: FormValues): string[] {
  return values.consent === true ? [] : ["You must consent before verification can start."];
}

export const config: CareerScreenConfig = {
  resource: "candidate-verifications",
  title: "Identity and eligibility verification",
  description: "We keep the provider reference and outcome, not your documents.",
  viewRoles: ["student", "alumni", "moderator", "administrator"],
  createRoles: ["student", "alumni"],
  createLabel: "Start verification",
  fields: [
    { name: "policy", label: "What should be verified", type: "select", options: ["identity", "work-eligibility"], required: true },
    { name: "consent", label: "I consent to the verification provider checking my identity", type: "checkbox", required: true },
  ],
  validate: requireConsent,
  actions: [
    { id: "withdraw", label: "Withdraw consent", from: ["pending", "verified"], to: "withdrawn", roles: ["student", "alumni"],
      requiresReason: true, guard: (record, actor) => (record.ownerId === actor.id ? null : "Only the owner can withdraw.") },
    { id: "reverify", label: "Re-verify", from: ["rejected", "expired"], to: "pending", roles: ["student", "alumni"],
      guard: (record, actor) => (record.ownerId === actor.id ? null : "Only the owner can re-verify.") },
  ],
  summary: (record) => [
    String(record.policy),
    `Provider reference: ${String(record.providerReference ?? "pending")}`,
    record.rejectionReason ? `Rejected: ${String(record.rejectionReason)}` : `Expires: ${String(record.expiresAt ?? "not set")}`,
  ],
  emptyText: "No verification has been started.",
};
