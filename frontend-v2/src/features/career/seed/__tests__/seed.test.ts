import { describe, expect, it } from "vitest";
import { SEED_KINDS, seedCareerData } from "../seed";

describe("career seed data", () => {
  it("is deterministic and covers every kind", () => {
    expect(seedCareerData(7)).toEqual(seedCareerData(7));
    expect(new Set(seedCareerData(7).map((r) => r.kind)).size).toBe(Object.keys(SEED_KINDS).length);
  });
});
