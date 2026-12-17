import type { CareerRecord } from "../shared/workflow";
import type { CareerScreenConfig } from "../shared/CareerScreen";

/** mulberry32: small deterministic PRNG, not for security. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SEED_KINDS = {
  employer: ["verified", "in-review"],
  candidate: ["active", "draft"],
  job: ["published", "draft"],
  internship: ["published", "closed"],
  application: ["submitted", "in-review", "rejected"],
  interview: ["scheduled", "completed"],
  offer: ["extended", "accepted", "declined"],
  placement: ["active", "completed"],
  credential: ["issued", "revoked"],
  dispute: ["open", "resolved"],
} as const;

/** Same seed, same data. Names are obviously synthetic. */
export function seedCareerData(seed = 1, perKind = 3): CareerRecord[] {
  const next = random(seed);
  return Object.entries(SEED_KINDS).flatMap(([kind, states]) =>
    Array.from({ length: perKind }, (_, index) => ({
      id: `seed-${kind}-${index + 1}`,
      tenantId: "seed-tenant",
      kind,
      name: `Sample ${kind} ${index + 1}`,
      state: states[Math.floor(next() * states.length)],
      version: 1,
    })),
  );
}

export const config: CareerScreenConfig = {
  resource: "seed-runs",
  title: "Career development data",
  description: "Deterministic synthetic data for development. No real people.",
  viewRoles: ["administrator"],
  createRoles: ["administrator"],
  createLabel: "Seed environment",
  fields: [{ name: "seed", label: "Seed number", type: "number", required: true }],
  validate: (values) =>
    process.env.NODE_ENV === "production" ? ["Seeding is disabled in production."]
      : Number.isInteger(values.seed) ? [] : ["The seed must be a whole number."],
  summary: (record) => [`Seed ${String(record.seed)}`],
  emptyText: "This environment has not been seeded.",
};
