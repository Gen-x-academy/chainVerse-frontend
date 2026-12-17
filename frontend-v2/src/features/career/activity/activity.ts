import type { CareerRecord } from "../shared/workflow";
import type { CareerScreenConfig } from "../shared/CareerScreen";

export const ACTIVITY_CATEGORIES = ["all", "membership", "opportunity", "application", "offer", "policy", "finance"] as const;

export interface ActivityFilter { category?: string; actorId?: string; from?: string; to?: string }

export function filterActivity(records: readonly CareerRecord[], filter: ActivityFilter): CareerRecord[] {
  return records.filter((r) => {
    const at = String(r.at ?? "").slice(0, 10);
    return (!filter.category || filter.category === "all" || r.category === filter.category)
      && (!filter.actorId || r.actorId === filter.actorId)
      && (!filter.from || at >= filter.from)
      && (!filter.to || at <= filter.to);
  });
}

export const config: CareerScreenConfig = {
  resource: "employer-activity",
  title: "Employer activity",
  description: "A read-only record of actions in your organization.",
  viewRoles: ["employer", "administrator"],
  summary: (record) => [`${String(record.category)}: ${String(record.action)}`, `${String(record.actorId)} at ${String(record.at)}`],
  emptyText: "No activity recorded yet.",
};
