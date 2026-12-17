import { describe, expect, it } from "vitest";
import { buildExport } from "../export";

describe("career export", () => {
  it("includes only selected sections with a repeatable digest", async () => {
    const data = { skills: ["a"], credentials: ["c"] };
    const first = await buildExport(data, ["skills"], "2026-01-01");
    expect(Object.keys(first.sections)).toEqual(["skills"]);
    expect((await buildExport(data, ["skills"], "2026-01-01")).integrity).toEqual(first.integrity);
  });
});
