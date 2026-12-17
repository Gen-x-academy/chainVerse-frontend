import { describe, expect, it } from "vitest";
import { publicView } from "../public-profile";

describe("public employer profile", () => {
  it("drops internal fields", () => {
    const view = publicView({ id: "1", tenantId: "t", state: "published", version: 1, name: "Acme", billingEmail: "x@y.z" });
    expect(view).toEqual({ name: "Acme" });
  });
});
