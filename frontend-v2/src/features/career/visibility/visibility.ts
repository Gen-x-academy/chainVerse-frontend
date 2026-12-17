import type { CareerScreenConfig } from "../shared/CareerScreen";

export const VISIBILITY_FIELDS = ["experience", "education", "skills", "portfolio", "availability", "location", "contact", "seeking"] as const;
export const AUDIENCES = ["only-me", "employers", "members", "public"] as const;

export type VisibilityField = (typeof VISIBILITY_FIELDS)[number];
export type Audience = (typeof AUDIENCES)[number];
export type VisibilitySettings = Partial<Record<VisibilityField, Audience>>;

const REACH: Record<Audience, number> = { "only-me": 0, employers: 1, members: 2, public: 3 };

/** Unset means only the owner. */
export function visibleTo(settings: VisibilitySettings, field: VisibilityField, viewer: Exclude<Audience, "only-me">): boolean {
  return REACH[settings[field] ?? "only-me"] >= REACH[viewer];
}

export const config: CareerScreenConfig = {
  resource: "visibility",
  title: "Profile visibility",
  description: "Choose who sees each part of your profile. Anything you have not set stays private.",
  viewRoles: ["student", "alumni"],
  createRoles: ["student", "alumni"],
  createLabel: "Save visibility",
  fields: VISIBILITY_FIELDS.map((name) => ({ name, label: `Who can see: ${name}`, type: "select" as const, options: AUDIENCES })),
  summary: (record) => VISIBILITY_FIELDS.map((field) => `${field}: ${String(record[field] ?? "only-me")}`),
  emptyText: "Everything is visible only to you.",
};
