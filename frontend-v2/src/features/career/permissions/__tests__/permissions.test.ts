import { describe, expect, it } from "vitest";
import { can } from "../permissions";

describe("career permissions", () => {
  const recruiter = { id: "u1", tenantId: "t1", roles: ["recruiter" as const] };

  it("allows only listed permissions in the same tenant", () => {
    expect(can(recruiter, "application:review", "t1")).toBe(true);
    expect(can(recruiter, "payment:manage", "t1")).toBe(false);
    expect(can(recruiter, "application:review", "t2")).toBe(false);
    expect(can(null, "opportunity:view", "t1")).toBe(false);
  });
});
