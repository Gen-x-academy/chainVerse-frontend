import { describe, expect, it } from "vitest";
import { delegationActive, validateRecruiter } from "../recruiter-profile";

describe("recruiter profiles", () => {
  it("expires delegation", () => {
    const delegation = { toUserId: "u2", from: "2026-01-01", until: "2026-02-01" };
    expect(delegationActive(delegation, Date.parse("2026-01-15"))).toBe(true);
    expect(delegationActive(delegation, Date.parse("2026-02-01"))).toBe(false);
  });

  it("rejects self-delegation", () => {
    expect(validateRecruiter({ delegateUserId: "u1", delegateUntil: "2026-02-01" }, "u1")).toHaveLength(1);
  });
});
