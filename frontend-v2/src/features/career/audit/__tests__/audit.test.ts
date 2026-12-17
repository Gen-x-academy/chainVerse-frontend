import { describe, expect, it } from "vitest";
import { auditEntry, childContext, type AuditContext } from "../audit";

describe("career audit context", () => {
  const context = {
    actorId: "u", tenantId: "t", requestId: "r1", causationId: "r0", correlationId: "c", source: "api",
  } as AuditContext;

  it("chains causation and drops unlisted fields", () => {
    expect(childContext(context, "r2", "job")).toMatchObject({ causationId: "r1", correlationId: "c" });
    const entry = auditEntry({ ...context, resume: "secret" } as AuditContext, "apply", "succeeded", "now");
    expect(entry).not.toHaveProperty("resume");
  });
});
