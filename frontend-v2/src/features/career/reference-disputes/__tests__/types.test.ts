/**
 * CAREER-136: Unit tests for reference dispute types, lifecycle helpers, and
 * the transition guard.
 */
import { describe, expect, it } from "vitest";
import {
  allowedTransitionsFor,
  DISPUTE_TRANSITIONS,
  isExpired,
  isTerminal,
  REFERENCE_DISPUTE_TYPES,
  TERMINAL_DISPUTE_STATUSES,
  type ReferenceDispute,
} from "../types";
import {
  FIXTURE_OPEN_DISPUTE,
  FIXTURE_EXPIRED_DISPUTE,
  FIXTURE_REMEDIED_DISPUTE,
  FIXTURE_DECIDED_DISPUTE,
} from "../fixtures";

// ---------------------------------------------------------------------------
// Classification completeness
// ---------------------------------------------------------------------------

describe("REFERENCE_DISPUTE_TYPES", () => {
  it("covers all nine required dispute types", () => {
    const required = [
      "correction",
      "authorship",
      "relationship",
      "attribution",
      "duplicate",
      "fraud",
      "eligibility",
      "payment",
      "retaliation",
    ] as const;
    for (const type of required) {
      expect(REFERENCE_DISPUTE_TYPES).toContain(type);
    }
  });
});

// ---------------------------------------------------------------------------
// Terminal state detection
// ---------------------------------------------------------------------------

describe("isTerminal", () => {
  it("returns true for all terminal statuses", () => {
    for (const status of TERMINAL_DISPUTE_STATUSES) {
      expect(isTerminal(status)).toBe(true);
    }
  });

  it("returns false for active statuses", () => {
    const active = ["open", "awaiting_response", "investigating", "decided"] as const;
    for (const status of active) {
      expect(isTerminal(status)).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// Expiry detection
// ---------------------------------------------------------------------------

describe("isExpired", () => {
  const future = "2099-01-01T00:00:00Z";
  const past = "2000-01-01T00:00:00Z";

  it("returns true when status is explicitly expired", () => {
    expect(isExpired(FIXTURE_EXPIRED_DISPUTE, future)).toBe(true);
  });

  it("returns true when deadline is in the past and dispute is active", () => {
    const dispute: ReferenceDispute = {
      ...FIXTURE_OPEN_DISPUTE,
      status: "open",
      responseDeadline: past,
    };
    expect(isExpired(dispute, future)).toBe(true);
  });

  it("returns false when deadline is in the future", () => {
    expect(isExpired(FIXTURE_OPEN_DISPUTE, past)).toBe(false);
  });

  it("returns false for a terminal dispute even if deadline is past", () => {
    // remedied is terminal so expiry short-circuits
    expect(isExpired(FIXTURE_REMEDIED_DISPUTE, future)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Lifecycle transitions
// ---------------------------------------------------------------------------

describe("allowedTransitionsFor", () => {
  it("gives moderators transitions from open", () => {
    const transitions = allowedTransitionsFor("open", ["moderator"]);
    expect(transitions.length).toBeGreaterThan(0);
    expect(transitions.every(([from]) => from === "open")).toBe(true);
  });

  it("gives no transitions for a student from open", () => {
    expect(allowedTransitionsFor("open", ["student"])).toHaveLength(0);
  });

  it("gives students an appeal option from decided", () => {
    const transitions = allowedTransitionsFor("decided", ["student"]);
    expect(transitions.some(([, to]) => to === "appealed")).toBe(true);
  });

  it("gives finance remedy_pending → remedied", () => {
    const transitions = allowedTransitionsFor("remedy_pending", ["finance"]);
    expect(transitions.some(([, to]) => to === "remedied")).toBe(true);
  });

  it("returns no transitions from a terminal status", () => {
    for (const status of TERMINAL_DISPUTE_STATUSES) {
      // terminal statuses are not 'from' in DISPUTE_TRANSITIONS
      expect(allowedTransitionsFor(status, ["administrator"])).toHaveLength(0);
    }
  });
});

// ---------------------------------------------------------------------------
// Transition table completeness
// ---------------------------------------------------------------------------

describe("DISPUTE_TRANSITIONS", () => {
  it("covers each active status as a source at least once", () => {
    const covered = new Set(DISPUTE_TRANSITIONS.map(([from]) => from));
    const active: ReferenceDispute["status"][] = [
      "open",
      "awaiting_response",
      "evidence_review",
      "investigating",
      "decided",
      "appealed",
      "remedy_pending",
    ];
    for (const status of active) {
      expect(covered).toContain(status);
    }
  });
});
