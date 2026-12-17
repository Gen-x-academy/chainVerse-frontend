import React, { useState } from "react";

export interface Credential {
  id: string;
  type: "internship_completion" | "employment_verification" | "skills" | "external";
  title: string;
  issuer: string;
  issuedAt: string;
  status: "active" | "revoked" | "pending_correction";
  statusListIndex?: number;
  sharedWith?: string[];
  externalSource?: string;
}

interface CareerCredentialsProps {
  credentials: Credential[];
  onRevoke: (id: string, reason: string) => Promise<void>;
  onCorrect: (id: string, correction: Partial<Credential>) => Promise<void>;
  onShare: (id: string, recipientId: string) => Promise<void>;
  onRevokeShare: (id: string, recipientId: string) => Promise<void>;
}

export function CareerCredentials({
  credentials,
  onRevoke,
  onCorrect,
  onShare,
  onRevokeShare,
}: CareerCredentialsProps) {
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revokeReason, setRevokeReason] = useState<Record<string, string>>({});
  const [shareRecipient, setShareRecipient] = useState<Record<string, string>>({});

  const handleRevoke = async (id: string) => {
    const reason = revokeReason[id]?.trim();
    if (!reason) { setError("Please enter a revocation reason."); return; }
    setLoading(id);
    setError(null);
    try {
      await onRevoke(id, reason);
    } catch { setError("Revocation failed."); }
    finally { setLoading(null); }
  };

  const handleShare = async (id: string) => {
    const recipient = shareRecipient[id]?.trim();
    if (!recipient) { setError("Please enter a recipient ID."); return; }
    setLoading(id);
    setError(null);
    try {
      await onShare(id, recipient);
    } catch { setError("Share failed."); }
    finally { setLoading(null); }
  };

  return (
    <section aria-label="Career Credentials">
      <h2>My Credentials</h2>

      {error && <p role="alert" style={{ color: "red" }}>{error}</p>}

      {credentials.length === 0 && <p>No credentials yet.</p>}

      <ul>
        {credentials.map((cred) => (
          <li key={cred.id} aria-label={`Credential: ${cred.title}`}>
            {/* CAREER-061: Internship completion attestations */}
            {/* CAREER-064: Credential status-list support */}
            <strong>{cred.title}</strong>
            <span> — {cred.type.replace(/_/g, " ")}</span>
            <span> Issued by: {cred.issuer}</span>
            <span> Status: {cred.status}</span>
            {cred.statusListIndex !== undefined && (
              <span> Status-list index: {cred.statusListIndex}</span>
            )}
            {cred.externalSource && <span> Source: {cred.externalSource}</span>}

            {/* CAREER-063: Credential sharing controls */}
            {cred.status === "active" && (
              <div>
                <label htmlFor={`share-${cred.id}`}>Share with</label>
                <input
                  id={`share-${cred.id}`}
                  type="text"
                  placeholder="Recipient ID"
                  value={shareRecipient[cred.id] ?? ""}
                  onChange={(e) =>
                    setShareRecipient((prev) => ({ ...prev, [cred.id]: e.target.value }))
                  }
                  disabled={loading === cred.id}
                />
                <button onClick={() => handleShare(cred.id)} disabled={loading === cred.id}>
                  Share
                </button>
              </div>
            )}

            {/* CAREER-062: Manage credential revocation and correction */}
            {cred.status === "active" && (
              <div>
                <label htmlFor={`revoke-${cred.id}`}>Revoke reason</label>
                <input
                  id={`revoke-${cred.id}`}
                  type="text"
                  placeholder="Reason"
                  value={revokeReason[cred.id] ?? ""}
                  onChange={(e) =>
                    setRevokeReason((prev) => ({ ...prev, [cred.id]: e.target.value }))
                  }
                  disabled={loading === cred.id}
                />
                <button onClick={() => handleRevoke(cred.id)} disabled={loading === cred.id}>
                  Revoke
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default CareerCredentials;
