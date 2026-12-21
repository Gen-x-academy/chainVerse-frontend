"use client";

import React, { useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { careerApi } from "@/src/features/career/shared/api";
import {
  CareerWorkflowError,
  isRoleAllowed,
  newIdempotencyKey,
} from "@/src/features/career/shared/career-guards";
import {
  AccessibleDialog,
  CapstoneConflictState,
  CapstoneEmptyState,
  CapstoneErrorState,
  CapstoneLoadingState,
  CapstonePermissionDeniedState,
  CapstoneSuccessState,
  LiveStatusRegion,
  OfflineBanner,
  useOnlineStatus,
} from "@/src/features/career/shared/CareerUiPrimitives";
import type { CareerActor } from "@/src/features/career/shared/workflow";
import {
  buildConsentPreview,
  CLAIM_LABELS,
  isReferenceRequestExpired,
  type ReferenceClaimKey,
  type ReferenceRequest,
} from "@/src/features/career/references/requests/types";
import {
  referenceAttestationsApi,
  type ReferenceAttestationsApiClient,
} from "./api/referenceAttestations";
import {
  buildAttestationIntent,
  canRevokeAttestation,
  CLAIM_RATINGS,
  CLAIM_RATING_LABELS,
  isAssignedVerifiedReferee,
  isAttestationExpired,
  makeAttestationIntent,
  REFEREE_ROLE_ALLOWLIST,
  RELATIONSHIP_CONTEXTS,
  RELATIONSHIP_LABELS,
  REUSE_POLICIES,
  REUSE_POLICY_LABELS,
  ATTESTATION_STATUS_LABELS,
  validateAttestationInput,
  type AttestationValidationErrors,
  type ClaimRating,
  type ReferenceAttestation,
  type RelationshipContext,
  type ReusePolicy,
} from "./types";

interface ReferenceAttestationsViewProps {
  api?: ReferenceAttestationsApiClient;
  actorOverride?: CareerActor | null;
  initialRequests?: ReferenceRequest[];
  initialAttestations?: ReferenceAttestation[];
  now?: () => string;
}

const STATUS_STYLES: Readonly<Record<ReferenceAttestation["status"], string>> = {
  accepted: "bg-emerald-100 text-emerald-900",
  declined: "bg-red-100 text-red-900",
  revoked: "bg-slate-100 text-slate-700",
  expired: "bg-slate-100 text-slate-700",
};

export function ReferenceAttestationsView({
  api = referenceAttestationsApi,
  actorOverride,
  initialRequests,
  initialAttestations,
  now = () => new Date().toISOString(),
}: ReferenceAttestationsViewProps) {
  const headingId = useId();
  const online = useOnlineStatus();
  const queryClient = useQueryClient();

  const sessionQuery = useQuery({
    queryKey: ["career", "session"],
    queryFn: careerApi.session,
    enabled: actorOverride === undefined,
  });

  const actor = actorOverride !== undefined ? actorOverride : sessionQuery.data ?? null;
  const authorized = isRoleAllowed(actor, REFEREE_ROLE_ALLOWLIST);

  const requestsQuery = useQuery({
    queryKey: ["career", "reference-attestations", "requests", actor?.tenantId ?? "", actor?.id ?? ""],
    queryFn: () => api.listAssignedRequests(actor!.tenantId, actor!.id),
    enabled: Boolean(actor?.tenantId && actor?.id && authorized && initialRequests === undefined),
    initialData: initialRequests,
  });

  const attestationsQuery = useQuery({
    queryKey: ["career", "reference-attestations", "list", actor?.tenantId ?? "", actor?.id ?? ""],
    queryFn: () => api.listAttestations(actor!.tenantId, actor!.id),
    enabled: Boolean(
      actor?.tenantId && actor?.id && authorized && initialAttestations === undefined,
    ),
    initialData: initialAttestations,
  });

  const requests = (requestsQuery.data ?? []).filter(
    (request) =>
      request.tenantId === actor?.tenantId &&
      request.refereeId === actor?.id &&
      request.candidateId !== actor?.id,
  );
  const attestations = (attestationsQuery.data ?? []).filter(
    (item) => item.tenantId === actor?.tenantId && item.issuerId === actor?.id,
  );

  const [activeRequest, setActiveRequest] = useState<ReferenceRequest | null>(null);
  const [mode, setMode] = useState<"accept" | "decline">("accept");
  const [relationshipContext, setRelationshipContext] = useState<RelationshipContext>("peer");
  const [relationshipNote, setRelationshipNote] = useState("");
  const [claimAnswers, setClaimAnswers] = useState<
    Partial<Record<ReferenceClaimKey, ClaimRating>>
  >({});
  const [reusePolicy, setReusePolicy] = useState<ReusePolicy>("same_purpose");
  const [expiresAt, setExpiresAt] = useState("");
  const [signatureConfirmed, setSignatureConfirmed] = useState(false);
  const [declineReason, setDeclineReason] = useState("");
  const [fieldErrors, setFieldErrors] = useState<AttestationValidationErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const idempotencyKeys = useRef(new Map<string, string>());

  const getKey = (intent: string) => {
    const existing = idempotencyKeys.current.get(intent);
    if (existing) return existing;
    const key = newIdempotencyKey();
    idempotencyKeys.current.set(intent, key);
    return key;
  };

  const refresh = async () => {
    setConflictMessage(null);
    await queryClient.invalidateQueries({
      queryKey: ["career", "reference-attestations"],
    });
  };

  const openDialog = (request: ReferenceRequest, dialogMode: "accept" | "decline") => {
    setActiveRequest(request);
    setMode(dialogMode);
    setRelationshipContext("peer");
    setRelationshipNote("");
    setClaimAnswers({});
    setReusePolicy(request.purpose === "opportunity" ? "no_reuse" : "same_purpose");
    setExpiresAt(request.expiresAt);
    setSignatureConfirmed(false);
    setDeclineReason("");
    setFieldErrors({});
    setFormError(null);
  };

  const closeDialog = () => {
    setActiveRequest(null);
    setFieldErrors({});
    setFormError(null);
  };

  const setClaimRating = (claim: ReferenceClaimKey, rating: ClaimRating) => {
    setClaimAnswers((current) => ({ ...current, [claim]: rating }));
    setFieldErrors((current) => ({ ...current, claims: undefined }));
    setFormError(null);
  };

  const handleAccept = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!actor || !activeRequest || isSubmitting) return;
    if (!online) {
      setFormError("You are offline. Reconnect before signing your attestation.");
      return;
    }
    if (!signatureConfirmed) {
      setFieldErrors((current) => ({
        ...current,
        signature: `Confirm that you sign version ${activeRequest.version} exactly as shown.`,
      }));
      setFormError("Please confirm your signature for this exact version.");
      return;
    }

    const claims = activeRequest.requestedClaims.map((claim) => ({
      claim,
      rating: claimAnswers[claim],
    }));
    const missingRating = claims.some((item) => !item.rating);
    if (missingRating) {
      setFieldErrors((current) => ({
        ...current,
        claims: "Answer every requested claim before signing.",
      }));
      setFormError("Answer every requested claim before signing.");
      return;
    }

    const issuedAt = now();
    const input = {
      tenantId: actor.tenantId,
      requestId: activeRequest.id,
      subjectCandidateId: activeRequest.candidateId,
      issuerId: actor.id,
      issuerLabel: activeRequest.refereeLabel,
      relationshipContext,
      relationshipNote: relationshipNote.trim(),
      claims: claims as { claim: ReferenceClaimKey; rating: ClaimRating }[],
      purpose: activeRequest.purpose,
      opportunityId: activeRequest.opportunityId,
      sourceRequestVersion: activeRequest.version,
      reusePolicy,
      issuedAt,
      expiresAt,
    };

    const errors = validateAttestationInput(input, activeRequest, issuedAt);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError("Please fix the highlighted fields before signing.");
      return;
    }

    const signedIntent = makeAttestationIntent(input);
    const intent = `attest:${activeRequest.id}:${activeRequest.version}`;
    setIsSubmitting(true);
    setFormError(null);
    try {
      await api.recordAttestation({ ...input, signedIntent, request: activeRequest }, {
        actorId: actor.id,
        idempotencyKey: getKey(intent),
        expectedVersion: activeRequest.version,
        timestamp: issuedAt,
      });
      idempotencyKeys.current.delete(intent);
      setStatusMessage(`Attestation signed for reference request ${activeRequest.id}.`);
      setActiveRequest(null);
      await refresh();
    } catch (error) {
      if (
        error instanceof CareerWorkflowError &&
        (error.code === "STALE_VERSION" || error.code === "CONFLICT")
      ) {
        setConflictMessage(error.message);
        setActiveRequest(null);
      } else {
        setFormError(error instanceof Error ? error.message : "Could not record attestation.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDecline = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!actor || !activeRequest || isSubmitting) return;
    if (!online) {
      setFormError("You are offline. Reconnect before declining consent.");
      return;
    }
    if (!declineReason.trim()) {
      setFormError("Give a short reason for declining consent.");
      return;
    }
    const intent = `decline:${activeRequest.id}:${activeRequest.version}`;
    setIsSubmitting(true);
    setFormError(null);
    try {
      await api.declineAttestation(activeRequest.id, actor.tenantId, declineReason, {
        actorId: actor.id,
        idempotencyKey: getKey(intent),
        expectedVersion: activeRequest.version,
      });
      idempotencyKeys.current.delete(intent);
      setStatusMessage(`Consent declined for reference request ${activeRequest.id}.`);
      setActiveRequest(null);
      await refresh();
    } catch (error) {
      if (
        error instanceof CareerWorkflowError &&
        (error.code === "STALE_VERSION" || error.code === "CONFLICT")
      ) {
        setConflictMessage(error.message);
        setActiveRequest(null);
      } else {
        setFormError(error instanceof Error ? error.message : "Could not decline consent.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevoke = async (attestation: ReferenceAttestation) => {
    if (!actor || !canRevokeAttestation(actor, attestation, now()) || isSubmitting) return;
    if (!online) {
      setFormError("You are offline. Reconnect before revoking an attestation.");
      return;
    }
    const intent = `revoke-attestation:${attestation.id}:${attestation.version}`;
    setIsSubmitting(true);
    setFormError(null);
    try {
      await api.revokeAttestation(attestation.id, actor.tenantId, {
        actorId: actor.id,
        idempotencyKey: getKey(intent),
        expectedVersion: attestation.version,
      });
      idempotencyKeys.current.delete(intent);
      setStatusMessage(`Attestation ${attestation.id} revoked.`);
      await refresh();
    } catch (error) {
      if (
        error instanceof CareerWorkflowError &&
        (error.code === "STALE_VERSION" || error.code === "CONFLICT")
      ) {
        setConflictMessage(error.message);
      } else {
        setFormError(error instanceof Error ? error.message : "Could not revoke attestation.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (actorOverride === undefined && sessionQuery.isLoading) {
    return <CapstoneLoadingState label="Verifying referee access..." />;
  }

  if (!actor || !authorized) {
    return (
      <CapstonePermissionDeniedState message="Only verified referees can record consent and attestations." />
    );
  }

  const activePreview = activeRequest
    ? buildConsentPreview({
        purpose: activeRequest.purpose,
        requestedClaims: activeRequest.requestedClaims,
        visibility: activeRequest.visibility,
        expiresAt: activeRequest.expiresAt,
        reminderDays: activeRequest.reminderDays,
        opportunityId: activeRequest.opportunityId,
      })
    : null;

  const signaturePreview =
    activeRequest && activePreview
      ? buildAttestationIntent({
          tenantId: actor.tenantId,
          requestId: activeRequest.id,
          subjectCandidateId: activeRequest.candidateId,
          issuerId: actor.id,
          relationshipContext,
          claims: activeRequest.requestedClaims.map((claim) => ({
            claim,
            rating: claimAnswers[claim] ?? "neutral",
          })),
          purpose: activeRequest.purpose,
          opportunityId: activeRequest.opportunityId,
          sourceRequestVersion: activeRequest.version,
          issueTime: now(),
          expiresAt: expiresAt || activeRequest.expiresAt,
          reusePolicy,
        })
      : "";

  return (
    <main aria-labelledby={headingId} className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="space-y-2 border-b border-slate-200 pb-4">
        <h1 id={headingId} className="text-2xl font-semibold text-slate-900">
          Reference Consent &amp; Attestations
        </h1>
        <p className="text-sm text-slate-600">
          Accept or decline reference requests. Your signed attestation binds the exact request
          version, claims, purpose, expiry, and reuse policy.
        </p>
      </header>

      <LiveStatusRegion message={statusMessage} />
      {!online && <OfflineBanner />}
      {conflictMessage && <CapstoneConflictState message={conflictMessage} onRefresh={refresh} />}
      {statusMessage && (
        <CapstoneSuccessState>
          <p className="font-semibold">Attestation updated</p>
          <p>{statusMessage}</p>
        </CapstoneSuccessState>
      )}

      <section aria-label="Assigned reference requests" className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">Requests awaiting your response</h2>
        {(requestsQuery.isLoading || attestationsQuery.isLoading) && (
          <CapstoneLoadingState label="Loading assigned reference requests..." />
        )}
        {(requestsQuery.isError || attestationsQuery.isError) && (
          <CapstoneErrorState
            message="Failed to load reference requests."
            onRetry={refresh}
          />
        )}
        {!requestsQuery.isLoading && !requestsQuery.isError && requests.length === 0 && (
          <CapstoneEmptyState
            title="No reference requests assigned"
            description="Requests sent to you by candidates will appear here."
          />
        )}

        {requests.length > 0 && (
          <ul className="grid gap-4 md:grid-cols-2">
            {requests.map((request) => {
              const assigned = isAssignedVerifiedReferee(actor, request);
              const expired = isReferenceRequestExpired(request, now());
              const pending = request.status === "pending_consent" && !expired;
              return (
                <li
                  key={request.id}
                  className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-900">
                        Reference request {request.id}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Candidate {request.candidateId} &middot; version {request.version}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      {expired ? "Expired" : request.status.replace("_", " ")}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600">
                    Purpose:{" "}
                    {request.purpose === "opportunity"
                      ? `Opportunity ${request.opportunityId ?? "-"}`
                      : "Reusable career reference"}
                  </p>
                  <p className="text-sm text-slate-600">
                    Claims:{" "}
                    {request.requestedClaims.map((claim) => CLAIM_LABELS[claim]).join(", ")}
                  </p>
                  {!assigned && (
                    <p className="text-xs text-red-700">
                      You are not the assigned verified referee for this request.
                    </p>
                  )}
                  {assigned && pending && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!online}
                        onClick={() => openDialog(request, "accept")}
                        className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        Review and sign consent
                      </button>
                      <button
                        type="button"
                        disabled={!online}
                        onClick={() => openDialog(request, "decline")}
                        className="rounded-md border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50"
                      >
                        Decline request
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-label="Your attestations" className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">Your attestations</h2>
        {attestations.length === 0 && !attestationsQuery.isLoading ? (
          <CapstoneEmptyState
            title="No attestations yet"
            description="Signed attestations will appear here with their version and expiry."
          />
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {attestations.map((attestation) => {
              const expired = isAttestationExpired(attestation, now());
              const canRevoke = canRevokeAttestation(actor, attestation, now());
              return (
                <li
                  key={attestation.id}
                  className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-900">
                        Attestation {attestation.id}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Request {attestation.requestId} &middot; signed request version{" "}
                        {attestation.sourceRequestVersion} &middot; attestation v{attestation.version}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        STATUS_STYLES[expired ? "expired" : attestation.status]
                      }`}
                    >
                      {expired
                        ? ATTESTATION_STATUS_LABELS.expired
                        : ATTESTATION_STATUS_LABELS[attestation.status]}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600">
                    {RELATIONSHIP_LABELS[attestation.relationshipContext]} &middot;{" "}
                    {REUSE_POLICY_LABELS[attestation.reusePolicy]}
                  </p>
                  <p className="text-sm text-slate-600">
                    {attestation.claims
                      .map((item) => `${CLAIM_LABELS[item.claim]}: ${CLAIM_RATING_LABELS[item.rating]}`)
                      .join("; ")}
                  </p>
                  <p className="text-xs text-slate-500">
                    Issued {new Date(attestation.issuedAt).toLocaleString()} &middot; Expires{" "}
                    {new Date(attestation.expiresAt).toLocaleDateString()}
                  </p>
                  <p className="break-all rounded bg-slate-50 p-2 font-mono text-[11px] text-slate-600">
                    {attestation.signedIntent}
                  </p>
                  {canRevoke && (
                    <button
                      type="button"
                      disabled={isSubmitting || !online}
                      onClick={() => handleRevoke(attestation)}
                      className="rounded-md border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50"
                    >
                      Revoke attestation {attestation.id}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <AccessibleDialog
        open={activeRequest !== null}
        title={
          mode === "accept"
            ? `Sign consent for request ${activeRequest?.id ?? ""}`
            : `Decline consent for request ${activeRequest?.id ?? ""}`
        }
        description={
          mode === "accept"
            ? `You are signing request version ${activeRequest?.version ?? ""} exactly as disclosed.`
            : "The candidate will see that you declined. No attestation will be created."
        }
        onClose={closeDialog}
      >
        {formError && (
          <div role="alert" className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-800">
            {formError}
          </div>
        )}

        {mode === "decline" ? (
          <form onSubmit={handleDecline} className="space-y-4">
            <div>
              <label htmlFor="decline-reason" className="block text-sm font-medium text-slate-700">
                Decline reason
              </label>
              <textarea
                id="decline-reason"
                rows={3}
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={closeDialog}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !online}
                className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {isSubmitting ? "Declining..." : "Confirm decline"}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleAccept} noValidate className="space-y-4">
            {activeRequest && activePreview && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                <p className="font-semibold text-slate-900">Exact disclosure</p>
                <p className="mt-1 text-slate-700">{activePreview.purposeLabel}</p>
                <p className="text-slate-600">{activePreview.disclosure}</p>
                <p className="mt-1 text-slate-600">{activePreview.visibilityLabel}</p>
              </div>
            )}

            <fieldset>
              <legend className="text-sm font-medium text-slate-700">Relationship context</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {RELATIONSHIP_CONTEXTS.map((context) => (
                  <label key={context} className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="radio"
                      name="relationship-context"
                      checked={relationshipContext === context}
                      onChange={() => setRelationshipContext(context)}
                    />
                    {RELATIONSHIP_LABELS[context]}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset aria-describedby={fieldErrors.claims ? "claims-err" : undefined}>
              <legend className="text-sm font-medium text-slate-700">Structured claims</legend>
              <div className="mt-2 space-y-3">
                {activeRequest?.requestedClaims.map((claim) => (
                  <div key={claim}>
                    <label
                      htmlFor={`claim-${claim}`}
                      className="block text-sm font-medium text-slate-700"
                    >
                      {CLAIM_LABELS[claim]}
                    </label>
                    <select
                      id={`claim-${claim}`}
                      value={claimAnswers[claim] ?? ""}
                      onChange={(e) => setClaimRating(claim, e.target.value as ClaimRating)}
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="">Select a rating</option>
                      {CLAIM_RATINGS.map((rating) => (
                        <option key={rating} value={rating}>
                          {CLAIM_RATING_LABELS[rating]}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              {fieldErrors.claims && (
                <p id="claims-err" className="mt-1 text-xs text-red-700">
                  {fieldErrors.claims}
                </p>
              )}
            </fieldset>

            <div>
              <label htmlFor="relationship-note" className="block text-sm font-medium text-slate-700">
                Private narrative (optional)
              </label>
              <textarea
                id="relationship-note"
                rows={2}
                value={relationshipNote}
                onChange={(e) => setRelationshipNote(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
              <p className="mt-1 text-xs text-slate-500">
                Never logged, emitted to analytics, or written to public ledgers.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="reuse-policy" className="block text-sm font-medium text-slate-700">
                  Reuse policy
                </label>
                <select
                  id="reuse-policy"
                  value={reusePolicy}
                  onChange={(e) => setReusePolicy(e.target.value as ReusePolicy)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  {REUSE_POLICIES.map((policy) => (
                    <option key={policy} value={policy}>
                      {REUSE_POLICY_LABELS[policy]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="attestation-expires" className="block text-sm font-medium text-slate-700">
                  Attestation expiry
                </label>
                <input
                  id="attestation-expires"
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.expiresAt)}
                  aria-describedby={fieldErrors.expiresAt ? "attestation-expires-err" : undefined}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                {fieldErrors.expiresAt && (
                  <p id="attestation-expires-err" className="mt-1 text-xs text-red-700">
                    {fieldErrors.expiresAt}
                  </p>
                )}
              </div>
            </div>

            {fieldErrors.version && (
              <p className="text-xs text-red-700">{fieldErrors.version}</p>
            )}

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Signed intent preview
              </p>
              <pre className="mt-1 whitespace-pre-wrap break-all text-[11px] text-slate-600">
                {signaturePreview}
              </pre>
            </div>

            <div>
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={signatureConfirmed}
                  onChange={(e) => {
                    setSignatureConfirmed(e.target.checked);
                    setFieldErrors((current) => ({ ...current, signature: undefined }));
                  }}
                />
                <span>
                  I am the verified referee and I sign request version{" "}
                  {activeRequest?.version ?? ""} exactly as shown.
                </span>
              </label>
              {fieldErrors.signature && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.signature}</p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={closeDialog}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !online}
                className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {isSubmitting ? "Signing..." : "Sign attestation"}
              </button>
            </div>
          </form>
        )}
      </AccessibleDialog>
    </main>
  );
}
