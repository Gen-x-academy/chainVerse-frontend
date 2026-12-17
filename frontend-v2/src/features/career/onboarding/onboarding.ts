import type { CareerRecord } from "../shared/workflow";
import type { CareerScreenConfig } from "../shared/CareerScreen";

export const ONBOARDING_STEPS = ["organization", "verification", "policy-acceptance", "team-invitations", "first-opportunity"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/** The first unfinished step; steps cannot be skipped. */
export function nextStep(completed: readonly string[]): OnboardingStep | null {
  return ONBOARDING_STEPS.find((step) => !completed.includes(step)) ?? null;
}

export function canComplete(completed: readonly string[], step: OnboardingStep): boolean {
  return nextStep(completed) === step;
}

const completedOf = (record: CareerRecord) => (Array.isArray(record.completed) ? (record.completed as string[]) : []);

export const config: CareerScreenConfig = {
  resource: "onboarding",
  title: "Employer workspace onboarding",
  description: "Finish each step in order before publishing your first opportunity.",
  viewRoles: ["employer", "administrator"],
  createRoles: ["employer"],
  createLabel: "Start workspace",
  fields: [
    { name: "organizationName", label: "Organization name", type: "text", required: true },
    { name: "representativeTitle", label: "Your title", type: "text", required: true },
    { name: "authorized", label: "I am authorized to represent this organization", type: "checkbox", required: true },
  ],
  actions: ONBOARDING_STEPS.map((step) => ({
    id: `complete-${step}`,
    label: `Complete ${step}`,
    from: ["in-progress"],
    to: step === "first-opportunity" ? "complete" : "in-progress",
    roles: ["employer" as const],
    guard: (record: CareerRecord) => (canComplete(completedOf(record), step) ? null : "Finish earlier steps first."),
  })),
  summary: (record) => [String(record.organizationName), `Next step: ${nextStep(completedOf(record)) ?? "done"}`],
  emptyText: "No workspace has been started.",
};
