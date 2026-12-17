import { describe, expect, it } from "vitest";
import { newPublicId, parsePublicId } from "../identifiers";

describe("career identifiers", () => {
  it("round-trips and does not collide", () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newPublicId("offer")));
    expect(ids.size).toBe(1000);
    expect(parsePublicId([...ids][0])).toEqual({ kind: "offer" });
  });

  it("rejects a corrupted id", () => {
    const id = newPublicId("profile");
    const last = id.at(-1) === "0" ? "1" : "0";
    expect(parsePublicId(id.slice(0, -1) + last)).toBeNull();
  });
});
