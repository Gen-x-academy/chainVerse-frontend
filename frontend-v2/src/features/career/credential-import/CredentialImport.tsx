import React, { useState } from "react";

export interface ExternalCredential {
  id?: string;
  source: string;
  title: string;
  issuer: string;
  issuedAt: string;
  verificationUrl?: string;
  verified?: boolean;
  verifiedAt?: string;
  type: "readiness" | "external" | "employment_verification";
}

interface CredentialImportProps {
  candidateId: string;
  onImport: (credential: Omit<ExternalCredential, "id">) => Promise<void>;
  onVerify: (credentialId: string) => Promise<{ verified: boolean; verifiedAt: string }>;
  onIssueReadiness: (candidateId: string) => Promise<ExternalCredential>;
  onCreateEmploymentVerification: (candidateId: string, employerId: string) => Promise<ExternalCredential>;
}

export function CredentialImport({
  candidateId,
  onImport,
  onVerify,
  onIssueReadiness,
  onCreateEmploymentVerification,
}: CredentialImportProps) {
  const [source, setSource] = useState("");
  const [title, setTitle] = useState("");
  const [issuer, setIssuer] = useState("");
  const [issuedAt, setIssuedAt] = useState("");
  const [verificationUrl, setVerificationUrl] = useState("");
  const [employerId, setEmployerId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [issued, setIssued] = useState<ExternalCredential | null>(null);

  // CAREER-057: Import external learning credentials
  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!source.trim() || !title.trim() || !issuer.trim()) {
      setError("Source, title, and issuer are required.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await onImport({
        source,
        title,
        issuer,
        issuedAt,
        verificationUrl: verificationUrl || undefined,
        type: "external",
      });
      setSuccess("Credential imported successfully.");
    } catch {
      setError("Import failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // CAREER-058: Issue career readiness credentials
  const handleIssueReadiness = async () => {
    setLoading(true);
    setError(null);
    try {
      const cred = await onIssueReadiness(candidateId);
      setIssued(cred);
      setSuccess("Career readiness credential issued.");
    } catch {
      setError("Failed to issue readiness credential.");
    } finally {
      setLoading(false);
    }
  };

  // CAREER-060: Create employment verification attestations
  const handleEmploymentVerification = async () => {
    if (!employerId.trim()) { setError("Employer ID is required."); return; }
    setLoading(true);
    setError(null);
    try {
      const cred = await onCreateEmploymentVerification(candidateId, employerId);
      setIssued(cred);
      setSuccess("Employment verification attestation created.");
    } catch {
      setError("Failed to create employment verification.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section aria-label="Credential Import and Issuance">
      <h2>Manage Credentials</h2>

      {error && <p role="alert" style={{ color: "red" }}>{error}</p>}
      {success && <p role="status">{success}</p>}

      {/* CAREER-057: Import external credentials */}
      <form onSubmit={handleImport} aria-label="Import external credential">
        <h3>Import External Credential</h3>
        <div>
          <label htmlFor="cred-source">Source</label>
          <input id="cred-source" value={source} onChange={(e) => setSource(e.target.value)} disabled={loading} />
        </div>
        <div>
          <label htmlFor="cred-title">Title</label>
          <input id="cred-title" value={title} onChange={(e) => setTitle(e.target.value)} disabled={loading} />
        </div>
        <div>
          <label htmlFor="cred-issuer">Issuer</label>
          <input id="cred-issuer" value={issuer} onChange={(e) => setIssuer(e.target.value)} disabled={loading} />
        </div>
        <div>
          <label htmlFor="cred-issued-at">Issued At</label>
          <input id="cred-issued-at" type="date" value={issuedAt} onChange={(e) => setIssuedAt(e.target.value)} disabled={loading} />
        </div>
        {/* CAREER-059: Verify career credentials publicly */}
        <div>
          <label htmlFor="cred-verify-url">Public Verification URL</label>
          <input id="cred-verify-url" type="url" value={verificationUrl} onChange={(e) => setVerificationUrl(e.target.value)} disabled={loading} />
        </div>
        <button type="submit" disabled={loading}>Import</button>
      </form>

      {/* CAREER-058: Issue readiness credential */}
      <div>
        <h3>Issue Readiness Credential</h3>
        <button onClick={handleIssueReadiness} disabled={loading}>Issue Career Readiness Credential</button>
      </div>

      {/* CAREER-060: Employment verification */}
      <div>
        <h3>Employment Verification</h3>
        <label htmlFor="employer-id">Employer ID</label>
        <input id="employer-id" value={employerId} onChange={(e) => setEmployerId(e.target.value)} disabled={loading} />
        <button onClick={handleEmploymentVerification} disabled={loading}>Create Verification Attestation</button>
      </div>

      {issued && (
        <div aria-live="polite">
          <p>Issued: <strong>{issued.title}</strong> from {issued.issuer}</p>
        </div>
      )}
    </section>
  );
}

export default CredentialImport;
