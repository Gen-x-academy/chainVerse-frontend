import { describe, expect, it } from "vitest";
import { CAREER_ENTITIES, contextProblems } from "../contexts";

describe("career bounded contexts", () => {
  it("is internally consistent", () => {
    expect(contextProblems()).toEqual([]);
  });

  it("reports dangling references", () => {
    expect(contextProblems([{ ...CAREER_ENTITIES[0], references: ["ghost"] }])).toHaveLength(1);
  });
});
