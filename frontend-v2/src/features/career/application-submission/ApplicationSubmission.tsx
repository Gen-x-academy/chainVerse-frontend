import React, { useState, useRef } from "react";

export interface ApplicationFile {
  id: string;
  name: string;
  size: number;
  type: string;
}

export interface Application {
  id?: string;
  opportunityId: string;
  candidateId: string;
  coverLetter: string;
  files: ApplicationFile[];
  status: "submitted" | "withdrawn" | "pending";
  submittedAt?: string;
  withdrawnAt?: string;
  withdrawalReason?: string;
}

interface ApplicationSubmissionProps {
  opportunityId: string;
  candidateId: string;
  existingApplication?: Application;
  onSubmit: (data: Omit<Application, "id" | "submittedAt">) => Promise<void>;
  onWithdraw: (id: string, reason: string) => Promise<void>;
}

export function ApplicationSubmission({
  opportunityId,
  candidateId,
  existingApplication,
  onSubmit,
  onWithdraw,
}: ApplicationSubmissionProps) {
  const [coverLetter, setCoverLetter] = useState(existingApplication?.coverLetter ?? "");
  const [files, setFiles] = useState<ApplicationFile[]>(existingApplication?.files ?? []);
  const [withdrawReason, setWithdrawReason] = useState("");
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const submitLock = useRef(false);

  // CAREER-049: Submit applications atomically (idempotency lock)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLock.current) return;
    submitLock.current = true;
    setLoading(true);
    setError(null);
    try {
      await onSubmit({ opportunityId, candidateId, coverLetter, files, status: "submitted" });
      setSuccess("Application submitted successfully.");
    } catch {
      setError("Submission failed. Please try again.");
    } finally {
      setLoading(false);
      submitLock.current = false;
    }
  };

  // CAREER-051: Support application withdrawal
  const handleWithdraw = async () => {
    if (!existingApplication?.id || !withdrawReason.trim()) {
      setError("Please provide a reason for withdrawal.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await onWithdraw(existingApplication.id, withdrawReason);
      setSuccess("Application withdrawn.");
      setShowWithdraw(false);
    } catch {
      setError("Withdrawal failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // CAREER-050: Manage application evidence files
  const handleFileAdd = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFiles((prev) => [
      ...prev,
      { id: `${Date.now()}`, name: f.name, size: f.size, type: f.type },
    ]);
  };

  const handleFileRemove = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const isSubmitted = existingApplication?.status === "submitted";

  return (
    <section aria-label="Job Application">
      <h2>Apply for Opportunity</h2>

      {error && <p role="alert" style={{ color: "red" }}>{error}</p>}
      {success && <p role="status">{success}</p>}

      {/* CAREER-052: Build candidate application tracker */}
      {isSubmitted && (
        <div aria-label="Application status">
          <p>Status: <strong>{existingApplication?.status}</strong></p>
          {existingApplication?.submittedAt && (
            <p>Submitted: {existingApplication.submittedAt}</p>
          )}
          <button onClick={() => setShowWithdraw(true)}>Withdraw Application</button>
        </div>
      )}

      {showWithdraw && (
        <div role="dialog" aria-label="Withdraw application">
          <label htmlFor="withdraw-reason">Reason for withdrawal</label>
          <textarea
            id="withdraw-reason"
            value={withdrawReason}
            onChange={(e) => setWithdrawReason(e.target.value)}
          />
          <button onClick={handleWithdraw} disabled={loading}>Confirm Withdrawal</button>
          <button onClick={() => setShowWithdraw(false)}>Cancel</button>
        </div>
      )}

      {!isSubmitted && (
        <form onSubmit={handleSubmit}>
          <div>
            <label htmlFor="cover-letter">Cover Letter</label>
            <textarea
              id="cover-letter"
              value={coverLetter}
              onChange={(e) => setCoverLetter(e.target.value)}
              disabled={loading}
            />
          </div>

          <div>
            <label htmlFor="file-upload">Evidence Files</label>
            <input id="file-upload" type="file" onChange={handleFileAdd} disabled={loading} />
            <ul>
              {files.map((f) => (
                <li key={f.id}>
                  {f.name}
                  <button type="button" onClick={() => handleFileRemove(f.id)}>Remove</button>
                </li>
              ))}
            </ul>
          </div>

          <button type="submit" disabled={loading}>
            {loading ? "Submitting…" : "Submit Application"}
          </button>
        </form>
      )}
    </section>
  );
}

export default ApplicationSubmission;
