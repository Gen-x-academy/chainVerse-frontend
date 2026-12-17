import { describe, expect, it } from "vitest";
import { createsCycle, resolveSkill, type Skill } from "../skills";

describe("skills taxonomy", () => {
  const skills: Skill[] = [
    { id: "js", name: "JavaScript", aliases: ["ecmascript"] },
    { id: "old", name: "Flash", aliases: [], deprecatedBy: "js" },
    { id: "react", name: "React", aliases: [], parentId: "js" },
  ];

  it("resolves aliases and deprecated terms", () => {
    expect(resolveSkill(skills, "ECMAScript")?.id).toBe("js");
    expect(resolveSkill(skills, "flash")?.id).toBe("js");
  });

  it("detects a parent cycle", () => {
    expect(createsCycle(skills, "js", "react")).toBe(true);
  });
});
