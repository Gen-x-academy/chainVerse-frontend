import { describe, expect, it } from "vitest";
import { policyInForce } from "../hiring-policies";

describe("hiring policies", () => {
  const make = (id: string, state: string, effectiveFrom: string) =>
    ({ id, tenantId: "t", state, version: 1, policyType: "privacy", effectiveFrom });

  it("picks the latest published version already in effect", () => {
    const records = [make("a", "published", "2025-01-01"), make("b", "published", "2027-01-01"), make("c", "draft", "2025-06-01")];
    expect(policyInForce(records, "privacy", Date.parse("2026-01-01"))?.id).toBe("a");
  });
});
