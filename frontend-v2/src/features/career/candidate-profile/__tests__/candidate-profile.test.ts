import { describe, expect, it } from "vitest";
import { validateProfile } from "../candidate-profile";

describe("candidate profile", () => {
  it("limits field sizes", () => {
    expect(validateProfile({ headline: "x".repeat(121), biography: "", skills: [] })).toHaveLength(1);
  });
});
