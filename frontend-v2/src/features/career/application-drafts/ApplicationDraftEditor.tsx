import React, { useState, useEffect, useRef } from "react";

export interface ApplicationDraft {
  id?: string;
  opportunityId: string;
  candidateId: string;
  coverLetter: string;
  answers: Record<string, string>;
  savedAt?: string;
  eligibilityChecked?: boolean;
  eligibilityErrors?: string[];
}

interface ApplicationDraftEditorProps {
  opportunityId: string;
  candidateId: string;
  initialDraft?: Partial<ApplicationDraft>;
  onSave: (draft: ApplicationDraft) => Promise<void>;
  onEligibilityCheck: (candidateId: string, opportunityId: string) => Promise<{ eligible: boolean; errors: string[] }>;
  rateLimitHint?: boolean;
}

export function ApplicationDraftEditor({
  opportunityId,
  candidateId,
  initialDraft,
  onSave,
  onEligibilityCheck,
  rateLimitHint,
}: ApplicationDraftEditorProps) {
  const [coverLetter, setCoverLetter] = useState(initialDraft?.coverLetter ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(initialDraft?.savedAt ?? null);
  const [eligibility, setEligibility] = useState<{ eligible: boolean; errors: string[] } | null>(null);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // CAREER-047: Autosave application revisions
  useEffect(() => {
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(async () => {
      if (!coverLetter.trim()) return;
      try {
        await onSave({ opportunityId, candidateId, coverLetter, answers: {}, savedAt: new Date().toISOString() });
        setSavedAt(new Date().toLocaleTimeString());
      } catch {
        // silent autosave failure
      }
    }, 2000);
    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    };
  }, [coverLetter]);

  // CAREER-048: Run application eligibility preflight
  const checkEligibility = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await onEligibilityCheck(candidateId, opportunityId);
      setEligibility(result);
    } catch {
      setError("Eligibility check failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // CAREER-045: Protect career discovery from scraping (rate-limit hint in UI)
  const handleManualSave = async () => {
    if (rateLimitHint) {
      setError("Too many requests. Please wait a moment.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await onSave({ opportunityId, candidateId, coverLetter, answers: {}, savedAt: new Date().toISOString() });
      setSavedAt(new Date().toLocaleTimeString());
    } catch {
      setError("Save failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section aria-label="Application Draft Editor">
      <h2>Draft Application</h2>

      {error && <p role="alert" style={{ color: "red" }}>{error}</p>}
      {savedAt && <p role="status" aria-live="polite">Auto-saved at {savedAt}</p>}

      {/* CAREER-048: Eligibility preflight */}
      {eligibility && !eligibility.eligible && (
        <div role="alert">
          <p>You are not eligible to apply:</p>
          <ul>{eligibility.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </div>
      )}
      {eligibility?.eligible && <p role="status">You are eligible to apply.</p>}

      {/* CAREER-046: Create job application drafts */}
      <form onSubmit={(e) => { e.preventDefault(); handleManualSave(); }}>
        <div>
          <label htmlFor="draft-cover-letter">Cover Letter</label>
          <textarea
            id="draft-cover-letter"
            value={coverLetter}
            onChange={(e) => setCoverLetter(e.target.value)}
            disabled={loading}
            rows={8}
          />
        </div>

        <div style={{ display: "flex", gap: "8px" }}>
          <button type="submit" disabled={loading}>
            {loading ? "Saving…" : "Save Draft"}
          </button>
          <button type="button" onClick={checkEligibility} disabled={loading}>
            Check Eligibility
          </button>
        </div>
      </form>
    </section>
  );
}

export default ApplicationDraftEditor;
