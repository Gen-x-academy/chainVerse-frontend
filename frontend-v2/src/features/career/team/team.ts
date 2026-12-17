import type { CareerRecord } from "../shared/workflow";
import type { CareerScreenConfig, FormValues } from "../shared/CareerScreen";

export const TEAM_ROLES = ["recruiter", "hiring-manager", "interviewer", "finance", "administrator"] as const;
export const SCOPES = ["opportunities", "applications", "interviews", "offers", "payments"] as const;

export const isExpired = (record: CareerRecord, now: number) => Date.parse(String(record.expiresAt ?? "")) <= now;

export function validateInvite(values: FormValues): string[] {
  const problems: string[] = [];
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(values.email))) problems.push("Enter a valid email address.");
  const unknown = (values.scopes as string[]).filter((s) => !(SCOPES as readonly string[]).includes(s));
  if (unknown.length) problems.push(`Unknown scopes: ${unknown.join(", ")}.`);
  return problems;
}

export const config: CareerScreenConfig = {
  resource: "team-invitations",
  title: "Employer team",
  description: "Invitations expire. Give each person only the scopes they need.",
  viewRoles: ["employer", "administrator", "recruiter", "hiring-manager", "interviewer", "finance"],
  createRoles: ["employer", "administrator"],
  createLabel: "Send invitation",
  fields: [
    { name: "email", label: "Email", type: "text", required: true },
    { name: "role", label: "Role", type: "select", options: TEAM_ROLES, required: true },
    { name: "scopes", label: `Scopes (${SCOPES.join(", ")})`, type: "tags", required: true },
    { name: "expiresAt", label: "Invitation expires", type: "date", required: true },
  ],
  validate: validateInvite,
  actions: [
    { id: "accept", label: "Accept", from: ["invited"], to: "active",
      roles: ["recruiter", "hiring-manager", "interviewer", "finance", "administrator"],
      guard: (record, actor) =>
        record.ownerId !== actor.id ? "Only the invited person can accept."
          : isExpired(record, Date.now()) ? "This invitation expired." : null },
    { id: "revoke", label: "Revoke", from: ["invited", "active"], to: "revoked", roles: ["employer", "administrator"], requiresReason: true,
      guard: (record, actor) => (record.ownerId === actor.id ? "You cannot revoke yourself." : null) },
  ],
  summary: (record) => [String(record.email), `${String(record.role)}, expires ${String(record.expiresAt)}`],
  emptyText: "No invitations yet.",
};
