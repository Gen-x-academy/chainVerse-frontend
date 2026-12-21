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
import { referenceRequestsApi, type ReferenceRequestsApiClient } from "./api/referenceRequests";
import {
  buildConsentPreview,
  canRevokeReferenceRequest,
  CLAIM_LABELS,
  CHANNEL_LABELS,
  findDuplicateReferenceRequest,
  isReferenceRequestExpired,
  REFERENCE_CANDIDATE_ROLES,
  REFERENCE_CHANNELS,
  REFERENCE_CLAIMS,
  REFERENCE_PURPOSES,
  REFERENCE_VISIBILITIES,
  REQUEST_STATUS_LABELS,
  validateReferenceRequestInput,
  VISIBILITY_LABELS,
  type ReferenceChannel,
  type ReferenceClaimKey,
  type ReferencePurpose,
  type ReferenceRequest,
  type ReferenceRequestInput,
  type ReferenceRequestValidationErrors,
  type ReferenceVisibility,
} from "./types";

interface ReferenceRequestsViewProps {
  api?: ReferenceRequestsApiClient;
  actorOverride?: CareerActor | null;
  initialRequests?: ReferenceRequest[];
  now?: () => string;
}

const STATUS_STYLES: Readonly<Record<ReferenceRequest["status"], string>> = {
  pending_consent: "bg-amber-100 text-amber-900",
  consented: "bg-emerald-100 text-emerald-900",
  declined: "bg-red-100 text-red-900",
  expired: "bg-slate-100 text-slate-700",
  revoked: "bg-slate-100 text-slate-700",
  blocked: "bg-red-100 text-red-900",
};

const EMPTY_FORM: ReferenceRequestInput = {
  tenantId: "",
  candidateId: "",
  refereeId: "",
  refereeLabel: "",
  refereeContact: "",
  refereeChannel: "email",
  opportunityId: "",
  purpose: "opportunity",
  requestedClaims: [],
  reminderDays: [3, 7],
  expiresAt: "",
  visibility: "private_to_candidate_and_referee",
};

export function ReferenceRequestsView({
  api = referenceRequestsApi,
  actorOverride,
  initialRequests,
  now = () => new Date().toISOString(),
}: ReferenceRequestsViewProps) {
  const headingId = useId();
  const online = useOnlineStatus();
  const queryClient = useQueryClient();

  const sessionQuery = useQuery({
    queryKey: ["career", "session"],
    queryFn: careerApi.session,
    enabled: actorOverride === undefined,
  });

  const actor = actorOverride !== undefined ? actorOverride : sessionQuery.data ?? null;
  const authorized = isRoleAllowed(actor, REFERENCE_CANDIDATE_ROLES);

  const requestsQuery = useQuery({
    queryKey: ["career", "reference-requests", actor?.tenantId ?? ""],
    queryFn: () => api.listReferenceRequests(actor!.tenantId),
    enabled: Boolean(actor?.tenantId && authorized && initialRequests === undefined),
    initialData: initialRequests,
  });

  const requests = (requestsQuery.data ?? []).filter(
    (request) => request.tenantId === actor?.tenantId,
  );

  const [form, setForm] = useState<ReferenceRequestInput>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<ReferenceRequestValidationErrors>({});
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

  const updateForm = <K extends keyof ReferenceRequestInput>(
    key: K,
    value: ReferenceRequestInput[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
    setFormError(null);
  };

  const toggleClaim = (claim: ReferenceClaimKey) => {
    const next = form.requestedClaims.includes(claim)
      ? form.requestedClaims.filter((item) => item !== claim)
      : [...form.requestedClaims, claim];
    updateForm("requestedClaims", next);
  };

  const handleRefresh = async () => {
    setConflictMessage(null);
    await queryClient.invalidateQueries({
      queryKey: ["career", "reference-requests", actor?.tenantId ?? ""],
    });
    setStatusMessage("Refreshed reference requests.");
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!actor || !authorized || isSubmitting) return;
    if (!online) {
      setFormError("You are offline. Reconnect before creating a reference request.");
      return;
    }

    const payload: ReferenceRequestInput = {
      ...form,
      tenantId: actor.tenantId,
      candidateId: actor.id,
      refereeId: form.refereeId.trim(),
      refereeLabel: form.refereeLabel.trim(),
      refereeContact: form.refereeContact.trim(),
      opportunityId: form.purpose === "opportunity" ? form.opportunityId.trim() : "",
    };

    const errors = validateReferenceRequestInput(payload, now());
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError("Please fix the highlighted fields before sending the request.");
      return;
    }

    const duplicate = findDuplicateReferenceRequest(requests, payload, now());
    if (duplicate) {
      setFormError(
        `An active reference request already exists for this referee (${duplicate.id}).`,
      );
      return;
    }

    const intent = `create:${payload.refereeId}:${payload.purpose}:${payload.opportunityId}`;
    setIsSubmitting(true);
    setFormError(null);
    try {
      const created = await api.createReferenceRequest(payload, {
        actorId: actor.id,
        reason: "Candidate created a reference request.",
        idempotencyKey: getKey(intent),
      });
      idempotencyKeys.current.delete(intent);
      setStatusMessage(`Reference request ${created.id} sent to ${created.refereeLabel}.`);
      setForm(EMPTY_FORM);
      setFieldErrors({});
      await queryClient.invalidateQueries({
        queryKey: ["career", "reference-requests", actor.tenantId],
      });
    } catch (error) {
      if (
        error instanceof CareerWorkflowError &&
        (error.code === "STALE_VERSION" || error.code === "CONFLICT")
      ) {
        setConflictMessage(error.message);
      } else {
        setFormError(error instanceof Error ? error.message : "Could not create request.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevoke = async (request: ReferenceRequest) => {
    if (!actor || !canRevokeReferenceRequest(actor, request, now()) || isSubmitting) return;
    if (!online) {
      setFormError("You are offline. Reconnect before revoking a request.");
      return;
    }
    const intent = `revoke:${request.id}:${request.version}`;
    setIsSubmitting(true);
    setFormError(null);
    try {
      await api.revokeReferenceRequest(request.id, actor.tenantId, {
        actorId: actor.id,
        reason: "Candidate revoked reference request.",
        expectedVersion: request.version,
        idempotencyKey: getKey(intent),
      });
      idempotencyKeys.current.delete(intent);
      setStatusMessage(`Reference request ${request.id} revoked.`);
      await queryClient.invalidateQueries({
        queryKey: ["career", "reference-requests", actor.tenantId],
      });
    } catch (error) {
      if (
        error instanceof CareerWorkflowError &&
        (error.code === "STALE_VERSION" || error.code === "CONFLICT")
      ) {
        setConflictMessage(error.message);
      } else {
        setFormError(error instanceof Error ? error.message : "Could not revoke request.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (actorOverride === undefined && sessionQuery.isLoading) {
    return <CapstoneLoadingState label="Verifying candidate permissions..." />;
  }

  if (!actor || !authorized) {
    return (
      <CapstonePermissionDeniedState message="Only candidates can create or revoke professional reference requests." />
    );
  }

  const previewInput = buildConsentPreview({
    purpose: form.purpose,
    requestedClaims: form.requestedClaims,
    visibility: form.visibility,
    expiresAt: form.expiresAt || "Not set",
    reminderDays: form.reminderDays,
    opportunityId: form.opportunityId || null,
  });

  return (
    <main aria-labelledby={headingId} className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="space-y-2 border-b border-slate-200 pb-4">
        <h1 id={headingId} className="text-2xl font-semibold text-slate-900">
          Professional Reference Requests
        </h1>
        <p className="text-sm text-slate-600">
          Request a consent-driven reference for a specific opportunity or a reusable career
          purpose. Only you can create or revoke your requests.
        </p>
      </header>

      <LiveStatusRegion message={statusMessage} />
      {!online && <OfflineBanner />}
      {conflictMessage && <CapstoneConflictState message={conflictMessage} onRefresh={handleRefresh} />}
      {statusMessage && (
        <CapstoneSuccessState>
          <p className="font-semibold">Reference request updated</p>
          <p>{statusMessage}</p>
        </CapstoneSuccessState>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <section aria-label="Create reference request" className="lg:col-span-3">
          <form
            onSubmit={handleSubmit}
            noValidate
            className="space-y-5 rounded-xl border border-slate-200 bg-white p-5"
          >
            <h2 className="text-lg font-semibold text-slate-900">Create a reference request</h2>
            {formError && (
              <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
                {formError}
              </div>
            )}

            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="sr-only">Referee details</legend>
              <div>
                <label htmlFor="referee-id" className="block text-sm font-medium text-slate-700">
                  Referee ID
                </label>
                <input
                  id="referee-id"
                  value={form.refereeId}
                  onChange={(e) => updateForm("refereeId", e.target.value)}
                  aria-invalid={Boolean(fieldErrors.refereeId)}
                  aria-describedby={fieldErrors.refereeId ? "referee-id-err" : undefined}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                {fieldErrors.refereeId && (
                  <p id="referee-id-err" className="mt-1 text-xs text-red-700">
                    {fieldErrors.refereeId}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="referee-label" className="block text-sm font-medium text-slate-700">
                  Referee name
                </label>
                <input
                  id="referee-label"
                  value={form.refereeLabel}
                  onChange={(e) => updateForm("refereeLabel", e.target.value)}
                  aria-invalid={Boolean(fieldErrors.refereeLabel)}
                  aria-describedby={fieldErrors.refereeLabel ? "referee-label-err" : undefined}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                {fieldErrors.refereeLabel && (
                  <p id="referee-label-err" className="mt-1 text-xs text-red-700">
                    {fieldErrors.refereeLabel}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="referee-contact" className="block text-sm font-medium text-slate-700">
                  Referee contact
                </label>
                <input
                  id="referee-contact"
                  value={form.refereeContact}
                  onChange={(e) => updateForm("refereeContact", e.target.value)}
                  aria-invalid={Boolean(fieldErrors.refereeContact)}
                  aria-describedby={fieldErrors.refereeContact ? "referee-contact-err" : undefined}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                {fieldErrors.refereeContact && (
                  <p id="referee-contact-err" className="mt-1 text-xs text-red-700">
                    {fieldErrors.refereeContact}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="referee-channel" className="block text-sm font-medium text-slate-700">
                  Delivery channel
                </label>
                <select
                  id="referee-channel"
                  value={form.refereeChannel}
                  onChange={(e) => updateForm("refereeChannel", e.target.value as ReferenceChannel)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  {REFERENCE_CHANNELS.map((channel) => (
                    <option key={channel} value={channel}>
                      {CHANNEL_LABELS[channel]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="reference-purpose" className="block text-sm font-medium text-slate-700">
                  Purpose
                </label>
                <select
                  id="reference-purpose"
                  value={form.purpose}
                  onChange={(e) => updateForm("purpose", e.target.value as ReferencePurpose)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  {REFERENCE_PURPOSES.map((purpose) => (
                    <option key={purpose} value={purpose}>
                      {purpose === "opportunity"
                        ? "Specific opportunity"
                        : "Reusable career reference"}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="reference-opportunity" className="block text-sm font-medium text-slate-700">
                  Opportunity ID
                </label>
                <input
                  id="reference-opportunity"
                  value={form.opportunityId}
                  disabled={form.purpose !== "opportunity"}
                  onChange={(e) => updateForm("opportunityId", e.target.value)}
                  aria-invalid={Boolean(fieldErrors.opportunityId)}
                  aria-describedby={fieldErrors.opportunityId ? "reference-opportunity-err" : undefined}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                />
                {fieldErrors.opportunityId && (
                  <p id="reference-opportunity-err" className="mt-1 text-xs text-red-700">
                    {fieldErrors.opportunityId}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="reference-expires" className="block text-sm font-medium text-slate-700">
                  Expiry date
                </label>
                <input
                  id="reference-expires"
                  type="datetime-local"
                  value={form.expiresAt}
                  onChange={(e) => updateForm("expiresAt", e.target.value)}
                  aria-invalid={Boolean(fieldErrors.expiresAt)}
                  aria-describedby={fieldErrors.expiresAt ? "reference-expires-err" : undefined}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                {fieldErrors.expiresAt && (
                  <p id="reference-expires-err" className="mt-1 text-xs text-red-700">
                    {fieldErrors.expiresAt}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="reference-visibility" className="block text-sm font-medium text-slate-700">
                  Visibility
                </label>
                <select
                  id="reference-visibility"
                  value={form.visibility}
                  onChange={(e) => updateForm("visibility", e.target.value as ReferenceVisibility)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  {REFERENCE_VISIBILITIES.map((visibility) => (
                    <option key={visibility} value={visibility}>
                      {VISIBILITY_LABELS[visibility]}
                    </option>
                  ))}
                </select>
              </div>
            </fieldset>

            <fieldset
              aria-describedby={fieldErrors.requestedClaims ? "requested-claims-err" : undefined}
            >
              <legend className="text-sm font-medium text-slate-700">Requested claims</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {REFERENCE_CLAIMS.map((claim) => (
                  <label key={claim} className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.requestedClaims.includes(claim)}
                      onChange={() => toggleClaim(claim)}
                    />
                    {CLAIM_LABELS[claim]}
                  </label>
                ))}
              </div>
              {fieldErrors.requestedClaims && (
                <p id="requested-claims-err" className="mt-1 text-xs text-red-700">
                  {fieldErrors.requestedClaims}
                </p>
              )}
            </fieldset>

            <div>
              <label htmlFor="reference-reminders" className="block text-sm font-medium text-slate-700">
                Reminder days
              </label>
              <input
                id="reference-reminders"
                value={form.reminderDays.join(", ")}
                onChange={(e) =>
                  updateForm(
                    "reminderDays",
                    e.target.value
                      .split(",")
                      .map((part) => part.trim())
                      .filter(Boolean)
                      .map((part) => Number(part)),
                  )
                }
                aria-invalid={Boolean(fieldErrors.reminderDays)}
                aria-describedby={fieldErrors.reminderDays ? "reference-reminders-err" : undefined}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
              <p className="mt-1 text-xs text-slate-500">
                Comma-separated days after sending to remind the referee.
              </p>
              {fieldErrors.reminderDays && (
                <p id="reference-reminders-err" className="mt-1 text-xs text-red-700">
                  {fieldErrors.reminderDays}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !online}
              className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {isSubmitting ? "Sending..." : "Send reference request"}
            </button>
          </form>
        </section>

        <aside aria-label="Consent preview" className="lg:col-span-2">
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-5">
            <h2 className="text-base font-semibold text-slate-900">Consent preview</h2>
            <p className="text-sm text-slate-600">
              The referee sees exactly this disclosure before consenting.
            </p>
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="font-medium text-slate-700">Purpose</dt>
                <dd className="text-slate-600">{previewInput.purposeLabel}</dd>
              </div>
              <div>
                <dt className="font-medium text-slate-700">Disclosure</dt>
                <dd className="text-slate-600">{previewInput.disclosure}</dd>
              </div>
              <div>
                <dt className="font-medium text-slate-700">Claims</dt>
                <dd className="text-slate-600">
                  {previewInput.claims.length > 0
                    ? previewInput.claims.join(", ")
                    : "No claims selected yet."}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-slate-700">Visibility</dt>
                <dd className="text-slate-600">{previewInput.visibilityLabel}</dd>
              </div>
              <div>
                <dt className="font-medium text-slate-700">Expires</dt>
                <dd className="text-slate-600">{previewInput.expiresAt}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>

      <section aria-label="Your reference requests" className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">Your reference requests</h2>

        {requestsQuery.isLoading && <CapstoneLoadingState label="Loading reference requests..." />}
        {requestsQuery.isError && (
          <CapstoneErrorState
            message={
              requestsQuery.error instanceof Error
                ? requestsQuery.error.message
                : "Failed to load reference requests."
            }
            onRetry={handleRefresh}
          />
        )}
        {!requestsQuery.isLoading && !requestsQuery.isError && requests.length === 0 && (
          <CapstoneEmptyState
            title="No reference requests yet"
            description="Create a request above to invite a referee."
          />
        )}

        {requests.length > 0 && (
          <ul className="grid gap-4 md:grid-cols-2">
            {requests.map((request) => {
              const expired = isReferenceRequestExpired(request, now());
              const canRevoke = canRevokeReferenceRequest(actor, request, now());
              return (
                <li
                  key={request.id}
                  className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-900">{request.refereeLabel}</h3>
                      <p className="text-xs text-slate-500">
                        {request.purpose === "opportunity"
                          ? `Opportunity ${request.opportunityId ?? "-"}`
                          : "Reusable career reference"}{" "}
                        &middot; v{request.version}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        STATUS_STYLES[expired ? "expired" : request.status]
                      }`}
                    >
                      {expired ? REQUEST_STATUS_LABELS.expired : REQUEST_STATUS_LABELS[request.status]}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600">
                    Claims:{" "}
                    {request.requestedClaims.map((claim) => CLAIM_LABELS[claim]).join(", ")}
                  </p>
                  <p className="text-xs text-slate-500">
                    Expires {new Date(request.expiresAt).toLocaleDateString()} &middot; Reminders:{" "}
                    {request.reminderDays.length > 0 ? request.reminderDays.join(", ") : "none"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {VISIBILITY_LABELS[request.visibility]} &middot; {CHANNEL_LABELS[request.refereeChannel]}
                  </p>
                  {request.revokedAt && (
                    <p className="text-xs text-slate-500">
                      Revoked {new Date(request.revokedAt).toLocaleString()}
                    </p>
                  )}
                  {canRevoke && (
                    <button
                      type="button"
                      disabled={isSubmitting || !online}
                      onClick={() => handleRevoke(request)}
                      className="rounded-md border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50"
                    >
                      Revoke request for {request.refereeLabel}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
