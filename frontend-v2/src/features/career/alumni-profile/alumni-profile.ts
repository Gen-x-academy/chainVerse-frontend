import type { CareerScreenConfig, FormValues } from "../shared/CareerScreen";

export const DIRECTORY_VISIBILITY = ["hidden", "alumni-only", "members"] as const;

export function validateAlumni(values: FormValues, thisYear = new Date().getFullYear()): string[] {
  const year = Number(values.graduationYear);
  return Number.isInteger(year) && year >= 1950 && year <= thisYear ? [] : ["Enter a graduation year that has passed."];
}

export const config: CareerScreenConfig = {
  resource: "alumni-profiles",
  title: "Alumni profile",
  description: "Achievements are shown as verified only after the platform confirms them.",
  viewRoles: ["alumni"],
  createRoles: ["alumni"],
  createLabel: "Save alumni profile",
  fields: [
    { name: "graduationYear", label: "Graduation year", type: "number", required: true },
    { name: "history", label: "Professional history", type: "textarea" },
    { name: "employerAffiliation", label: "Current employer", type: "text" },
    { name: "mentoringAvailable", label: "Available to mentor", type: "checkbox" },
    { name: "directoryVisibility", label: "Directory visibility", type: "select", options: DIRECTORY_VISIBILITY },
  ],
  validate: (values) => validateAlumni(values),
  summary: (record) => [
    `Class of ${String(record.graduationYear)}`,
    `Directory: ${String(record.directoryVisibility)}`,
    `Verified achievements: ${Array.isArray(record.verifiedAchievements) ? record.verifiedAchievements.join(", ") || "none" : "none"}`,
  ],
  emptyText: "You have not created an alumni profile yet.",
};
