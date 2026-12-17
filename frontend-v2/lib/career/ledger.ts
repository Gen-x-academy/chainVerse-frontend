// Career financial ledger helpers (CAREER-097..100).
export interface LedgerEntry {
  id: string;
  type: "credit" | "debit";
  amountCents: number;
  reversalOf?: string;
}

/** CAREER-097: a refund reverses an entry once, for at most its original amount. */
export function reverseEntry(entries: LedgerEntry[], id: string, amountCents: number): LedgerEntry {
  const original = entries.find((e) => e.id === id);
  if (!original) throw new Error("ENTRY_NOT_FOUND");
  if (entries.some((e) => e.reversalOf === id)) throw new Error("ALREADY_REVERSED");
  if (amountCents <= 0 || amountCents > original.amountCents) throw new Error("INVALID_REFUND");
  const type = original.type === "credit" ? "debit" : "credit";
  return { id: `${id}-rev`, type, amountCents, reversalOf: id };
}

/** CAREER-098: ledger balance must match the externally reported balance. */
export function ledgerBalance(entries: LedgerEntry[]): number {
  return entries.reduce((sum, e) => sum + (e.type === "credit" ? e.amountCents : -e.amountCents), 0);
}

export function reconcile(entries: LedgerEntry[], reportedCents: number) {
  const balance = ledgerBalance(entries);
  return { balance, reportedCents, differenceCents: reportedCents - balance, matched: balance === reportedCents };
}

/** CAREER-099: a payout is only allowed if the program stays solvent. */
export function canPay(entries: LedgerEntry[], payoutCents: number): boolean {
  return payoutCents > 0 && ledgerBalance(entries) - payoutCents >= 0;
}

/** CAREER-100: split an amount into whole-cent shares with no lost dust. */
export function splitWithoutDust(totalCents: number, parts: number): number[] {
  if (parts < 1) throw new Error("INVALID_PARTS");
  const base = Math.floor(totalCents / parts);
  const remainder = totalCents - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < remainder ? 1 : 0));
}
