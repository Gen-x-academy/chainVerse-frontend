import { CAREER_ROLES, type CareerActor, type CareerRole } from "../shared/workflow";
import type { CareerScreenConfig } from "../shared/CareerScreen";

export const SWITCHABLE: readonly CareerRole[] = ["student", "alumni", "career-coach", "recruiter", "interviewer"];

/** The result holds exactly one role, so permissions never mix across contexts. */
export function switchContext(actor: CareerActor, role: CareerRole): CareerActor | null {
  if (!SWITCHABLE.includes(role) || !actor.roles.includes(role)) return null;
  return { ...actor, roles: [role] };
}

export const config: CareerScreenConfig = {
  resource: "contexts/mine",
  title: "Switch career role",
  description: "You act in one approved role at a time.",
  viewRoles: CAREER_ROLES,
  actions: [
    { id: "activate", label: "Switch to this role", from: ["approved"], to: "active", roles: CAREER_ROLES,
      guard: (record, actor) => (record.ownerId === actor.id ? null : "This context belongs to someone else.") },
  ],
  summary: (record) => [String(record.role), record.state === "active" ? "You are acting in this role" : "Approved"],
  emptyText: "You have no additional roles to switch to.",
};
