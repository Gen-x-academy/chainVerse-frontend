import { describe, expect, it } from "vitest";
import { append, buildEvent, MAX_ATTEMPTS, recordAttempt } from "../outbox";

describe("career outbox", () => {
  const event = buildEvent("offer.extended", "ofr_1", 2, "2026-01-01T00:00:00Z");

  it("ignores a duplicate append", () => {
    expect(append(append([], event), event)).toHaveLength(1);
  });

  it("dead-letters after repeated failure", () => {
    let current = event;
    for (let i = 0; i < MAX_ATTEMPTS; i += 1) current = recordAttempt(current, false);
    expect(current.status).toBe("dead-letter");
  });
});
