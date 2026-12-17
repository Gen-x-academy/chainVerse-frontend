import type { CareerScreenConfig, FormValues } from "../shared/CareerScreen";

export const WORK_PREFERENCES = ["remote", "hybrid", "onsite", "flexible"] as const;
export const VISIBILITY = ["private", "employers", "public"] as const;

export function validateProfile(values: FormValues): string[] {
  const problems: string[] = [];
  if (String(values.headline).length > 120) problems.push("Headline must be 120 characters or fewer.");
  if (String(values.biography).length > 2000) problems.push("Biography must be 2000 characters or fewer.");
  if ((values.skills as string[]).length > 50) problems.push("List at most 50 skills.");
  return problems;
}

export const config: CareerScreenConfig = {
  resource: "candidate-profiles",
  title: "Candidate profile",
  description: "Your profile starts private. You decide when it is shared.",
  viewRoles: ["student", "alumni"],
  createRoles: ["student", "alumni"],
  createLabel: "Save profile",
  fields: [
    { name: "headline", label: "Headline", type: "text", required: true },
    { name: "biography", label: "Biography", type: "textarea" },
    { name: "goals", label: "Career goals", type: "textarea" },
    { name: "skills", label: "Skills (comma separated)", type: "tags", required: true },
    { name: "experience", label: "Experience", type: "textarea" },
    { name: "education", label: "Education", type: "textarea" },
    { name: "languages", label: "Languages (comma separated)", type: "tags" },
    { name: "workPreference", label: "Work preference", type: "select", options: WORK_PREFERENCES },
    { name: "availableFrom", label: "Available from", type: "date" },
    { name: "locationPolicy", label: "Locations you can work from", type: "text" },
    { name: "visibility", label: "Visibility", type: "select", options: VISIBILITY },
  ],
  validate: validateProfile,
  actions: [
    { id: "publish", label: "Publish", from: ["draft"], to: "published", roles: ["student", "alumni"],
      guard: (record, actor) => (record.ownerId === actor.id ? null : "Only the owner can publish.") },
    { id: "unpublish", label: "Unpublish", from: ["published"], to: "draft", roles: ["student", "alumni"],
      guard: (record, actor) => (record.ownerId === actor.id ? null : "Only the owner can unpublish.") },
  ],
  summary: (record) => [String(record.headline), `Visibility: ${String(record.visibility)}`],
  emptyText: "You have not created a profile yet.",
};
