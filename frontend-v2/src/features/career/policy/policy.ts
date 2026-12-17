import type { CareerScreenConfig } from "../shared/CareerScreen";

export interface CareerPolicy {
  enabled: boolean;
  maxOpenApplications: number;
  maxFileBytes: number;
  requestsPerMinute: number;
  retentionDays: number;
  assets: string[];
}

export const SAFE_DEFAULTS: CareerPolicy = {
  enabled: false, maxOpenApplications: 20, maxFileBytes: 5_000_000, requestsPerMinute: 60, retentionDays: 365, assets: ["XLM", "USDC"],
};

const LIMITS = {
  maxOpenApplications: ["NEXT_PUBLIC_CAREER_MAX_APPLICATIONS", 1, 200],
  maxFileBytes: ["NEXT_PUBLIC_CAREER_MAX_FILE_BYTES", 1_000, 25_000_000],
  requestsPerMinute: ["NEXT_PUBLIC_CAREER_REQUESTS_PER_MINUTE", 1, 600],
  retentionDays: ["NEXT_PUBLIC_CAREER_RETENTION_DAYS", 30, 2555],
} as const;

/** Invalid values are reported and replaced by the safe default. */
export function loadCareerPolicy(env: Record<string, string | undefined>): { policy: CareerPolicy; problems: string[] } {
  const policy: CareerPolicy = { ...SAFE_DEFAULTS, assets: [...SAFE_DEFAULTS.assets] };
  const problems: string[] = [];
  policy.enabled = env.NEXT_PUBLIC_CAREER_ENABLED === "true";
  for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    const [name, min, max] = LIMITS[key];
    const raw = env[name];
    if (raw === undefined) continue;
    const value = Number(raw);
    if (Number.isInteger(value) && value >= min && value <= max) policy[key] = value;
    else problems.push(`${name} must be a whole number from ${min} to ${max}.`);
  }
  return { policy, problems };
}

export const config: CareerScreenConfig = {
  resource: "policies",
  title: "Career feature policy",
  description: "Versioned limits. A new version takes effect only when activated.",
  viewRoles: ["administrator"],
  createRoles: ["administrator"],
  createLabel: "Draft policy",
  fields: [
    { name: "maxOpenApplications", label: "Maximum open applications", type: "number", required: true },
    { name: "maxFileBytes", label: "Maximum file size in bytes", type: "number", required: true },
    { name: "requestsPerMinute", label: "Requests per minute", type: "number", required: true },
    { name: "retentionDays", label: "Retention in days", type: "number", required: true },
    { name: "assets", label: "Supported assets (comma separated)", type: "tags", required: true },
  ],
  validate: (values) =>
    loadCareerPolicy(Object.fromEntries(Object.entries(LIMITS).map(([key, [name]]) => [name, String(values[key])]))).problems,
  actions: [
    { id: "activate", label: "Activate", from: ["draft"], to: "active", roles: ["administrator"], requiresReason: true },
    { id: "retire", label: "Retire", from: ["active"], to: "retired", roles: ["administrator"], requiresReason: true },
  ],
  summary: (record) => [`Policy ${record.id}`, `Applications ${String(record.maxOpenApplications)}, retention ${String(record.retentionDays)} days`],
  emptyText: "No policy versions yet. Safe defaults apply.",
};
