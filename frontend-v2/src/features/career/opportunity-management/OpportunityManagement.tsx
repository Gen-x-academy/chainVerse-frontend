import React, { useState } from "react";

export interface ApplicationFormQuestion {
  id: string;
  label: string;
  type: "text" | "textarea" | "select";
  options?: string[];
  required: boolean;
}

export interface Opportunity {
  id: string;
  title: string;
  capacity: number;
  enrolledCount: number;
  deadline: string;
  status: "draft" | "pending_approval" | "published" | "closed";
  applicationForm: ApplicationFormQuestion[];
  moderationFlags?: string[];
}

interface OpportunityManagementProps {
  opportunity: Opportunity;
  onApprove: (id: string) => Promise<void>;
  onReject: (id: string, reason: string) => Promise<void>;
  onModerate: (id: string, flags: string[]) => Promise<void>;
  onUpdateForm: (id: string, questions: ApplicationFormQuestion[]) => Promise<void>;
}

export function OpportunityManagement({
  opportunity,
  onApprove,
  onReject,
  onModerate,
  onUpdateForm,
}: OpportunityManagementProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [flagInput, setFlagInput] = useState("");
  const [questions, setQuestions] = useState<ApplicationFormQuestion[]>(opportunity.applicationForm);

  const isFull = opportunity.enrolledCount >= opportunity.capacity;
  const isPastDeadline = new Date(opportunity.deadline) < new Date();

  // CAREER-034: Add opportunity approval workflow
  const handleApprove = async () => {
    setLoading(true);
    setError(null);
    try {
      await onApprove(opportunity.id);
      setSuccess("Opportunity approved.");
    } catch { setError("Approval failed."); }
    finally { setLoading(false); }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) { setError("Rejection reason required."); return; }
    setLoading(true);
    setError(null);
    try {
      await onReject(opportunity.id, rejectReason);
      setSuccess("Opportunity rejected.");
    } catch { setError("Rejection failed."); }
    finally { setLoading(false); }
  };

  // CAREER-036: Moderate opportunity content
  const handleModerate = async () => {
    if (!flagInput.trim()) { setError("Enter at least one flag."); return; }
    setLoading(true);
    setError(null);
    try {
      await onModerate(opportunity.id, flagInput.split(",").map((f) => f.trim()));
      setSuccess("Flags applied.");
    } catch { setError("Moderation failed."); }
    finally { setLoading(false); }
  };

  // CAREER-033: Configure opportunity application forms
  const addQuestion = () => {
    setQuestions((prev) => [
      ...prev,
      { id: `q${Date.now()}`, label: "", type: "text", required: false },
    ]);
  };

  const saveForm = async () => {
    setLoading(true);
    setError(null);
    try {
      await onUpdateForm(opportunity.id, questions);
      setSuccess("Form saved.");
    } catch { setError("Form save failed."); }
    finally { setLoading(false); }
  };

  return (
    <section aria-label="Opportunity Management">
      <h2>{opportunity.title}</h2>

      {error && <p role="alert" style={{ color: "red" }}>{error}</p>}
      {success && <p role="status">{success}</p>}

      {/* CAREER-035: Manage opportunity capacity and deadlines */}
      <dl>
        <dt>Status</dt><dd>{opportunity.status}</dd>
        <dt>Capacity</dt><dd>{opportunity.enrolledCount} / {opportunity.capacity}{isFull ? " (Full)" : ""}</dd>
        <dt>Deadline</dt><dd>{opportunity.deadline}{isPastDeadline ? " (Past)" : ""}</dd>
      </dl>

      {/* CAREER-034: Approval workflow */}
      {opportunity.status === "pending_approval" && (
        <div>
          <button onClick={handleApprove} disabled={loading}>Approve</button>
          <label htmlFor="reject-reason">Reject reason</label>
          <input id="reject-reason" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} disabled={loading} />
          <button onClick={handleReject} disabled={loading}>Reject</button>
        </div>
      )}

      {/* CAREER-036: Content moderation */}
      <div>
        <label htmlFor="flag-input">Moderation flags (comma-separated)</label>
        <input id="flag-input" value={flagInput} onChange={(e) => setFlagInput(e.target.value)} disabled={loading} />
        <button onClick={handleModerate} disabled={loading}>Apply Flags</button>
      </div>

      {/* CAREER-033: Application form configuration */}
      <div>
        <h3>Application Form</h3>
        {questions.map((q, i) => (
          <div key={q.id}>
            <input
              aria-label={`Question ${i + 1} label`}
              value={q.label}
              onChange={(e) => {
                const updated = [...questions];
                updated[i] = { ...q, label: e.target.value };
                setQuestions(updated);
              }}
              placeholder="Question label"
            />
          </div>
        ))}
        <button type="button" onClick={addQuestion}>Add Question</button>
        <button type="button" onClick={saveForm} disabled={loading}>Save Form</button>
      </div>
    </section>
  );
}

export default OpportunityManagement;
