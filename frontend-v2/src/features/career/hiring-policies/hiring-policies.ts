import type { CareerRecord } from "../shared/workflow";
import type { CareerScreenConfig } from "../shared/CareerScreen";

export const POLICY_TYPES = [
  "equal-opportunity", "privacy", "candidate-communication", "interview", "assessment", "retention", "compensation", "dispute",
] as const;

/** The published version in force at `now`; drafts and future versions do not apply. */
export function policyInForce(records: readonly CareerRecord[], type: string, now: number): CareerRecord | null {
  return records
    .filter((r) => r.policyType === type && r.state === "published" && Date.parse(String(r.effectiveFrom)) <= now)
    .sort((a, b) => Date.parse(String(b.effectiveFrom)) - Date.parse(String(a.effectiveFrom)))[0] ?? null;
}

export const config: CareerScreenConfig = {
  resource: "hiring-policies",
  title: "Hiring policies",
  description: "Published versions are never edited. Draft a new one instead.",
  viewRoles: ["employer", "administrator", "recruiter", "hiring-manager"],
  createRoles: ["employer", "administrator"],
  createLabel: "Draft version",
  fields: [
    { name: "policyType", label: "Policy", type: "select", options: POLICY_TYPES, required: true },
    { name: "body", label: "Policy text", type: "textarea", required: true },
    { name: "effectiveFrom", label: "Effective from", type: "date", required: true },
  ],
  actions: [
    { id: "publish", label: "Publish", from: ["draft"], to: "published", roles: ["employer", "administrator"], requiresReason: true },
    { id: "retire", label: "Retire", from: ["published"], to: "retired", roles: ["employer", "administrator"], requiresReason: true },
  ],
  summary: (record) => [String(record.policyType), `Effective ${String(record.effectiveFrom)}`, String(record.body)],
  emptyText: "No policies have been drafted.",
};
