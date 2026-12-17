import { describe, expect, it } from "vitest";
import { applyAction, type CareerAction, type CareerActor, type CareerRecord } from "../workflow";

const actor: CareerActor = { id: "u1", tenantId: "t1", roles: ["administrator"] };
const record: CareerRecord = { id: "r1", tenantId: "t1", state: "draft", version: 1 };
const publish: CareerAction = {
  id: "publish",
  label: "Publish",
  from: ["draft"],
  to: "published",
  roles: ["administrator"],
  requiresReason: true,
};
const command = { requestId: "q1", actor, expectedVersion: 1, reason: "ready", now: "2026-01-01T00:00:00Z" };

describe("applyAction", () => {
  it("records actor, reason, time and version, and replays a retry", () => {
    const first = applyAction(record, publish, command);
    expect(first.ok && first.record.history?.[0]).toMatchObject({ actorId: "u1", reason: "ready", version: 2 });
    if (!first.ok) return;
    const retry = applyAction(first.record, publish, command);
    expect(retry.ok && retry.replayed).toBe(true);
  });

  it("rejects stale, cross-tenant and unauthorized requests", () => {
    expect(applyAction(record, publish, { ...command, expectedVersion: 0 })).toMatchObject({ code: "STALE_VERSION" });
    expect(applyAction({ ...record, tenantId: "t2" }, publish, command)).toMatchObject({ code: "WRONG_TENANT" });
    expect(
      applyAction(record, publish, { ...command, actor: { ...actor, roles: ["student"] } }),
    ).toMatchObject({ code: "FORBIDDEN" });
  });
});
