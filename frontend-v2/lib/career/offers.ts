// Offer response helpers (CAREER-085..088).
export type OfferStatus = "pending" | "accepted" | "declined" | "countered" | "placed";

export interface OfferTerms { offerId: string; version: number; salary: number; startDate: string }
export interface Condition { id: string; label: string; met: boolean }

export interface AcceptanceIntent {
  offerId: string;
  version: number;
  candidateId: string;
  nonce: string;
  expiresAt: number;
}

/** CAREER-085: acceptance must match the exact terms version and not be expired. */
export function validateAcceptance(intent: AcceptanceIntent, terms: OfferTerms, now = Date.now()): string | null {
  if (intent.offerId !== terms.offerId) return "OFFER_MISMATCH";
  if (intent.version !== terms.version) return "STALE_TERMS";
  if (now > intent.expiresAt) return "INTENT_EXPIRED";
  return null;
}

/** CAREER-086: only pending offers can be declined or countered. */
export function respondToOffer(status: OfferStatus, action: "decline" | "counter"): OfferStatus {
  if (status !== "pending") throw new Error("INVALID_TRANSITION");
  return action === "decline" ? "declined" : "countered";
}

/** CAREER-087: conditional offers stay blocked until every condition is met. */
export function unmetConditions(conditions: Condition[]): Condition[] {
  return conditions.filter((c) => !c.met);
}

/** CAREER-088: a placement record is created only from an accepted offer. */
export function createPlacement(status: OfferStatus, terms: OfferTerms, candidateId: string) {
  if (status !== "accepted") throw new Error("OFFER_NOT_ACCEPTED");
  return { offerId: terms.offerId, candidateId, startDate: terms.startDate, createdAt: new Date().toISOString() };
}
