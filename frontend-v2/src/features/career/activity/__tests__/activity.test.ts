import { describe, expect, it } from "vitest";
import { filterActivity } from "../activity";

describe("employer activity", () => {
  const records = [
    { id: "1", tenantId: "t", state: "recorded", version: 1, category: "offer", actorId: "a", at: "2026-01-02T10:00:00Z" },
    { id: "2", tenantId: "t", state: "recorded", version: 1, category: "policy", actorId: "b", at: "2026-02-02T10:00:00Z" },
  ];

  it("filters by category and inclusive dates", () => {
    expect(filterActivity(records, { category: "offer" }).map((r) => r.id)).toEqual(["1"]);
    expect(filterActivity(records, { to: "2026-01-02" }).map((r) => r.id)).toEqual(["1"]);
  });
});
