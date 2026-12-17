import { describe, expect, it } from "vitest";
import { isVerified, validateDomain } from "../employer-verification";

describe("employer verification", () => {
  it("validates domains and honours expiry", () => {
    expect(validateDomain({ domain: "not a domain" })).toHaveLength(1);
    const record = { id: "1", tenantId: "t", state: "verified", version: 1, expiresAt: "2026-01-01" };
    expect(isVerified(record, Date.parse("2025-06-01"))).toBe(true);
    expect(isVerified(record, Date.parse("2026-06-01"))).toBe(false);
  });
});
