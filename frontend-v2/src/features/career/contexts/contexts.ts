import { CAREER_ROLES } from "../shared/workflow";
import type { CareerScreenConfig } from "../shared/CareerScreen";

export interface CareerEntity {
  name: string;
  context: "identity" | "employers" | "opportunities" | "applications" | "offers" | "credentials" | "placements";
  idPrefix: string;
  owner: "candidate" | "employer" | "issuer";
  states: readonly string[];
  invariants: readonly string[];
  /** Entities this one may reference, by id only. */
  references: readonly string[];
}

export const CAREER_ENTITIES: readonly CareerEntity[] = [
  { name: "candidate", context: "identity", idPrefix: "can", owner: "candidate", states: ["draft", "active", "archived"],
    invariants: ["One profile per account and tenant"], references: [] },
  { name: "employer", context: "employers", idPrefix: "emp", owner: "employer", states: ["unverified", "in-review", "verified", "suspended", "closed"],
    invariants: ["Only verified employers publish opportunities"], references: [] },
  { name: "opportunity", context: "opportunities", idPrefix: "opp", owner: "employer", states: ["draft", "in-review", "published", "closed", "archived"],
    invariants: ["Published terms are versioned, never edited in place"], references: ["employer"] },
  { name: "application", context: "applications", idPrefix: "app", owner: "candidate", states: ["draft", "submitted", "in-review", "rejected", "withdrawn", "offered"],
    invariants: ["At most one active application per candidate and opportunity"], references: ["candidate", "opportunity"] },
  { name: "offer", context: "offers", idPrefix: "ofr", owner: "employer", states: ["draft", "extended", "accepted", "declined", "rescinded"],
    invariants: ["Acceptance names the exact terms version"], references: ["application"] },
  { name: "credential", context: "credentials", idPrefix: "crd", owner: "issuer", states: ["issued", "revoked", "expired"],
    invariants: ["Revocation is recorded, never deleted"], references: ["candidate"] },
  { name: "placement", context: "placements", idPrefix: "plc", owner: "employer", states: ["pending", "active", "completed", "terminated"],
    invariants: ["A placement requires an accepted offer"], references: ["offer"] },
];

/** Structural problems in the context map; empty when it is consistent. */
export function contextProblems(entities: readonly CareerEntity[] = CAREER_ENTITIES): string[] {
  const names = new Set(entities.map((e) => e.name));
  const problems: string[] = [];
  if (names.size !== entities.length) problems.push("An entity is defined twice.");
  if (new Set(entities.map((e) => e.idPrefix)).size !== entities.length) problems.push("An id prefix is reused.");
  for (const entity of entities) {
    for (const ref of entity.references) {
      if (!names.has(ref)) problems.push(`${entity.name} references unknown entity ${ref}.`);
    }
  }
  return problems;
}

export const config: CareerScreenConfig = {
  resource: "contexts",
  title: "Career launchpad contexts",
  description: "Who owns each career entity, its states and its invariants.",
  viewRoles: CAREER_ROLES,
  summary: (record) => [String(record.name ?? record.id), String(record.note ?? "")],
  emptyText: "No server-side context overrides are recorded.",
};
