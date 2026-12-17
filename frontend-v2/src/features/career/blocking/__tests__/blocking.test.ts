import { describe, expect, it } from "vitest";
import { employerMay, RESTRICTED } from "../blocking";

describe("employer standing", () => {
  it("denies every capability unless active", () => {
    for (const capability of RESTRICTED) {
      expect(employerMay("active", capability)).toBe(true);
      expect(employerMay("suspended", capability)).toBe(false);
      expect(employerMay(undefined, capability)).toBe(false);
    }
  });
});
