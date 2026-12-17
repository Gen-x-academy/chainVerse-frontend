// Stipend escrow and hiring bounties (CAREER-093..096).
export type EscrowStatus = "intent" | "funded" | "released";

export interface StipendEscrow {
  id: string;
  amountCents: number;
  fundedCents: number;
  releasedCents: number;
  status: EscrowStatus;
}

/** CAREER-093: create a funding intent for a positive amount. */
export function createEscrowIntent(id: string, amountCents: number): StipendEscrow {
  if (!Number.isInteger(amountCents) || amountCents <= 0) throw new Error("INVALID_AMOUNT");
  return { id, amountCents, fundedCents: 0, releasedCents: 0, status: "intent" };
}

/** CAREER-094: confirm funding only when the full amount has arrived. */
export function confirmFunding(escrow: StipendEscrow, receivedCents: number): StipendEscrow {
  if (escrow.status !== "intent") throw new Error("INVALID_TRANSITION");
  if (receivedCents < escrow.amountCents) throw new Error("UNDERFUNDED");
  return { ...escrow, fundedCents: receivedCents, status: "funded" };
}

/** CAREER-095: release a scheduled payment without exceeding the funded balance. */
export function releasePayment(escrow: StipendEscrow, cents: number): StipendEscrow {
  if (escrow.status === "intent") throw new Error("NOT_FUNDED");
  const released = escrow.releasedCents + cents;
  if (cents <= 0 || released > escrow.fundedCents) throw new Error("INSUFFICIENT_BALANCE");
  return { ...escrow, releasedCents: released, status: released === escrow.fundedCents ? "released" : "funded" };
}

export interface HiringBounty { employerId: string; roleId: string; rewardCents: number; paid: boolean }

/** CAREER-096: an employer-sponsored bounty is paid once, on confirmed hire. */
export function payBounty(bounty: HiringBounty, hireConfirmed: boolean): HiringBounty {
  if (bounty.paid) throw new Error("ALREADY_PAID");
  if (!hireConfirmed) throw new Error("HIRE_NOT_CONFIRMED");
  return { ...bounty, paid: true };
}
