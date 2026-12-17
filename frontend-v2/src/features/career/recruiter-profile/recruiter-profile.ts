import type { CareerScreenConfig, FormValues } from "../shared/CareerScreen";

export interface Delegation { toUserId: string; from: string; until: string }

export function delegationActive(delegation: Delegation | null | undefined, now: number): boolean {
  return !!delegation && Date.parse(delegation.from) <= now && now < Date.parse(delegation.until);
}

export function validateRecruiter(values: FormValues, actorId: string): string[] {
  const problems: string[] = [];
  if (values.delegateUserId === actorId) problems.push("You cannot delegate to yourself.");
  if (values.delegateUserId && !values.delegateUntil) problems.push("A delegation needs an end date.");
  return problems;
}

export const config: CareerScreenConfig = {
  resource: "recruiter-profiles",
  title: "Recruiter and hiring-manager profiles",
  description: "Only name, role and contact policy are public. Membership is confirmed by the employer.",
  viewRoles: ["recruiter", "hiring-manager", "employer", "administrator"],
  createRoles: ["recruiter", "hiring-manager"],
  createLabel: "Save profile",
  fields: [
    { name: "publicName", label: "Public name", type: "text", required: true },
    { name: "role", label: "Role", type: "select", options: ["recruiter", "hiring-manager"], required: true },
    { name: "hiringScope", label: "Hiring scope (teams, comma separated)", type: "tags", required: true },
    { name: "contactPolicy", label: "Contact policy", type: "textarea", required: true },
    { name: "tenureStart", label: "With the employer since", type: "date", required: true },
    { name: "delegateUserId", label: "Delegate user id", type: "text" },
    { name: "delegateUntil", label: "Delegation ends", type: "date" },
  ],
  validate: (values, actor) => validateRecruiter(values, actor.id),
  actions: [
    { id: "confirm-membership", label: "Confirm membership", from: ["pending"], to: "active", roles: ["employer", "administrator"],
      guard: (record, actor) => (record.ownerId === actor.id ? "You cannot confirm your own membership." : null) },
    { id: "end-membership", label: "End membership", from: ["pending", "active"], to: "ended", roles: ["employer", "administrator"], requiresReason: true },
  ],
  summary: (record) => [String(record.publicName), `${String(record.role)} · ${String(record.contactPolicy)}`],
  emptyText: "No recruiter profiles yet.",
};
