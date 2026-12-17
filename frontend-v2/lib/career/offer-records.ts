// Offer withdrawal, signing, export and stipend schedules (CAREER-089..092).
export interface OfferRecord {
  offerId: string;
  candidateName: string;
  role: string;
  status: string;
  signedAt?: string;
}

/** CAREER-089: withdrawal is allowed before signing and must carry a reason. */
export function withdrawOffer(record: OfferRecord, reason: string): OfferRecord {
  if (record.signedAt) throw new Error("ALREADY_SIGNED");
  if (!reason.trim()) throw new Error("REASON_REQUIRED");
  return { ...record, status: "withdrawn" };
}

/** CAREER-090: mark a contract signed once; re-signing is rejected. */
export function signContract(record: OfferRecord, at = new Date()): OfferRecord {
  if (record.signedAt) throw new Error("ALREADY_SIGNED");
  return { ...record, status: "signed", signedAt: at.toISOString() };
}

/** CAREER-091: export offer records as CSV with quoted fields. */
export function exportOffersCsv(records: OfferRecord[]): string {
  const q = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = records.map((r) => [r.offerId, r.candidateName, r.role, r.status, r.signedAt ?? ""].map(q).join(","));
  return ["offerId,candidateName,role,status,signedAt", ...rows].join("\n");
}

/** CAREER-092: split a stipend into equal monthly payments (last absorbs remainder). */
export function stipendSchedule(totalCents: number, months: number, start: Date) {
  if (months < 1 || totalCents < 0) throw new Error("INVALID_SCHEDULE");
  const base = Math.floor(totalCents / months);
  return Array.from({ length: months }, (_, i) => {
    const due = new Date(start);
    due.setMonth(start.getMonth() + i);
    const amount = i === months - 1 ? totalCents - base * (months - 1) : base;
    return { dueDate: due.toISOString().slice(0, 10), amountCents: amount };
  });
}
