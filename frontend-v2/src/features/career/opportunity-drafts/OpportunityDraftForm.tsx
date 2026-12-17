import React, { useState } from "react";

export type OpportunityType = "job" | "internship" | "apprenticeship";

export interface OpportunityDraft {
  id?: string;
  type: OpportunityType;
  title: string;
  description: string;
  terms?: string;
  termsVersion?: number;
  status: "draft" | "published";
  createdAt?: string;
  updatedAt?: string;
}

interface OpportunityDraftFormProps {
  opportunityType: OpportunityType;
  initialDraft?: Partial<OpportunityDraft>;
  onSave: (draft: OpportunityDraft) => Promise<void>;
}

export function OpportunityDraftForm({
  opportunityType,
  initialDraft,
  onSave,
}: OpportunityDraftFormProps) {
  const [title, setTitle] = useState(initialDraft?.title ?? "");
  const [description, setDescription] = useState(
    initialDraft?.description ?? ""
  );
  const [terms, setTerms] = useState(initialDraft?.terms ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await onSave({
        type: opportunityType,
        title: title.trim(),
        description: description.trim(),
        terms: terms.trim() || undefined,
        status: "draft",
      });
      setSuccess(true);
    } catch {
      setError("Failed to save draft. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} aria-label={`Create ${opportunityType} draft`}>
      <h2>
        {opportunityType === "job" && "Create Job Opportunity Draft"}
        {opportunityType === "internship" && "Create Internship Opportunity Draft"}
        {opportunityType === "apprenticeship" && "Create Apprenticeship Opportunity"}
      </h2>

      {error && <p role="alert" style={{ color: "red" }}>{error}</p>}
      {success && <p role="status">Draft saved successfully.</p>}

      <div>
        <label htmlFor="opp-title">Title</label>
        <input
          id="opp-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={loading}
          required
        />
      </div>

      <div>
        <label htmlFor="opp-description">Description</label>
        <textarea
          id="opp-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={loading}
        />
      </div>

      {/* Terms versioning for CAREER-032 */}
      <div>
        <label htmlFor="opp-terms">Terms (optional)</label>
        <textarea
          id="opp-terms"
          value={terms}
          onChange={(e) => setTerms(e.target.value)}
          disabled={loading}
        />
      </div>

      <button type="submit" disabled={loading}>
        {loading ? "Saving…" : "Save Draft"}
      </button>
    </form>
  );
}

export default OpportunityDraftForm;
