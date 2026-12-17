// Career disputes, blocking, fraud and evidence retention (CAREER-105..108).
export type DisputeStatus = "open" | "under_review" | "resolved" | "rejected";

const NEXT: Record<DisputeStatus, DisputeStatus[]> = {
  open: ["under_review", "rejected"],
  under_review: ["resolved", "rejected"],
  resolved: [],
  rejected: [],
};

/** CAREER-105: move a dispute only along allowed transitions. */
export function transitionDispute(from: DisputeStatus, to: DisputeStatus): DisputeStatus {
  if (!NEXT[from].includes(to)) throw new Error("INVALID_TRANSITION");
  return to;
}

/** CAREER-106: blocking is bidirectional - either side blocks both directions. */
export function isBlocked(blocks: Array<[string, string]>, a: string, b: string): boolean {
  return blocks.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

/** CAREER-107: simple fraud signals for a career account. */
export interface ActivitySnapshot { applicationsLastHour: number; duplicateResumes: number; accountAgeDays: number }

export function fraudFlags(s: ActivitySnapshot): string[] {
  const flags: string[] = [];
  if (s.applicationsLastHour > 30) flags.push("APPLICATION_BURST");
  if (s.duplicateResumes > 0) flags.push("DUPLICATE_RESUME");
  if (s.accountAgeDays < 1 && s.applicationsLastHour > 10) flags.push("NEW_ACCOUNT_SPIKE");
  return flags;
}

/** CAREER-108: retention periods (days) for dispute evidence. */
export const EVIDENCE_RETENTION_DAYS = { open: null, resolved: 365, rejected: 90 } as const;

export function evidenceExpired(status: "resolved" | "rejected", closedAt: Date, now = new Date()): boolean {
  const days = EVIDENCE_RETENTION_DAYS[status];
  return now.getTime() - closedAt.getTime() > days * 86_400_000;
}
