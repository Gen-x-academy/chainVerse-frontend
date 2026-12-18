import { apiClient } from "@/src/lib/api-client";

export const PORTFOLIO_ANALYTICS_MIN_GROUP_SIZE = 5;

export const PORTFOLIO_TRAFFIC_SOURCES = [
  "direct",
  "search",
  "social",
  "referral",
  "other",
] as const;

export type PortfolioTrafficSource = (typeof PORTFOLIO_TRAFFIC_SOURCES)[number];

type PortfolioEngagementData =
  | {
      portfolioId: string;
      kind: "view";
      source: PortfolioTrafficSource;
    }
  | {
      portfolioId: string;
      kind: "item_interaction";
      itemId: string;
    }
  | {
      portfolioId: string;
      kind: "contact_conversion";
    };

export type PortfolioEngagementObservation = PortfolioEngagementData & {
  analyticsConsent: boolean;
};

export type PortfolioEngagementEvent = PortfolioEngagementData & {
  analyticsConsent: true;
};

export interface PortfolioEngagementReport {
  /** Page-load events, not unique visitors. Null means fewer than five consented views. */
  views: number | null;
  /** Counts by coarse source category; small groups are suppressed. */
  sources: Record<PortfolioTrafficSource, number | null>;
  /** Total item-interaction events; small groups are suppressed. */
  itemInteractions: number | null;
  /** Item-level counts are returned only for groups of at least five. */
  itemInteractionsByItem: Array<{ itemId: string; count: number }>;
  /** Contact actions, not inferred unique people; small groups are suppressed. */
  contactConversions: number | null;
  hasSuppressedGroups: boolean;
}

function requireIdentifier(value: string, name: string): string {
  const identifier = value.trim();
  if (!identifier) throw new TypeError(`${name} is required`);
  return identifier;
}

/** Builds a closed-shape event; no consent means no event can be sent. */
export function buildPortfolioEngagementEvent(
  input: PortfolioEngagementData,
  analyticsConsent: boolean,
): PortfolioEngagementEvent | null {
  if (analyticsConsent !== true) return null;

  const portfolioId = requireIdentifier(input.portfolioId, "portfolioId");
  switch (input.kind) {
    case "view":
      if (!(PORTFOLIO_TRAFFIC_SOURCES as readonly string[]).includes(input.source)) {
        throw new TypeError("source must be a supported traffic category");
      }
      return {
        portfolioId,
        kind: "view",
        source: input.source,
        analyticsConsent: true,
      };
    case "item_interaction":
      return {
        portfolioId,
        kind: "item_interaction",
        itemId: requireIdentifier(input.itemId, "itemId"),
        analyticsConsent: true,
      };
    case "contact_conversion":
      return {
        portfolioId,
        kind: "contact_conversion",
        analyticsConsent: true,
      };
    default:
      throw new TypeError("kind must be a supported portfolio engagement type");
  }
}

/**
 * Collects only after explicit consent. Callers must pass a coarse source
 * category; raw referrer URLs and visitor identifiers are never accepted.
 */
export async function trackPortfolioEngagement(
  input: PortfolioEngagementData,
  analyticsConsent: boolean,
): Promise<boolean> {
  const event = buildPortfolioEngagementEvent(input, analyticsConsent);
  if (!event) return false;

  const response = await apiClient.post<{ accepted: boolean }>(
    "/career/portfolio-analytics/events",
    event,
  );
  return response.accepted;
}

function visibleCount(count: number): number | null {
  return count >= PORTFOLIO_ANALYTICS_MIN_GROUP_SIZE ? count : null;
}

/** Creates a consent-filtered, aggregate-only report for one portfolio. */
export function buildPortfolioEngagementReport(
  observations: readonly PortfolioEngagementObservation[],
  portfolioId: string,
): PortfolioEngagementReport {
  const targetId = requireIdentifier(portfolioId, "portfolioId");
  const eligible = observations.filter(
    (observation) =>
      observation.analyticsConsent === true &&
      observation.portfolioId === targetId,
  );
  const views = eligible.filter((observation) => observation.kind === "view");
  const sourceCounts = Object.fromEntries(
    PORTFOLIO_TRAFFIC_SOURCES.map((source) => [
      source,
      views.filter((view) => view.source === source).length,
    ]),
  ) as Record<PortfolioTrafficSource, number>;

  const interactions = eligible.filter(
    (observation) => observation.kind === "item_interaction",
  );
  const itemCounts = new Map<string, number>();
  for (const interaction of interactions) {
    if (interaction.kind !== "item_interaction") continue;
    itemCounts.set(
      interaction.itemId,
      (itemCounts.get(interaction.itemId) ?? 0) + 1,
    );
  }

  const itemInteractionsByItem = [...itemCounts]
    .filter(([, count]) => count >= PORTFOLIO_ANALYTICS_MIN_GROUP_SIZE)
    .map(([itemId, count]) => ({ itemId, count }))
    .sort((a, b) => b.count - a.count || a.itemId.localeCompare(b.itemId));
  const contactConversions = eligible.filter(
    (observation) => observation.kind === "contact_conversion",
  ).length;

  const sources = Object.fromEntries(
    PORTFOLIO_TRAFFIC_SOURCES.map((source) => [
      source,
      visibleCount(sourceCounts[source]),
    ]),
  ) as Record<PortfolioTrafficSource, number | null>;
  const report: PortfolioEngagementReport = {
    views: visibleCount(views.length),
    sources,
    itemInteractions: visibleCount(interactions.length),
    itemInteractionsByItem,
    contactConversions: visibleCount(contactConversions),
    hasSuppressedGroups:
      views.length < PORTFOLIO_ANALYTICS_MIN_GROUP_SIZE ||
      interactions.length < PORTFOLIO_ANALYTICS_MIN_GROUP_SIZE ||
      contactConversions < PORTFOLIO_ANALYTICS_MIN_GROUP_SIZE ||
      Object.values(sourceCounts).some(
        (count) => count > 0 && count < PORTFOLIO_ANALYTICS_MIN_GROUP_SIZE,
      ) ||
      [...itemCounts.values()].some(
        (count) => count < PORTFOLIO_ANALYTICS_MIN_GROUP_SIZE,
      ),
  };
  return report;
}

export const portfolioAnalyticsService = {
  report: (portfolioId: string): Promise<PortfolioEngagementReport> =>
    apiClient.get<PortfolioEngagementReport>(
      `/career/portfolio-analytics/${encodeURIComponent(portfolioId)}`,
    ),
};
