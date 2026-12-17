import { describe, expect, it } from "vitest";
import { isExpired, validateInvite } from "../team";

describe("employer team", () => {
  it("rejects unknown scopes and expires invitations", () => {
    expect(validateInvite({ email: "a@b.co", scopes: ["root"] })).toHaveLength(1);
    expect(isExpired({ id: "1", tenantId: "t", state: "invited", version: 1, expiresAt: "2026-01-01" }, Date.parse("2026-02-01"))).toBe(true);
  });
});
