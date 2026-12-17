import { describe, expect, it } from "vitest";
import { visibleTo } from "../visibility";

describe("profile visibility", () => {
  it("is private unless set", () => {
    expect(visibleTo({}, "contact", "employers")).toBe(false);
    expect(visibleTo({ skills: "members" }, "skills", "employers")).toBe(true);
    expect(visibleTo({ skills: "members" }, "skills", "public")).toBe(false);
  });
});
