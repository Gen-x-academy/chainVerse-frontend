import { describe, expect, it } from "vitest";
import { isInstant, isMoney, readPage } from "../contracts";

describe("career contracts", () => {
  it("validates money and dates", () => {
    expect(isMoney({ amount: "1050", asset: "USDC" })).toBe(true);
    expect(isMoney({ amount: "10.5", asset: "USDC" })).toBe(false);
    expect(isInstant("2026-01-01T10:00:00Z")).toBe(true);
    expect(isInstant("2026-01-01")).toBe(false);
  });

  it("rejects another major version and tolerates extra fields", () => {
    expect(readPage({ version: "2.0", items: [] })).toBeNull();
    expect(readPage({ version: "1.4", items: [], extra: true })?.nextCursor).toBeNull();
  });
});
