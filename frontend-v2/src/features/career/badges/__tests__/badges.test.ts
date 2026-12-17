import { describe, expect, it } from "vitest";
import { badgeStatus } from "../badges";

describe("employer badges", () => {
  const badge = { type: "domain", issuer: "ChainVerse", issuedAt: "2025-01-01", expiresAt: "2026-03-01" };

  it("reports expiry and revocation", () => {
    expect(badgeStatus(badge, Date.parse("2025-06-01"))).toBe("verified");
    expect(badgeStatus(badge, Date.parse("2026-02-20"))).toBe("expiring");
    expect(badgeStatus(badge, Date.parse("2026-04-01"))).toBe("expired");
    expect(badgeStatus({ ...badge, revoked: true }, 0)).toBe("revoked");
  });
});
