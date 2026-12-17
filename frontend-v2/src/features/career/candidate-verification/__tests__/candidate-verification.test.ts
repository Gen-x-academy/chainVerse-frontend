import { describe, expect, it } from "vitest";
import { requireConsent } from "../candidate-verification";

describe("candidate verification", () => {
  it("cannot start without consent", () => {
    expect(requireConsent({ consent: false })).toHaveLength(1);
    expect(requireConsent({ consent: true })).toEqual([]);
  });
});
