// Erasure, secret masking, analytics and candidate dashboard (CAREER-113..116).

/** CAREER-113: erasure request lifecycle. */
export type ErasureStatus = "requested" | "verified" | "erased";

export function advanceErasure(status: ErasureStatus): ErasureStatus {
  if (status === "requested") return "verified";
  if (status === "verified") return "erased";
  throw new Error("ALREADY_ERASED");
}

/** CAREER-114: mask sensitive fields before display or logging. */
const SENSITIVE = ["ssn", "taxId", "bankAccount", "password", "apiKey", "token"];

export function maskSensitive<T extends Record<string, unknown>>(record: T): T {
  const out: Record<string, unknown> = { ...record };
  for (const key of Object.keys(out)) {
    if (SENSITIVE.includes(key) && typeof out[key] === "string") {
      const v = out[key] as string;
      out[key] = v.length > 4 ? `****${v.slice(-4)}` : "****";
    }
  }
  return out as T;
}

/** CAREER-115: program funnel analytics from aggregate counts only. */
export function programFunnel(applied: number, interviewed: number, hired: number) {
  const rate = (n: number, d: number) => (d === 0 ? 0 : Math.round((n / d) * 1000) / 10);
  return { applied, interviewed, hired, interviewRate: rate(interviewed, applied), hireRate: rate(hired, applied) };
}

/** CAREER-116: summary cards for the candidate career dashboard. */
export interface CandidateApplication { status: "applied" | "interview" | "offer" | "rejected" }

export function candidateDashboard(apps: CandidateApplication[]) {
  const count = (s: CandidateApplication["status"]) => apps.filter((a) => a.status === s).length;
  return [
    { label: "Applications", value: apps.length },
    { label: "Interviews", value: count("interview") },
    { label: "Offers", value: count("offer") },
  ];
}
