import React, { useState } from "react";

export interface ApplicationQueueItem {
  id: string;
  candidateName: string;
  role: string;
  status: "pending" | "reviewed" | "shortlisted" | "rejected";
  priority: "high" | "medium" | "low";
  skills: string[];
  appliedAt: string;
  assignedTo?: string;
  dueDate?: string;
}

interface RecruiterApplicationQueueProps {
  items: ApplicationQueueItem[];
  onStatusChange: (id: string, status: ApplicationQueueItem["status"]) => Promise<void>;
  onAssign: (id: string, recruiterId: string) => Promise<void>;
}

export function RecruiterApplicationQueue({
  items,
  onStatusChange,
  onAssign,
}: RecruiterApplicationQueueProps) {
  const [filter, setFilter] = useState<ApplicationQueueItem["status"] | "all">("all");
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = filter === "all" ? items : items.filter((i) => i.status === filter);

  const handleStatusChange = async (id: string, status: ApplicationQueueItem["status"]) => {
    setLoading(id);
    setError(null);
    try {
      await onStatusChange(id, status);
    } catch {
      setError("Failed to update status. Please try again.");
    } finally {
      setLoading(null);
    }
  };

  return (
    <section aria-label="Recruiter Application Queue">
      <h2>Application Queue</h2>

      {error && <p role="alert" style={{ color: "red" }}>{error}</p>}

      {/* CAREER-055: Fair application screening controls */}
      <div role="toolbar" aria-label="Queue filters">
        {(["all", "pending", "reviewed", "shortlisted", "rejected"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            aria-pressed={filter === s}
          >
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      {filtered.length === 0 && <p>No applications in this queue.</p>}

      <ul aria-label="Application list">
        {filtered.map((item) => (
          <li key={item.id} aria-label={`Application from ${item.candidateName}`}>
            <strong>{item.candidateName}</strong> — {item.role}
            <span> Priority: {item.priority}</span>
            {item.dueDate && <span> Due: {item.dueDate}</span>}
            {/* CAREER-056: Verified skills passport */}
            <span> Skills: {item.skills.join(", ")}</span>

            {/* CAREER-054: Record structured application decisions */}
            <select
              aria-label={`Change status for ${item.candidateName}`}
              value={item.status}
              disabled={loading === item.id}
              onChange={(e) =>
                handleStatusChange(item.id, e.target.value as ApplicationQueueItem["status"])
              }
            >
              <option value="pending">Pending</option>
              <option value="reviewed">Reviewed</option>
              <option value="shortlisted">Shortlisted</option>
              <option value="rejected">Rejected</option>
            </select>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default RecruiterApplicationQueue;
