import { describe, expect, it } from "vitest";
import { loadCareerPolicy, SAFE_DEFAULTS } from "../policy";

describe("career policy", () => {
  it("is disabled by default", () => {
    expect(loadCareerPolicy({}).policy).toEqual(SAFE_DEFAULTS);
  });

  it("keeps the default and reports an invalid limit", () => {
    const result = loadCareerPolicy({ NEXT_PUBLIC_CAREER_RETENTION_DAYS: "-1" });
    expect(result.policy.retentionDays).toBe(365);
    expect(result.problems).toHaveLength(1);
  });
});
