import type { CareerRecord } from "../shared/workflow";
import type { CareerScreenConfig } from "../shared/CareerScreen";

export const DEPENDENCIES = [
  { id: "persistence", required: true }, { id: "search", required: false }, { id: "files", required: false },
  { id: "messaging", required: false }, { id: "notifications", required: false }, { id: "calendar", required: false },
  { id: "verification", required: false }, { id: "payments", required: false }, { id: "ledger", required: false },
] as const;

export type DependencyStatus = "ready" | "degraded" | "down" | "unknown";

const STALE_MS = 5 * 60_000;

/** A missing or old report counts as unknown, never as ready. */
export function assessReadiness(records: readonly CareerRecord[], now: number) {
  const checks = DEPENDENCIES.map((dependency) => {
    const record = records.find((r) => r.dependency === dependency.id);
    const checkedAt = Date.parse(String(record?.checkedAt ?? ""));
    const fresh = now - checkedAt <= STALE_MS;
    const status = (fresh ? record?.state : "unknown") as DependencyStatus;
    return { ...dependency, status };
  });
  const blocked = checks.some((c) => c.required && c.status !== "ready");
  const overall = blocked ? "not-ready" : checks.every((c) => c.status === "ready") ? "ready" : "degraded";
  return { overall, checks };
}

export const config: CareerScreenConfig = {
  resource: "readiness",
  title: "Career dependency readiness",
  description: "Each dependency reports on its own. Only persistence blocks the whole feature.",
  viewRoles: ["administrator", "moderator"],
  summary: (record) => [String(record.dependency), `Checked ${String(record.checkedAt)}`],
  emptyText: "No dependency has reported yet.",
};
