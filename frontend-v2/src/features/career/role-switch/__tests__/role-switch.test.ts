import { describe, expect, it } from "vitest";
import { switchContext } from "../role-switch";

describe("role switching", () => {
  const actor = { id: "u", tenantId: "t", roles: ["student" as const, "recruiter" as const] };

  it("keeps only the chosen approved role", () => {
    expect(switchContext(actor, "recruiter")?.roles).toEqual(["recruiter"]);
    expect(switchContext(actor, "interviewer")).toBeNull();
    expect(switchContext(actor, "administrator")).toBeNull();
  });
});
