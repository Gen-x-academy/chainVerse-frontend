import React, { useState } from "react";

export interface OpportunitySearchResult {
  id: string;
  title: string;
  employer: string;
  location: string;
  type: "job" | "internship" | "apprenticeship";
  skills: string[];
  salary?: string;
  deadline?: string;
  saved?: boolean;
}

export interface SavedCollection {
  id: string;
  name: string;
  opportunityIds: string[];
}

interface OpportunitySearchProps {
  onSearch: (query: string, filters: Record<string, string>) => Promise<OpportunitySearchResult[]>;
  onSave: (opportunityId: string, collectionId?: string) => Promise<void>;
  onUnsave: (opportunityId: string) => Promise<void>;
  savedCollections: SavedCollection[];
  onCreateCollection: (name: string) => Promise<SavedCollection>;
}

export function OpportunitySearch({
  onSearch,
  onSave,
  onUnsave,
  savedCollections,
  onCreateCollection,
}: OpportunitySearchProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<OpportunitySearchResult[]>([]);
  const [selected, setSelected] = useState<OpportunitySearchResult | null>(null);
  const [comparing, setComparing] = useState<OpportunitySearchResult[]>([]);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // CAREER-037: Build career opportunity search
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const r = await onSearch(query, {});
      setResults(r);
    } catch { setError("Search failed. Please try again."); }
    finally { setLoading(false); }
  };

  // CAREER-039: Add saved opportunity collections
  const handleSave = async (opp: OpportunitySearchResult) => {
    try {
      await onSave(opp.id);
      setSuccess(`Saved: ${opp.title}`);
    } catch { setError("Save failed."); }
  };

  const handleCreateCollection = async () => {
    if (!newCollectionName.trim()) { setError("Collection name required."); return; }
    setLoading(true);
    try {
      await onCreateCollection(newCollectionName.trim());
      setNewCollectionName("");
      setSuccess("Collection created.");
    } catch { setError("Failed to create collection."); }
    finally { setLoading(false); }
  };

  // CAREER-040: Build opportunity comparison workflow
  const toggleCompare = (opp: OpportunitySearchResult) => {
    setComparing((prev) =>
      prev.find((o) => o.id === opp.id)
        ? prev.filter((o) => o.id !== opp.id)
        : prev.length < 3 ? [...prev, opp] : prev
    );
  };

  return (
    <section aria-label="Career Opportunity Search">
      <h2>Career Opportunities</h2>

      {error && <p role="alert" style={{ color: "red" }}>{error}</p>}
      {success && <p role="status">{success}</p>}

      {/* CAREER-037: Search */}
      <form onSubmit={handleSearch}>
        <label htmlFor="opp-search">Search opportunities</label>
        <input
          id="opp-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={loading}
          placeholder="Title, skill, employer…"
        />
        <button type="submit" disabled={loading}>
          {loading ? "Searching…" : "Search"}
        </button>
      </form>

      {results.length === 0 && !loading && <p>No results.</p>}

      <ul aria-label="Search results">
        {results.map((opp) => (
          <li key={opp.id}>
            {/* CAREER-038: Opportunity detail experience */}
            <button
              onClick={() => setSelected(selected?.id === opp.id ? null : opp)}
              aria-expanded={selected?.id === opp.id}
            >
              {opp.title} — {opp.employer}
            </button>

            {selected?.id === opp.id && (
              <div role="region" aria-label={`Details for ${opp.title}`}>
                <p>Type: {opp.type}</p>
                <p>Location: {opp.location}</p>
                <p>Skills: {opp.skills.join(", ")}</p>
                {opp.salary && <p>Salary: {opp.salary}</p>}
                {opp.deadline && <p>Deadline: {opp.deadline}</p>}
              </div>
            )}

            <button onClick={() => handleSave(opp)}>Save</button>
            <button
              onClick={() => toggleCompare(opp)}
              aria-pressed={comparing.some((c) => c.id === opp.id)}
            >
              {comparing.some((c) => c.id === opp.id) ? "Comparing" : "Compare"}
            </button>
          </li>
        ))}
      </ul>

      {/* CAREER-040: Comparison view */}
      {comparing.length > 1 && (
        <section aria-label="Comparison view">
          <h3>Comparing</h3>
          <table>
            <thead>
              <tr>
                <th>Field</th>
                {comparing.map((o) => <th key={o.id}>{o.title}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Employer</td>
                {comparing.map((o) => <td key={o.id}>{o.employer}</td>)}
              </tr>
              <tr>
                <td>Type</td>
                {comparing.map((o) => <td key={o.id}>{o.type}</td>)}
              </tr>
            </tbody>
          </table>
        </section>
      )}

      {/* CAREER-039: Collections */}
      <div>
        <h3>Collections</h3>
        <input value={newCollectionName} onChange={(e) => setNewCollectionName(e.target.value)} placeholder="New collection name" />
        <button onClick={handleCreateCollection} disabled={loading}>Create</button>
        {savedCollections.map((c) => (
          <p key={c.id}>{c.name} ({c.opportunityIds.length} items)</p>
        ))}
      </div>
    </section>
  );
}

export default OpportunitySearch;
