"use client";

import React, { useId, useMemo, useRef, useState } from "react";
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
import { offerDraftsApi, type OfferDraftsApiClient } from "./api/offerDrafts";
import {
  OFFER_DRAFT_ROLE_ALLOWLIST,
  OFFER_DRAFT_STATUS_LABELS,
  validateOfferDraft,
  type OfferDraft,
  type OfferDraftInput,
  type OfferDraftValidationErrors,
  type WorkMode,
} from "./types";

interface OfferDraftsViewProps {
  api?: OfferDraftsApiClient;
  actorOverride?: CareerActor | null;
  initialDrafts?: OfferDraft[];
}

function splitCsv(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function emptyInput(tenantId: string): OfferDraftInput {
  return {
    tenantId,
    roleId: "",
    roleTitle: "",
    employerId: "",
    candidateId: "",
    compensation: { base: 0, currency: "USD", bonus: 0, equity: "" },
    benefits: [],
    location: "",
    workMode: "remote",
    startDate: "",
    conditions: [],
    expiresAt: "",
    authorizedSigners: [],
  };
}

export function OfferDraftsView({
  api = offerDraftsApi,
  actorOverride,
  initialDrafts,
}: OfferDraftsViewProps) {
  const headingId = useId();
  const online = useOnlineStatus();
  const queryClient = useQueryClient();

  const sessionQuery = useQuery({
    queryKey: ["career", "session"],
    queryFn: careerApi.session,
    enabled: actorOverride === undefined,
  });

  const actor = actorOverride !== undefined ? actorOverride : sessionQuery.data ?? null;
  const authorized = isRoleAllowed(actor, OFFER_DRAFT_ROLE_ALLOWLIST);

  const draftsQuery = useQuery({
    queryKey: ["career", "offer-drafts", actor?.tenantId ?? ""],
    queryFn: () => api.listOfferDrafts(actor!.tenantId),
    enabled: Boolean(actor?.tenantId && authorized && initialDrafts === undefined),
    initialData: initialDrafts,
  });

  const drafts = useMemo(
    () => (draftsQuery.data ?? []).filter((d) => d.tenantId === actor?.tenantId),
    [draftsQuery.data, actor?.tenantId],
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingVersion, setEditingVersion] = useState<number>(0);
  const [form, setForm] = useState<OfferDraftInput>(() => emptyInput(actor?.tenantId ?? ""));
  const [benefitsText, setBenefitsText] = useState("");
  const [conditionsText, setConditionsText] = useState("");
  const [signersText, setSignersText] = useState("");
  const [errors, setErrors] = useState<OfferDraftValidationErrors>({});
  const [showPreview, setShowPreview] = useState(false);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const idempotencyKeys = useRef(new Map<string, string>());
  const getKey = (intent: string) => {
    const existing = idempotencyKeys.current.get(intent);
    if (existing) return existing;
    const key = newIdempotencyKey();
    idempotencyKeys.current.set(intent, key);
    return key;
  };

  const buildPayload = (): OfferDraftInput => ({
    ...form,
    tenantId: actor?.tenantId ?? form.tenantId,
    benefits: splitCsv(benefitsText),
    conditions: splitCsv(conditionsText),
    authorizedSigners: splitCsv(signersText),
  });

  const loadDraftIntoForm = (draft: OfferDraft) => {
    setEditingId(draft.id);
    setEditingVersion(draft.version);
    setForm({
      tenantId: draft.tenantId,
      roleId: draft.roleId,
      roleTitle: draft.roleTitle,
      employerId: draft.employerId,
      candidateId: draft.candidateId,
      compensation: { ...draft.compensation },
      benefits: [...draft.benefits],
      location: draft.location,
      workMode: draft.workMode,
      startDate: draft.startDate,
      conditions: [...draft.conditions],
      expiresAt: draft.expiresAt,
      authorizedSigners: [...draft.authorizedSigners],
    });
    setBenefitsText(draft.benefits.join(", "));
    setConditionsText(draft.conditions.join(", "));
    setSignersText(draft.authorizedSigners.join(", "));
    setErrors({});
    setShowPreview(false);
    setConflictMessage(null);
    setSubmitError(null);
  };

  const resetForm = () => {
    setEditingId(null);
    setEditingVersion(0);
    setForm(emptyInput(actor?.tenantId ?? ""));
    setBenefitsText("");
    setConditionsText("");
    setSignersText("");
    setErrors({});
    setShowPreview(false);
    setSubmitError(null);
  };

  const handleRefresh = async () => {
    setConflictMessage(null);
    setSubmitError(null);
    await queryClient.invalidateQueries({ queryKey: ["career", "offer-drafts", actor?.tenantId ?? ""] });
    setStatusMessage("Refreshed offer drafts.");
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!actor || isSaving) return;
    if (!online) {
      setSubmitError("You are offline. Saving offer drafts requires a live connection.");
      return;
    }
    const payload = buildPayload();
    const validation = validateOfferDraft(payload);
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      setSubmitError("Please correct the highlighted fields before saving.");
      return;
    }
    const intent = `save:${editingId ?? "new"}:${editingVersion}:${payload.roleId}:${payload.candidateId}`;
    setIsSaving(true);
    setSubmitError(null);
    try {
      if (editingId) {
        const updated = await api.updateOfferDraft(editingId, payload, {
          actorId: actor.id,
          reason: "Updated employment offer draft terms.",
          idempotencyKey: getKey(intent),
          expectedVersion: editingVersion,
        });
        idempotencyKeys.current.delete(intent);
        setEditingVersion(updated.version);
        setStatusMessage(`Saved offer draft ${updated.id} (v${updated.version}).`);
      } else {
        const created = await api.createOfferDraft(payload, {
          actorId: actor.id,
          reason: "Created employment offer draft.",
          idempotencyKey: getKey(intent),
        });
        idempotencyKeys.current.delete(intent);
        setEditingId(created.id);
        setEditingVersion(created.version);
        setStatusMessage(`Created offer draft ${created.id} (v${created.version}).`);
      }
      await queryClient.invalidateQueries({ queryKey: ["career", "offer-drafts", actor.tenantId] });
    } catch (error) {
      if (
        error instanceof CareerWorkflowError &&
        (error.code === "STALE_VERSION" || error.code === "CONFLICT")
      ) {
        setConflictMessage(error.message);
      } else {
        setSubmitError(error instanceof Error ? error.message : "Failed to save offer draft.");
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmitForApproval = async () => {
    if (!actor || !editingId || isSaving) return;
    if (!online) {
      setSubmitError("You are offline. Reconnect before submitting for approval.");
      return;
    }
    const payload = buildPayload();
    const validation = validateOfferDraft(payload);
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      setSubmitError("Fix validation errors before submitting for approval.");
      return;
    }
    const intent = `submit:${editingId}:${editingVersion}`;
    setIsSaving(true);
    setSubmitError(null);
    try {
      const submitted = await api.submitDraftForApproval(editingId, actor.tenantId, {
        actorId: actor.id,
        reason: "Submitted completed offer draft for multi-stage approval.",
        idempotencyKey: getKey(intent),
        expectedVersion: editingVersion,
      });
      idempotencyKeys.current.delete(intent);
      setEditingVersion(submitted.version);
      setStatusMessage(`Offer draft ${submitted.id} submitted for approval.`);
      setShowPreview(false);
      await queryClient.invalidateQueries({ queryKey: ["career", "offer-drafts", actor.tenantId] });
    } catch (error) {
      if (
        error instanceof CareerWorkflowError &&
        (error.code === "STALE_VERSION" || error.code === "CONFLICT")
      ) {
        setConflictMessage(error.message);
      } else {
        setSubmitError(error instanceof Error ? error.message : "Failed to submit offer draft.");
      }
    } finally {
      setIsSaving(false);
    }
  };

  if (actorOverride === undefined && sessionQuery.isLoading) {
    return <CapstoneLoadingState label="Verifying offer permissions..." />;
  }

  if (!actor || !authorized) {
    return (
      <CapstonePermissionDeniedState message="Your role is not authorized to create or edit employment offer drafts." />
    );
  }

  const previewPayload = buildPayload();

  return (
    <main aria-labelledby={headingId} className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="space-y-2 border-b border-slate-200 pb-4">
        <h1 id={headingId} className="text-2xl font-bold tracking-tight text-slate-900">
          Employment Offer Drafts
        </h1>
        <p className="text-sm text-slate-600">
          Author structured compensation, work mode, conditions, expiration, and signer terms with
          inline validation and optimistic concurrency protection.
        </p>
      </header>

      <LiveStatusRegion message={statusMessage} />
      {!online && <OfflineBanner />}
      {conflictMessage && <CapstoneConflictState message={conflictMessage} onRefresh={handleRefresh} />}
      {statusMessage && <CapstoneSuccessState title="Saved" message={statusMessage} />}

      <div className="grid gap-6 lg:grid-cols-3">
        <section aria-label="Existing offer drafts" className="space-y-3 lg:col-span-1">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Saved drafts</h2>
            <button
              type="button"
              onClick={resetForm}
              className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              New draft
            </button>
          </div>

          {draftsQuery.isLoading && <CapstoneLoadingState label="Loading drafts..." />}
          {draftsQuery.isError && (
            <CapstoneErrorState
              message={draftsQuery.error instanceof Error ? draftsQuery.error.message : "Failed to load drafts."}
              onRetry={handleRefresh}
            />
          )}
          {!draftsQuery.isLoading && !draftsQuery.isError && drafts.length === 0 && (
            <CapstoneEmptyState
              title="No offer drafts yet"
              description="Complete the form to create your first employment offer draft."
            />
          )}
          {drafts.map((draft) => (
            <button
              key={draft.id}
              type="button"
              onClick={() => loadDraftIntoForm(draft)}
              className={`w-full rounded-xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                editingId === draft.id
                  ? "border-blue-600 bg-blue-50/50"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">{draft.roleTitle}</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                  {OFFER_DRAFT_STATUS_LABELS[draft.status]}
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {draft.id} &middot; v{draft.version} &middot; {draft.workMode}
              </div>
            </button>
          ))}
        </section>

        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              {editingId ? `Edit draft ${editingId} (v${editingVersion})` : "Create new offer draft"}
            </h2>
            <button
              type="button"
              onClick={() => setShowPreview((prev) => !prev)}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {showPreview ? "Back to editor" : "Preview summary"}
            </button>
          </div>

          {submitError && (
            <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
              {submitError}
            </div>
          )}

          {showPreview ? (
            <div className="space-y-4" aria-label="Read-only offer summary preview">
              <dl className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-slate-500">Role</dt>
                  <dd className="font-medium text-slate-900">
                    {previewPayload.roleTitle || "—"} ({previewPayload.roleId || "—"})
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Candidate / Employer</dt>
                  <dd className="font-medium text-slate-900">
                    {previewPayload.candidateId || "—"} / {previewPayload.employerId || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Compensation</dt>
                  <dd className="font-medium text-slate-900">
                    {previewPayload.compensation.base} {previewPayload.compensation.currency} +{" "}
                    {previewPayload.compensation.bonus} bonus{" "}
                    {previewPayload.compensation.equity && `(${previewPayload.compensation.equity})`}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Location &amp; Mode</dt>
                  <dd className="font-medium text-slate-900">
                    {previewPayload.location || "—"} ({previewPayload.workMode})
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Start / Expiration</dt>
                  <dd className="font-medium text-slate-900">
                    {previewPayload.startDate || "—"} / Expires {previewPayload.expiresAt || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Authorized signers</dt>
                  <dd className="font-medium text-slate-900">
                    {previewPayload.authorizedSigners.join(", ") || "—"}
                  </dd>
                </div>
              </dl>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPreview(false)}
                  className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Edit terms
                </button>
                <button
                  type="button"
                  disabled={!editingId || isSaving || !online}
                  onClick={handleSubmitForApproval}
                  className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  Submit for approval
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSave} noValidate className="space-y-6">
              <fieldset className="grid gap-4 sm:grid-cols-2">
                <legend className="mb-2 text-sm font-semibold text-slate-800">Role &amp; Parties</legend>
                <div>
                  <label htmlFor="offer-role-id" className="block text-xs font-medium text-slate-700">
                    Role ID
                  </label>
                  <input
                    id="offer-role-id"
                    type="text"
                    value={form.roleId}
                    aria-invalid={Boolean(errors.roleId)}
                    aria-describedby={errors.roleId ? "offer-role-id-err" : undefined}
                    onChange={(e) => setForm({ ...form, roleId: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                  {errors.roleId && (
                    <p id="offer-role-id-err" role="alert" className="mt-1 text-xs text-red-700">
                      {errors.roleId}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="offer-role-title" className="block text-xs font-medium text-slate-700">
                    Role title
                  </label>
                  <input
                    id="offer-role-title"
                    type="text"
                    value={form.roleTitle}
                    aria-invalid={Boolean(errors.roleTitle)}
                    aria-describedby={errors.roleTitle ? "offer-role-title-err" : undefined}
                    onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                  {errors.roleTitle && (
                    <p id="offer-role-title-err" role="alert" className="mt-1 text-xs text-red-700">
                      {errors.roleTitle}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="offer-employer-id" className="block text-xs font-medium text-slate-700">
                    Employer ID
                  </label>
                  <input
                    id="offer-employer-id"
                    type="text"
                    value={form.employerId}
                    aria-invalid={Boolean(errors.employerId)}
                    aria-describedby={errors.employerId ? "offer-employer-id-err" : undefined}
                    onChange={(e) => setForm({ ...form, employerId: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                  {errors.employerId && (
                    <p id="offer-employer-id-err" role="alert" className="mt-1 text-xs text-red-700">
                      {errors.employerId}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="offer-candidate-id" className="block text-xs font-medium text-slate-700">
                    Candidate ID
                  </label>
                  <input
                    id="offer-candidate-id"
                    type="text"
                    value={form.candidateId}
                    aria-invalid={Boolean(errors.candidateId)}
                    aria-describedby={errors.candidateId ? "offer-candidate-id-err" : undefined}
                    onChange={(e) => setForm({ ...form, candidateId: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                  {errors.candidateId && (
                    <p id="offer-candidate-id-err" role="alert" className="mt-1 text-xs text-red-700">
                      {errors.candidateId}
                    </p>
                  )}
                </div>
              </fieldset>

              <fieldset className="grid gap-4 sm:grid-cols-2">
                <legend className="mb-2 text-sm font-semibold text-slate-800">Compensation</legend>
                <div>
                  <label htmlFor="offer-base" className="block text-xs font-medium text-slate-700">
                    Base salary
                  </label>
                  <input
                    id="offer-base"
                    type="number"
                    min={0}
                    value={form.compensation.base}
                    aria-invalid={Boolean(errors.base)}
                    aria-describedby={errors.base ? "offer-base-err" : undefined}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        compensation: { ...form.compensation, base: Number(e.target.value) },
                      })
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                  {errors.base && (
                    <p id="offer-base-err" role="alert" className="mt-1 text-xs text-red-700">
                      {errors.base}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="offer-currency" className="block text-xs font-medium text-slate-700">
                    Currency
                  </label>
                  <input
                    id="offer-currency"
                    type="text"
                    value={form.compensation.currency}
                    aria-invalid={Boolean(errors.currency)}
                    aria-describedby={errors.currency ? "offer-currency-err" : undefined}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        compensation: { ...form.compensation, currency: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                  {errors.currency && (
                    <p id="offer-currency-err" role="alert" className="mt-1 text-xs text-red-700">
                      {errors.currency}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="offer-bonus" className="block text-xs font-medium text-slate-700">
                    Bonus
                  </label>
                  <input
                    id="offer-bonus"
                    type="number"
                    min={0}
                    value={form.compensation.bonus}
                    aria-invalid={Boolean(errors.bonus)}
                    aria-describedby={errors.bonus ? "offer-bonus-err" : undefined}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        compensation: { ...form.compensation, bonus: Number(e.target.value) },
                      })
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                  {errors.bonus && (
                    <p id="offer-bonus-err" role="alert" className="mt-1 text-xs text-red-700">
                      {errors.bonus}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="offer-equity" className="block text-xs font-medium text-slate-700">
                    Equity grant
                  </label>
                  <input
                    id="offer-equity"
                    type="text"
                    placeholder="e.g. 0.10% over 4 years"
                    value={form.compensation.equity}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        compensation: { ...form.compensation, equity: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </fieldset>

              <fieldset className="grid gap-4 sm:grid-cols-2">
                <legend className="mb-2 text-sm font-semibold text-slate-800">Schedule &amp; Terms</legend>
                <div>
                  <label htmlFor="offer-location" className="block text-xs font-medium text-slate-700">
                    Location
                  </label>
                  <input
                    id="offer-location"
                    type="text"
                    value={form.location}
                    aria-invalid={Boolean(errors.location)}
                    aria-describedby={errors.location ? "offer-location-err" : undefined}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                  {errors.location && (
                    <p id="offer-location-err" role="alert" className="mt-1 text-xs text-red-700">
                      {errors.location}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="offer-work-mode" className="block text-xs font-medium text-slate-700">
                    Work mode
                  </label>
                  <select
                    id="offer-work-mode"
                    value={form.workMode}
                    onChange={(e) => setForm({ ...form, workMode: e.target.value as WorkMode })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="remote">Remote</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="onsite">Onsite</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="offer-start-date" className="block text-xs font-medium text-slate-700">
                    Start date
                  </label>
                  <input
                    id="offer-start-date"
                    type="date"
                    value={form.startDate}
                    aria-invalid={Boolean(errors.startDate)}
                    aria-describedby={errors.startDate ? "offer-start-date-err" : undefined}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                  {errors.startDate && (
                    <p id="offer-start-date-err" role="alert" className="mt-1 text-xs text-red-700">
                      {errors.startDate}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="offer-expires-at" className="block text-xs font-medium text-slate-700">
                    Expiration date
                  </label>
                  <input
                    id="offer-expires-at"
                    type="date"
                    value={form.expiresAt}
                    aria-invalid={Boolean(errors.expiresAt)}
                    aria-describedby={errors.expiresAt ? "offer-expires-at-err" : undefined}
                    onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                  {errors.expiresAt && (
                    <p id="offer-expires-at-err" role="alert" className="mt-1 text-xs text-red-700">
                      {errors.expiresAt}
                    </p>
                  )}
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="offer-benefits" className="block text-xs font-medium text-slate-700">
                    Benefits (comma separated)
                  </label>
                  <input
                    id="offer-benefits"
                    type="text"
                    value={benefitsText}
                    onChange={(e) => setBenefitsText(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="offer-conditions" className="block text-xs font-medium text-slate-700">
                    Conditions (comma separated)
                  </label>
                  <input
                    id="offer-conditions"
                    type="text"
                    value={conditionsText}
                    onChange={(e) => setConditionsText(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="offer-signers" className="block text-xs font-medium text-slate-700">
                    Authorized signers (comma separated IDs)
                  </label>
                  <input
                    id="offer-signers"
                    type="text"
                    value={signersText}
                    aria-invalid={Boolean(errors.authorizedSigners)}
                    aria-describedby={errors.authorizedSigners ? "offer-signers-err" : undefined}
                    onChange={(e) => setSignersText(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                  {errors.authorizedSigners && (
                    <p id="offer-signers-err" role="alert" className="mt-1 text-xs text-red-700">
                      {errors.authorizedSigners}
                    </p>
                  )}
                </div>
              </fieldset>

              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="submit"
                  disabled={isSaving || !online}
                  className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {isSaving ? "Saving..." : editingId ? "Save changes" : "Save draft"}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
