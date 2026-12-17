import { describe, expect, it } from "vitest";
import { validateAlumni } from "../alumni-profile";

describe("alumni profile", () => {
  it("rejects a future graduation year", () => {
    expect(validateAlumni({ graduationYear: 2030 }, 2026)).toHaveLength(1);
    expect(validateAlumni({ graduationYear: 2020 }, 2026)).toEqual([]);
  });
});
