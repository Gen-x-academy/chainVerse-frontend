import { CAREER_ROLES, type CareerRecord } from "../shared/workflow";
import type { CareerScreenConfig } from "../shared/CareerScreen";

export const SIZE_BANDS = ["1-10", "11-50", "51-200", "201-1000", "1000+"] as const;

const PUBLIC_KEYS = ["name", "mission", "industry", "sizeBand", "workModes", "benefits", "locations", "openRoles", "verified"] as const;

/** Allow-list projection: internal fields never reach the public view. */
export function publicView(record: CareerRecord): Record<string, unknown> {
  return Object.fromEntries(PUBLIC_KEYS.filter((k) => record[k] !== undefined).map((k) => [k, record[k]]));
}

const list = (value: unknown) => (Array.isArray(value) ? value.join(", ") : "");

export const config: CareerScreenConfig = {
  resource: "employer-profiles",
  title: "Employer profiles",
  description: "Public information about employers. Verification is shown only when confirmed.",
  viewRoles: CAREER_ROLES,
  createRoles: ["employer"],
  createLabel: "Save public profile",
  fields: [
    { name: "name", label: "Name", type: "text", required: true },
    { name: "mission", label: "Mission", type: "textarea", required: true },
    { name: "industry", label: "Industry", type: "text", required: true },
    { name: "sizeBand", label: "Size", type: "select", options: SIZE_BANDS },
    { name: "workModes", label: "Work modes (comma separated)", type: "tags" },
    { name: "benefits", label: "Benefits (comma separated)", type: "tags" },
    { name: "locations", label: "Locations (comma separated)", type: "tags" },
  ],
  summary: (record) => [
    `${String(record.name)}${record.verified === true ? " ✓ Verified" : ""}`,
    String(record.mission),
    `${String(record.industry)} · ${String(record.sizeBand)} · ${list(record.locations)}`,
    `Open opportunities: ${Number(record.openRoles ?? 0)}`,
  ],
  emptyText: "No employer profiles are published.",
};
