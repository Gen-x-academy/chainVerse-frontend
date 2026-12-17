import type { CareerRecord } from "../shared/workflow";
import type { CareerScreenConfig } from "../shared/CareerScreen";

const present = (value: unknown) => (Array.isArray(value) ? value.length > 0 : Boolean(value));

/** Every indicator lists its inputs. Nothing else is read, so no hidden ranking. */
export const INDICATORS = [
  { id: "completion", fields: ["headline", "biography", "skills", "experience", "education"] },
  { id: "verification", fields: ["identityVerified"] },
  { id: "portfolio", fields: ["portfolioItems"] },
  { id: "availability", fields: ["availableFrom", "workPreference"] },
  { id: "job-search", fields: ["goals", "seeking"] },
] as const;

export function readiness(profile: Record<string, unknown>) {
  return INDICATORS.map((indicator) => {
    const missing = indicator.fields.filter((field) => !present(profile[field]));
    const done = indicator.fields.length - missing.length;
    return { id: indicator.id, percent: Math.round((done / indicator.fields.length) * 100), missing };
  });
}

export const config: CareerScreenConfig = {
  resource: "candidate-profiles",
  title: "Profile readiness",
  description: "What is complete and what is missing. These numbers are never used to rank you.",
  viewRoles: ["student", "alumni"],
  summary: (record: CareerRecord) => [
    String(record.headline ?? "Your profile"),
    ...readiness(record).map((r) => `${r.id}: ${r.percent}%${r.missing.length ? ` (add ${r.missing.join(", ")})` : ""}`),
  ],
  emptyText: "Create a profile to see readiness.",
};
