import { CAREER_ROLES } from "../shared/workflow";
import type { CareerScreenConfig } from "../shared/CareerScreen";

export const PROFICIENCY = ["beginner", "intermediate", "advanced", "expert"] as const;

export interface Skill {
  /** Stable search identifier; never reused or renamed. */
  id: string;
  name: string;
  parentId?: string | null;
  aliases: string[];
  deprecatedBy?: string | null;
  evidenceRequired?: boolean;
}

/** Follows deprecations to the current skill; `null` if unknown or circular. */
export function resolveSkill(skills: readonly Skill[], term: string): Skill | null {
  const wanted = term.trim().toLowerCase();
  let skill = skills.find((s) => s.id === wanted || s.name.toLowerCase() === wanted || s.aliases.some((a) => a.toLowerCase() === wanted));
  const seen = new Set<string>();
  while (skill?.deprecatedBy) {
    if (seen.has(skill.id)) return null;
    seen.add(skill.id);
    const nextId: string = skill.deprecatedBy;
    skill = skills.find((s) => s.id === nextId);
  }
  return skill ?? null;
}

export function createsCycle(skills: readonly Skill[], id: string, parentId: string): boolean {
  const seen = new Set<string>();
  let current: string | null | undefined = parentId;
  while (current) {
    if (current === id || seen.has(current)) return true;
    seen.add(current);
    current = skills.find((s) => s.id === current)?.parentId;
  }
  return false;
}

export const config: CareerScreenConfig = {
  resource: "skills",
  title: "Career skills taxonomy",
  description: "Skills keep their identifier for life; deprecated terms point to a replacement.",
  viewRoles: CAREER_ROLES,
  createRoles: ["administrator", "moderator"],
  createLabel: "Add skill",
  fields: [
    { name: "name", label: "Skill name", type: "text", required: true },
    { name: "parentId", label: "Parent skill id", type: "text" },
    { name: "aliases", label: "Aliases (comma separated)", type: "tags" },
    { name: "proficiency", label: "Minimum proficiency", type: "select", options: PROFICIENCY },
    { name: "evidenceRequired", label: "Evidence required", type: "checkbox" },
  ],
  actions: [
    { id: "deprecate", label: "Deprecate", from: ["active"], to: "deprecated", roles: ["administrator", "moderator"], requiresReason: true,
      guard: (record) => (record.deprecatedBy ? null : "Choose a replacement skill first.") },
  ],
  summary: (record) => [String(record.name), `Id ${record.id}${record.parentId ? `, under ${String(record.parentId)}` : ""}`],
  emptyText: "The taxonomy is empty.",
};
