import React, { useState } from "react";

export interface CareerOpportunity {
  id: string;
  title: string;
  employer: string;
  type: "job" | "internship" | "apprenticeship";
  location: string;
  skills: string[];
  matchScore?: number;
  matchReason?: string;
}

export interface SearchSubscription {
  id?: string;
  query: string;
  filters: Record<string, string>;
  notifyByEmail: boolean;
}

interface CareerDiscoveryProps {
  opportunities: CareerOpportunity[];
  onSearch: (query: string, filters: Record<string, string>) => Promise<CareerOpportunity[]>;
  onSubscribe: (subscription: Omit<SearchSubscription, "id">) => Promise<void>;
  onFeedback: (opportunityId: string, relevant: boolean) => Promise<void>;
}

export function CareerDiscovery({
  opportunities: initialOpportunities,
  onSearch,
  onSubscribe,
  onFeedback,
}: CareerDiscoveryProps) {
  const [opportunities, setOpportunities] = useState(initialOpportunities);
  const [query, setQuery] = useState("");
  const [employerFilter, setEmployerFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subscribeEmail, setSubscribeEmail] = useState(false);
  const [subscribed, setSubscribed] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const filters: Record<string, string> = {};
      if (employerFilter) filters.employer = employerFilter;
      const results = await onSearch(query, filters);
      setOpportunities(results);
    } catch {
      setError("Search failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // CAREER-043: Add career search subscriptions
  const handleSubscribe = async () => {
    setLoading(true);
    setError(null);
    try {
      await onSubscribe({ query, filters: employerFilter ? { employer: employerFilter } : {}, notifyByEmail: subscribeEmail });
      setSubscribed(true);
    } catch {
      setError("Subscription failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // CAREER-044: Add discovery feedback controls
  const handleFeedback = async (id: string, relevant: boolean) => {
    try {
      await onFeedback(id, relevant);
    } catch {
      // silent
    }
  };

  return (
    <section aria-label="Career Discovery">
      <h2>Find Career Opportunities</h2>

      {error && <p role="alert" style={{ color: "red" }}>{error}</p>}

      {/* CAREER-042: Create employer directory search */}
      <form onSubmit={handleSearch} aria-label="Search opportunities">
        <div>
          <label htmlFor="career-search-query">Search</label>
          <input
            id="career-search-query"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Job title, skill, keyword…"
            disabled={loading}
          />
        </div>
        <div>
          <label htmlFor="employer-filter">Employer</label>
          <input
            id="employer-filter"
            type="text"
            value={employerFilter}
            onChange={(e) => setEmployerFilter(e.target.value)}
            placeholder="Filter by employer"
            disabled={loading}
          />
        </div>
        <button type="submit" disabled={loading}>
          {loading ? "Searching…" : "Search"}
        </button>
      </form>

      {/* CAREER-043: Subscribe to search */}
      <div>
        <label>
          <input
            type="checkbox"
            checked={subscribeEmail}
            onChange={(e) => setSubscribeEmail(e.target.checked)}
          />
          Notify me by email
        </label>
        <button onClick={handleSubscribe} disabled={loading || subscribed}>
          {subscribed ? "Subscribed" : "Save Search Alert"}
        </button>
      </div>

      {opportunities.length === 0 && !loading && <p>No opportunities found.</p>}

      <ul aria-label="Opportunities list">
        {opportunities.map((opp) => (
          <li key={opp.id}>
            <strong>{opp.title}</strong> at {opp.employer}
            <span> ({opp.type})</span>
            {/* CAREER-041: Recommend opportunities explainably */}
            {opp.matchScore !== undefined && (
              <span> Match: {opp.matchScore}% — {opp.matchReason}</span>
            )}
            <span> Skills: {opp.skills.join(", ")}</span>
            {/* CAREER-044: Discovery feedback */}
            <div>
              <button aria-label="Mark as relevant" onClick={() => handleFeedback(opp.id, true)}>👍</button>
              <button aria-label="Mark as not relevant" onClick={() => handleFeedback(opp.id, false)}>👎</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default CareerDiscovery;
