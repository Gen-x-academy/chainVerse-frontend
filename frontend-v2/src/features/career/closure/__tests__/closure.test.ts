import { describe, expect, it } from "vitest";
import { closureBlockers } from "../closure";

describe("workspace closure", () => {
  const clear = {
    id: "1", tenantId: "t", state: "exported", version: 1,
    openOpportunities: 0, activeApplications: 0, pendingOffers: 0, activePlacements: 0, unsettledPayments: 0,
  };

  it("blocks on obligations and on unchecked counts", () => {
    expect(closureBlockers(clear)).toEqual([]);
    expect(closureBlockers({ ...clear, pendingOffers: 2 })).toEqual(["2 pending offers"]);
    expect(closureBlockers({ ...clear, unsettledPayments: undefined })).toHaveLength(1);
  });
});
