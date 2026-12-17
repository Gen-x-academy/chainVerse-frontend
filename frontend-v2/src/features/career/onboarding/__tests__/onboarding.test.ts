import { describe, expect, it } from "vitest";
import { canComplete, nextStep } from "../onboarding";

describe("employer onboarding", () => {
  it("requires steps in order", () => {
    expect(nextStep([])).toBe("organization");
    expect(canComplete(["organization"], "policy-acceptance")).toBe(false);
    expect(canComplete(["organization"], "verification")).toBe(true);
  });
});
