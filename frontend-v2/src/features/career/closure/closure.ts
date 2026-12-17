import type { CareerRecord } from "../shared/workflow";
import type { CareerScreenConfig } from "../shared/CareerScreen";

const OBLIGATIONS = [
  ["openOpportunities", "open opportunities"],
  ["activeApplications", "applications awaiting a decision"],
  ["pendingOffers", "pending offers"],
  ["activePlacements", "active placements"],
  ["unsettledPayments", "unsettled payments"],
] as const;

/** What still blocks closure. A missing count is treated as unknown, so it blocks. */
export function closureBlockers(record: CareerRecord): string[] {
  return OBLIGATIONS.filter(([key]) => record[key] !== 0).map(([key, label]) =>
    typeof record[key] === "number" ? `${String(record[key])} ${label}` : `unchecked ${label}`);
}

export const config: CareerScreenConfig = {
  resource: "workspace-closure",
  title: "Close employer workspace",
  description: "Export your data first. Closing revokes team access; records are kept for the retention period.",
  viewRoles: ["employer", "administrator"],
  actions: [
    { id: "export", label: "Export data", from: ["open"], to: "exported", roles: ["employer"] },
    { id: "close", label: "Close workspace", from: ["exported"], to: "closed", roles: ["employer"], requiresReason: true,
      guard: (record) => {
        const blockers = closureBlockers(record);
        return blockers.length ? `Resolve first: ${blockers.join(", ")}.` : null;
      } },
  ],
  summary: (record) => [
    String(record.name),
    closureBlockers(record).length ? `Blocked by ${closureBlockers(record).join(", ")}` : "No open obligations",
    `Retention until ${String(record.retainUntil ?? "set at closure")}`,
  ],
  emptyText: "No workspace to close.",
};
