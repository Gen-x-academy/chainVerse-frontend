import { CAREER_ROLES, type CareerActor, type CareerRole } from "../shared/workflow";
import type { CareerScreenConfig } from "../shared/CareerScreen";

export const CAREER_PERMISSIONS = [
  "profile:edit-own", "opportunity:view", "opportunity:manage", "application:submit", "application:review",
  "interview:conduct", "offer:manage", "coaching:manage", "case:moderate", "payment:manage", "access:manage",
] as const;

export type CareerPermission = (typeof CAREER_PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Readonly<Record<CareerRole, readonly CareerPermission[]>> = {
  student: ["profile:edit-own", "opportunity:view", "application:submit"],
  alumni: ["profile:edit-own", "opportunity:view", "application:submit"],
  "career-coach": ["opportunity:view", "coaching:manage"],
  recruiter: ["opportunity:view", "opportunity:manage", "application:review"],
  "hiring-manager": ["opportunity:view", "application:review", "offer:manage"],
  interviewer: ["opportunity:view", "interview:conduct"],
  employer: ["opportunity:view", "opportunity:manage", "offer:manage"],
  moderator: ["opportunity:view", "case:moderate"],
  finance: ["payment:manage"],
  administrator: ["opportunity:view", "case:moderate", "access:manage"],
};

/** Deny by default: unknown roles, missing tenants and other tenants get nothing. */
export function can(actor: CareerActor | null | undefined, permission: CareerPermission, tenantId: string): boolean {
  if (!actor?.id || !actor.tenantId || actor.tenantId !== tenantId) return false;
  return actor.roles.some((role) => ROLE_PERMISSIONS[role]?.includes(permission));
}

export const config: CareerScreenConfig = {
  resource: "role-grants",
  title: "Career roles and permissions",
  description: "Grant and revoke career roles. Each role gets only the actions listed below.",
  viewRoles: ["administrator"],
  createRoles: ["administrator"],
  createLabel: "Grant role",
  fields: [
    { name: "userId", label: "User id", type: "text", required: true },
    { name: "role", label: "Role", type: "select", options: CAREER_ROLES, required: true },
  ],
  validate: (values, actor) => (values.userId === actor.id ? ["You cannot grant a role to yourself."] : []),
  actions: [
    { id: "revoke", label: "Revoke", from: ["active"], to: "revoked", roles: ["administrator"], requiresReason: true,
      guard: (record, actor) => (record.ownerId === actor.id ? "You cannot revoke your own role." : null) },
  ],
  summary: (record) => [`${String(record.userId)}: ${String(record.role)}`],
  emptyText: "No roles have been granted.",
};
