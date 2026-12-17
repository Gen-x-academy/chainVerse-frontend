import { describe, expect, it } from "vitest";
import { readiness } from "../readiness-indicators";

describe("profile readiness", () => {
  it("explains what is missing and ignores protected attributes", () => {
    const base = { portfolioItems: ["p"], skills: [] };
    expect(readiness({ ...base, age: 60, gender: "x" })).toEqual(readiness(base));
    expect(readiness(base).find((r) => r.id === "portfolio")?.percent).toBe(100);
  });
});
