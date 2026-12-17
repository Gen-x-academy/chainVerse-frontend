import type { CareerScreenConfig } from "../shared/CareerScreen";

export const EXPORT_SECTIONS = ["profile", "skills", "credentials", "experience", "portfolio"] as const;
export type ExportSection = (typeof EXPORT_SECTIONS)[number];

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** Only selected sections are included; the digest lets a reader detect edits. */
export async function buildExport(data: Record<string, unknown>, selected: readonly ExportSection[], generatedAt: string) {
  const sections = Object.fromEntries(EXPORT_SECTIONS.filter((s) => selected.includes(s)).map((s) => [s, data[s] ?? null]));
  const body = { format: "chainverse.career-profile", version: "1.0", generatedAt, sections };
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(stable(body)));
  const sha256 = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  return { ...body, integrity: { sha256 } };
}

export const config: CareerScreenConfig = {
  resource: "exports",
  title: "Export career profile",
  description: "Pick the sections you want. You control where the file goes.",
  viewRoles: ["student", "alumni"],
  createRoles: ["student", "alumni"],
  createLabel: "Request export",
  fields: EXPORT_SECTIONS.map((name) => ({ name, label: `Include ${name}`, type: "checkbox" as const })),
  validate: (values) => (EXPORT_SECTIONS.some((s) => values[s] === true) ? [] : ["Choose at least one section."]),
  summary: (record) => [`Export ${record.id}`, `Created ${String(record.createdAt)}`],
  emptyText: "You have no exports.",
};
