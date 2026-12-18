import { describe, expect, it } from "vitest";
import {
  buildPortfolioEngagementEvent,
  buildPortfolioEngagementReport,
  type PortfolioEngagementObservation,
} from "./portfolio-analytics";

describe("portfolio engagement analytics (CAREER-072)", () => {
  it("does not construct or collect events without explicit analytics consent", () => {
    expect(
      buildPortfolioEngagementEvent(
        { portfolioId: "portfolio-1", kind: "view", source: "direct" },
        false,
      ),
    ).toBeNull();
  });

  it("limits event payloads to portfolio activity and coarse source categories", () => {
    const input = {
      portfolioId: "portfolio-1",
      kind: "view" as const,
      source: "search" as const,
      referrer: "https://search.example/query?email=private@example.com",
      visitorId: "visitor-123",
    };
    expect(
      buildPortfolioEngagementEvent(input, true),
    ).toEqual({
      portfolioId: "portfolio-1",
      kind: "view",
      source: "search",
      analyticsConsent: true,
    });
  });

  it("reports consented aggregate metrics and suppresses small groups", () => {
    const observations: PortfolioEngagementObservation[] = [
      ...Array.from({ length: 5 }, () => ({
        portfolioId: "portfolio-1",
        kind: "view" as const,
        source: "direct" as const,
        analyticsConsent: true,
      })),
      ...Array.from({ length: 2 }, () => ({
        portfolioId: "portfolio-1",
        kind: "view" as const,
        source: "search" as const,
        analyticsConsent: true,
      })),
      ...Array.from({ length: 5 }, () => ({
        portfolioId: "portfolio-1",
        kind: "item_interaction" as const,
        itemId: "project-1",
        analyticsConsent: true,
      })),
      ...Array.from({ length: 2 }, () => ({
        portfolioId: "portfolio-1",
        kind: "contact_conversion" as const,
        analyticsConsent: true,
      })),
      {
        portfolioId: "portfolio-1",
        kind: "contact_conversion",
        analyticsConsent: false,
      },
      {
        portfolioId: "portfolio-2",
        kind: "view",
        source: "direct",
        analyticsConsent: true,
      },
    ];

    expect(buildPortfolioEngagementReport(observations, "portfolio-1")).toEqual({
      views: 7,
      sources: {
        direct: 5,
        search: null,
        social: null,
        referral: null,
        other: null,
      },
      itemInteractions: 5,
      itemInteractionsByItem: [{ itemId: "project-1", count: 5 }],
      contactConversions: null,
      hasSuppressedGroups: true,
    });
  });

  it("returns empty aggregates when all observations lack consent", () => {
    const report = buildPortfolioEngagementReport(
      [
        {
          portfolioId: "portfolio-1",
          kind: "view",
          source: "direct",
          analyticsConsent: false,
        },
      ],
      "portfolio-1",
    );

    expect(report.views).toBeNull();
    expect(report.sources.direct).toBeNull();
    expect(report.itemInteractions).toBeNull();
    expect(report.contactConversions).toBeNull();
  });
});
