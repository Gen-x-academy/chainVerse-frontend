import { describe, expect, it } from "vitest";
import { assessReadiness } from "../readiness";

describe("career readiness", () => {
  const now = Date.parse("2026-01-01T00:00:00Z");
  const record = { id: "1", tenantId: "t", dependency: "persistence", state: "ready", version: 1, checkedAt: "2026-01-01T00:00:00Z" };

  it("degrades when optional dependencies are silent", () => {
    expect(assessReadiness([record], now).overall).toBe("degraded");
  });

  it("is not ready when the required report is stale", () => {
    expect(assessReadiness([record], now + 3_600_000).overall).toBe("not-ready");
  });
});
