// Fairness, appeals, consent and data export (CAREER-109..112).

/** CAREER-109: protected attributes never used for ranking or screening. */
export const PROTECTED_ATTRIBUTES = ["age", "gender", "race", "religion", "disability", "maritalStatus", "nationality"] as const;

export function stripProtected<T extends Record<string, unknown>>(profile: T): Partial<T> {
  const copy: Record<string, unknown> = { ...profile };
  for (const key of PROTECTED_ATTRIBUTES) delete copy[key];
  return copy as Partial<T>;
}

/** CAREER-110: appeals must be filed within 30 days of the decision. */
export const APPEAL_WINDOW_DAYS = 30;

export function canAppeal(decidedAt: Date, now = new Date()): boolean {
  return now.getTime() - decidedAt.getTime() <= APPEAL_WINDOW_DAYS * 86_400_000;
}

/** CAREER-111: append-only consent ledger; the latest entry per purpose wins. */
export interface ConsentEntry { purpose: string; granted: boolean; at: string }

export function currentConsent(ledger: ConsentEntry[], purpose: string): boolean {
  const entries = ledger.filter((e) => e.purpose === purpose).sort((a, b) => a.at.localeCompare(b.at));
  return entries.length > 0 && entries[entries.length - 1].granted;
}

/** CAREER-112: build a downloadable JSON export of the candidate's career data. */
export function buildDataExport(candidateId: string, data: Record<string, unknown>): Blob {
  const payload = { candidateId, exportedAt: new Date().toISOString(), data };
  return new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
}
