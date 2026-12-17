import { CAREER_ROLES, type CareerAction, type CareerRole } from "../shared/workflow";
import type { CareerScreenConfig } from "../shared/CareerScreen";

export type LifecycleKind =
  | "employer-verification" | "opportunity" | "application" | "interview" | "offer" | "placement" | "dispute";

type Edge = [id: string, from: string, to: string, roles: CareerRole[]];

export const LIFECYCLES: Readonly<Record<LifecycleKind, readonly Edge[]>> = {
  "employer-verification": [
    ["request-review", "unverified", "in-review", ["employer"]],
    ["verify", "in-review", "verified", ["moderator"]],
    ["reject", "in-review", "unverified", ["moderator"]],
    ["suspend", "verified", "suspended", ["moderator"]],
  ],
  opportunity: [
    ["submit", "draft", "in-review", ["recruiter", "employer"]],
    ["publish", "in-review", "published", ["moderator", "employer"]],
    ["close", "published", "closed", ["recruiter", "employer"]],
  ],
  application: [
    ["submit", "draft", "submitted", ["student", "alumni"]],
    ["start-review", "submitted", "in-review", ["recruiter", "hiring-manager"]],
    ["reject", "in-review", "rejected", ["hiring-manager"]],
    ["offer", "in-review", "offered", ["hiring-manager"]],
    ["withdraw", "submitted", "withdrawn", ["student", "alumni"]],
    ["withdraw-review", "in-review", "withdrawn", ["student", "alumni"]],
  ],
  interview: [
    ["schedule", "requested", "scheduled", ["recruiter"]],
    ["complete", "scheduled", "completed", ["interviewer"]],
    ["cancel", "scheduled", "cancelled", ["recruiter", "interviewer"]],
  ],
  offer: [
    ["extend", "draft", "extended", ["hiring-manager", "employer"]],
    ["accept", "extended", "accepted", ["student", "alumni"]],
    ["decline", "extended", "declined", ["student", "alumni"]],
    ["rescind", "extended", "rescinded", ["employer"]],
  ],
  placement: [
    ["start", "pending", "active", ["employer"]],
    ["complete", "active", "completed", ["employer"]],
    ["terminate", "active", "terminated", ["employer"]],
  ],
  dispute: [
    ["investigate", "open", "investigating", ["moderator"]],
    ["resolve", "investigating", "resolved", ["moderator"]],
    ["escalate", "investigating", "escalated", ["moderator"]],
    ["resolve-escalated", "escalated", "resolved", ["administrator"]],
  ],
};

const TERMINAL = ["closed", "rejected", "withdrawn", "cancelled", "completed", "declined", "rescinded", "terminated", "resolved"];

const label = (id: string) => id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, " ");

export function actionsFor(kind: LifecycleKind): CareerAction[] {
  return LIFECYCLES[kind].map(([id, from, to, roles]) => ({
    id, label: label(id), from: [from], to, roles, requiresReason: true,
    guard: (record) => (record.kind === kind ? null : "Not part of this lifecycle."),
  }));
}

const archive: CareerAction = {
  id: "archive", label: "Archive", from: TERMINAL, to: "archived", roles: ["administrator"], requiresReason: true,
};

export const config: CareerScreenConfig = {
  resource: "lifecycles",
  title: "Career lifecycles",
  description: "Move records only along documented transitions. Every change needs a reason.",
  viewRoles: CAREER_ROLES,
  actions: [...(Object.keys(LIFECYCLES) as LifecycleKind[]).flatMap(actionsFor), archive],
  summary: (record) => [`${String(record.kind)} ${record.id}`],
  emptyText: "No lifecycle records are waiting.",
};
