import { describe, expect, it } from "vitest";
import { applyAction } from "../../shared/workflow";
import { actionsFor } from "../lifecycles";

describe("career lifecycles", () => {
  const actor = { id: "u1", tenantId: "t1", roles: ["moderator" as const] };
  const verify = actionsFor("employer-verification").find((a) => a.id === "verify")!;
  const record = { id: "r1", tenantId: "t1", kind: "employer-verification", state: "unverified", version: 1 };

  it("rejects a transition that skips review", () => {
    const result = applyAction(record, verify, { requestId: "q", actor, expectedVersion: 1, reason: "x", now: "2026-01-01" });
    expect(result).toMatchObject({ ok: false, code: "INVALID_TRANSITION" });
  });
});
