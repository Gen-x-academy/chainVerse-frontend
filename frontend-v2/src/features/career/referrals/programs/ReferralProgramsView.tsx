"use client";

import React, { useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { careerApi } from "@/src/features/career/shared/api";
import {
  CareerWorkflowError,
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
import { referralProgramsApi, type ReferralProgramsApiClient } from "./api/referralPrograms";
import {
  canManageReferralPrograms,
  DUPLICATE_HANDLING,
  DUPLICATE_HANDLING_LABELS,
  MANDATORY_EXCLUSIONS,
  REFERRAL_EXCLUSION_LABELS,
  REFERRAL_EXCLUSIONS,
  REFERRER_ROLE_OPTIONS,
  validateReferralProgramInput,
  type EligibleRoleBinding,
  type ReferralExclusion,
  type ReferralProgram,
  type ReferralProgramInput,
  type ReferralProgramValidationErrors,
  type ReferrerRole,
} from "./types";

interface ReferralProgramsViewProps {
  api?: ReferralProgramsApiClient;
  actorOverride?: CareerActor | null;
  initialPrograms?: ReferralProgram[];
}

const EMPTY_FORM: ReferralProgramInput = {
  tenantId: "",
  employerId: "",
  name: "",
  eligibleRoles: [{ roleId: "", opportunityVersion: 1 }],
  referrerRules: { allowedReferrerRoles: [], maxReferralsPerReferrer: 5 },
  candidateConsentRequired: true,
  attributionWindowDays: 30,
  duplicateHandling: "first_valid",
  rewardConditions: [
    { type: "placement_verified", retentionDays: null },
    { type: "retention_days", retentionDays: 90 },
  ],
  reward: { asset: "USDC", amountMinor: 0, feeBps: 0 },
  caps: { perReferralMinor: 0, perProgramMinor: 0, maxReferrals: 1 },
  exclusions: [...MANDATORY_EXCLUSIONS],
  challengeWindowDays: 7,
  publishedTerms: "",
  termsVersion: "",
};

const STATUS_STYLES: Readonly<Record<ReferralProgram["status"], string>> = {
  draft: "bg-amber-100 text-amber-900",
  published: "bg-emerald-100 text-emerald-900",
  archived: "bg-slate-100 text-slate-700",
};

const toNumber = (value: string) => (value.trim() === "" ? 0 : Number(value));

export function ReferralProgramsView({
  api = referralProgramsApi,
  actorOverride,
  initialPrograms,
}: ReferralProgramsViewProps) {
  const headingId = useId();
  const online = useOnlineStatus();
  const queryClient = useQueryClient();

  const sessionQuery = useQuery({
    queryKey: ["career", "session"],
    queryFn: careerApi.session,
    enabled: actorOverride === undefined,
  });

  const actor = actorOverride !== undefined ? actorOverride : sessionQuery.data ?? null;
  const authorized = actor ? canManageReferralPrograms(actor, actor.tenantId) : false;

  const programsQuery = useQuery({
    queryKey: ["career", "referral-programs", actor?.tenantId ?? ""],
    queryFn: () => api.listReferralPrograms(actor!.tenantId),
    enabled: Boolean(actor?.tenantId && authorized && initialPrograms === undefined),
    initialData: initialPrograms,
  });

  const programs = (programsQuery.data ?? []).filter(
    (program) => program.tenantId === actor?.tenantId,
  );

  const [form, setForm] = useState<ReferralProgramInput>(EMPTY_FORM);
  const [editing, setEditing] = useState<{ id: string; expectedVersion: number } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ReferralProgramValidationErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [termsProgram, setTermsProgram] = useState<ReferralProgram | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const idempotencyKeys = useRef(new Map<string, string>());

  const getKey = (intent: string) => {
    const existing = idempotencyKeys.current.get(intent);
    if (existing) return existing;
    const key = newIdempotencyKey();
    idempotencyKeys.current.set(intent, key);
    return key;
  };

  const clearError = (key: keyof ReferralProgramValidationErrors) => {
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
    setFormError(null);
  };

  const refresh = async () => {
    setConflictMessage(null);
    await queryClient.invalidateQueries({
      queryKey: ["career", "referral-programs", actor?.tenantId ?? ""],
    });
  };

  const updateEligibleRole = (index: number, patch: Partial<EligibleRoleBinding>) => {
    setForm((current) => ({
      ...current,
      eligibleRoles: current.eligibleRoles.map((role, i) =>
        i === index ? { ...role, ...patch } : role,
      ),
    }));
    clearError("eligibleRoles");
  };

  const toggleReferrerRole = (role: ReferrerRole) => {
    setForm((current) => {
      const exists = current.referrerRules.allowedReferrerRoles.includes(role);
      return {
        ...current,
        referrerRules: {
          ...current.referrerRules,
          allowedReferrerRoles: exists
            ? current.referrerRules.allowedReferrerRoles.filter((item) => item !== role)
            : [...current.referrerRules.allowedReferrerRoles, role],
        },
      };
    });
    clearError("allowedReferrerRoles");
  };

  const toggleExclusion = (exclusion: ReferralExclusion) => {
    if (MANDATORY_EXCLUSIONS.includes(exclusion)) return;
    setForm((current) => {
      const exists = current.exclusions.includes(exclusion);
      return {
        ...current,
        exclusions: exists
          ? current.exclusions.filter((item) => item !== exclusion)
          : [...current.exclusions, exclusion],
      };
    });
    clearError("exclusions");
  };

  const startNewVersion = (program: ReferralProgram) => {
    const snapshot = program.versions.find((v) => v.version === program.currentVersion);
    if (!snapshot) return;
    const input: ReferralProgramInput = {
      tenantId: snapshot.tenantId,
      employerId: snapshot.employerId,
      name: snapshot.name,
      eligibleRoles: snapshot.eligibleRoles.map((role) => ({ ...role })),
      referrerRules: {
        allowedReferrerRoles: [...snapshot.referrerRules.allowedReferrerRoles],
        maxReferralsPerReferrer: snapshot.referrerRules.maxReferralsPerReferrer,
      },
      candidateConsentRequired: true,
      attributionWindowDays: snapshot.attributionWindowDays,
      duplicateHandling: snapshot.duplicateHandling,
      rewardConditions: snapshot.rewardConditions.map((c) => ({ ...c })),
      reward: { ...snapshot.reward },
      caps: { ...snapshot.caps },
      exclusions: [...snapshot.exclusions],
      challengeWindowDays: snapshot.challengeWindowDays,
      publishedTerms: snapshot.publishedTerms,
      termsVersion: snapshot.termsVersion,
    };
    setForm(input);
    setEditing({ id: program.id, expectedVersion: program.currentVersion });
    setFieldErrors({});
    setFormError(null);
    setStatusMessage(`Editing ${snapshot.name} creates a new immutable version.`);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!actor || !authorized || isSubmitting) return;
    if (!online) {
      setFormError("You are offline. Reconnect before saving the program.");
      return;
    }
    const payload: ReferralProgramInput = {
      ...form,
      tenantId: actor.tenantId,
      employerId: actor.id,
      name: form.name.trim(),
      publishedTerms: form.publishedTerms.trim(),
      termsVersion: form.termsVersion.trim(),
      reward: { ...form.reward, asset: form.reward.asset.trim() },
      eligibleRoles: form.eligibleRoles.map((role) => ({
        roleId: role.roleId.trim(),
        opportunityVersion: role.opportunityVersion,
      })),
    };
    const errors = validateReferralProgramInput(payload);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError("Please fix the highlighted fields before saving the program.");
      return;
    }

    const intent = editing
      ? `update:${editing.id}:${editing.expectedVersion}`
      : `create:${payload.name}:${payload.termsVersion}`;
    setIsSubmitting(true);
    setFormError(null);
    try {
      if (editing) {
        await api.updateReferralProgram(editing.id, payload, {
          actorId: actor.id,
          reason: "Employer published updated referral program terms.",
          expectedVersion: editing.expectedVersion,
          idempotencyKey: getKey(intent),
        });
        setStatusMessage(`New immutable version saved for program ${editing.id}.`);
        setEditing(null);
      } else {
        const created = await api.createReferralProgram(payload, {
          actorId: actor.id,
          reason: "Employer created a referral program.",
          idempotencyKey: getKey(intent),
        });
        setStatusMessage(`Referral program ${created.id} created as a draft.`);
      }
      idempotencyKeys.current.delete(intent);
      setForm(EMPTY_FORM);
      setFieldErrors({});
      await refresh();
    } catch (error) {
      if (
        error instanceof CareerWorkflowError &&
        (error.code === "STALE_VERSION" || error.code === "CONFLICT")
      ) {
        setConflictMessage(error.message);
      } else {
        setFormError(error instanceof Error ? error.message : "Could not save program.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePublish = async (program: ReferralProgram) => {
    if (!actor || !authorized || isSubmitting) return;
    if (!online) {
      setFormError("You are offline. Reconnect before publishing the program.");
      return;
    }
    const intent = `publish:${program.id}:${program.currentVersion}`;
    setIsSubmitting(true);
    setFormError(null);
    try {
      await api.publishReferralProgram(program.id, actor.tenantId, {
        actorId: actor.id,
        reason: "Employer published referral program.",
        expectedVersion: program.currentVersion,
        idempotencyKey: getKey(intent),
      });
      idempotencyKeys.current.delete(intent);
      setStatusMessage(`Referral program ${program.id} published.`);
      await refresh();
    } catch (error) {
      if (
        error instanceof CareerWorkflowError &&
        (error.code === "STALE_VERSION" || error.code === "CONFLICT")
      ) {
        setConflictMessage(error.message);
      } else {
        setFormError(error instanceof Error ? error.message : "Could not publish program.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (actorOverride === undefined && sessionQuery.isLoading) {
    return <CapstoneLoadingState label="Verifying employer permissions..." />;
  }

  if (!actor || !authorized) {
    return (
      <CapstonePermissionDeniedState message="Only verified employers can configure referral programs." />
    );
  }

  const latestTermsProgram = termsProgram
    ? termsProgram.versions.find((v) => v.version === termsProgram.currentVersion)
    : null;

  return (
    <main aria-labelledby={headingId} className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="space-y-2 border-b border-slate-200 pb-4">
        <h1 id={headingId} className="text-2xl font-semibold text-slate-900">
          Employer Referral Programs
        </h1>
        <p className="text-sm text-slate-600">
          Configure eligible roles, referrer rules, candidate consent, attribution windows,
          duplicate handling, reward conditions, caps, exclusions, and published terms.
        </p>
      </header>

      <LiveStatusRegion message={statusMessage} />
      {!online && <OfflineBanner />}
      {conflictMessage && <CapstoneConflictState message={conflictMessage} onRefresh={refresh} />}
      {statusMessage && (
        <CapstoneSuccessState>
          <p className="font-semibold">Referral program updated</p>
          <p>{statusMessage}</p>
        </CapstoneSuccessState>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <section aria-label="Configure referral program" className="lg:col-span-3">
          <form
            onSubmit={handleSubmit}
            noValidate
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-900">
                {editing ? "Publish a new immutable program version" : "Create a referral program"}
              </h2>
              {editing && (
                <button
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    setForm(EMPTY_FORM);
                    setFieldErrors({});
                  }}
                  className="text-xs font-semibold text-blue-700 underline"
                >
                  Cancel version edit
                </button>
              )}
            </div>

            {formError && (
              <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
                {formError}
              </div>
            )}

            <div>
              <label htmlFor="program-name" className="block text-sm font-medium text-slate-700">
                Program name
              </label>
              <input
                id="program-name"
                value={form.name}
                onChange={(e) => {
                  setForm((current) => ({ ...current, name: e.target.value }));
                  clearError("name");
                }}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "program-name-err" : undefined}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
              {fieldErrors.name && (
                <p id="program-name-err" className="mt-1 text-xs text-red-700">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <fieldset aria-describedby={fieldErrors.eligibleRoles ? "eligible-roles-err" : undefined}>
              <legend className="text-sm font-medium text-slate-700">
                Eligible roles &amp; opportunity versions
              </legend>
              <div className="mt-2 space-y-2">
                {form.eligibleRoles.map((role, index) => (
                  <div key={index} className="flex flex-wrap items-end gap-2">
                    <div className="flex-1">
                      <label
                        htmlFor={`eligible-role-${index}`}
                        className="block text-xs text-slate-600"
                      >
                        Role ID {index + 1}
                      </label>
                      <input
                        id={`eligible-role-${index}`}
                        value={role.roleId}
                        onChange={(e) => updateEligibleRole(index, { roleId: e.target.value })}
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div className="w-32">
                      <label
                        htmlFor={`opportunity-version-${index}`}
                        className="block text-xs text-slate-600"
                      >
                        Opportunity version {index + 1}
                      </label>
                      <input
                        id={`opportunity-version-${index}`}
                        type="number"
                        min={1}
                        value={role.opportunityVersion}
                        onChange={(e) =>
                          updateEligibleRole(index, {
                            opportunityVersion: toNumber(e.target.value),
                          })
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                    {form.eligibleRoles.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((current) => ({
                            ...current,
                            eligibleRoles: current.eligibleRoles.filter((_, i) => i !== index),
                          }))
                        }
                        className="rounded border border-slate-300 px-2 py-1.5 text-xs text-slate-700"
                      >
                        Remove role {index + 1}
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  setForm((current) => ({
                    ...current,
                    eligibleRoles: [
                      ...current.eligibleRoles,
                      { roleId: "", opportunityVersion: 1 },
                    ],
                  }))
                }
                className="mt-2 rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700"
              >
                Add eligible role
              </button>
              {fieldErrors.eligibleRoles && (
                <p id="eligible-roles-err" className="mt-1 text-xs text-red-700">
                  {fieldErrors.eligibleRoles}
                </p>
              )}
            </fieldset>

            <fieldset aria-describedby={fieldErrors.allowedReferrerRoles ? "referrer-roles-err" : undefined}>
              <legend className="text-sm font-medium text-slate-700">Eligible referrer roles</legend>
              <div className="mt-2 flex flex-wrap gap-3">
                {REFERRER_ROLE_OPTIONS.map((role) => (
                  <label key={role} className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.referrerRules.allowedReferrerRoles.includes(role)}
                      onChange={() => toggleReferrerRole(role)}
                    />
                    {role}
                  </label>
                ))}
              </div>
              {fieldErrors.allowedReferrerRoles && (
                <p id="referrer-roles-err" className="mt-1 text-xs text-red-700">
                  {fieldErrors.allowedReferrerRoles}
                </p>
              )}
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="max-referrals-per-referrer" className="block text-sm font-medium text-slate-700">
                  Max referrals per referrer
                </label>
                <input
                  id="max-referrals-per-referrer"
                  type="number"
                  min={1}
                  value={form.referrerRules.maxReferralsPerReferrer}
                  onChange={(e) => {
                    setForm((current) => ({
                      ...current,
                      referrerRules: {
                        ...current.referrerRules,
                        maxReferralsPerReferrer: toNumber(e.target.value),
                      },
                    }));
                    clearError("maxReferralsPerReferrer");
                  }}
                  aria-invalid={Boolean(fieldErrors.maxReferralsPerReferrer)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                {fieldErrors.maxReferralsPerReferrer && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.maxReferralsPerReferrer}</p>
                )}
              </div>

              <div>
                <label htmlFor="attribution-window" className="block text-sm font-medium text-slate-700">
                  Attribution window (days)
                </label>
                <input
                  id="attribution-window"
                  type="number"
                  min={1}
                  max={365}
                  value={form.attributionWindowDays}
                  onChange={(e) => {
                    setForm((current) => ({
                      ...current,
                      attributionWindowDays: toNumber(e.target.value),
                    }));
                    clearError("attributionWindowDays");
                  }}
                  aria-invalid={Boolean(fieldErrors.attributionWindowDays)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                {fieldErrors.attributionWindowDays && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.attributionWindowDays}</p>
                )}
              </div>

              <div>
                <label htmlFor="duplicate-handling" className="block text-sm font-medium text-slate-700">
                  Duplicate handling
                </label>
                <select
                  id="duplicate-handling"
                  value={form.duplicateHandling}
                  onChange={(e) =>
                    setForm((current) => ({
                      ...current,
                      duplicateHandling: e.target.value as ReferralProgramInput["duplicateHandling"],
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  {DUPLICATE_HANDLING.map((option) => (
                    <option key={option} value={option}>
                      {DUPLICATE_HANDLING_LABELS[option]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="challenge-window" className="block text-sm font-medium text-slate-700">
                  Challenge window (days)
                </label>
                <input
                  id="challenge-window"
                  type="number"
                  min={0}
                  max={60}
                  value={form.challengeWindowDays}
                  onChange={(e) => {
                    setForm((current) => ({
                      ...current,
                      challengeWindowDays: toNumber(e.target.value),
                    }));
                    clearError("challengeWindowDays");
                  }}
                  aria-invalid={Boolean(fieldErrors.challengeWindowDays)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                {fieldErrors.challengeWindowDays && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.challengeWindowDays}</p>
                )}
              </div>

              <div>
                <label htmlFor="retention-days" className="block text-sm font-medium text-slate-700">
                  Required retention days
                </label>
                <input
                  id="retention-days"
                  type="number"
                  min={0}
                  value={
                    form.rewardConditions.find((c) => c.type === "retention_days")?.retentionDays ?? 0
                  }
                  onChange={(e) => {
                    const days = toNumber(e.target.value);
                    setForm((current) => ({
                      ...current,
                      rewardConditions: [
                        { type: "placement_verified", retentionDays: null },
                        { type: "retention_days", retentionDays: days },
                      ],
                    }));
                    clearError("rewardConditions");
                  }}
                  aria-invalid={Boolean(fieldErrors.rewardConditions)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                {fieldErrors.rewardConditions && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.rewardConditions}</p>
                )}
              </div>

              <div>
                <label htmlFor="reward-asset" className="block text-sm font-medium text-slate-700">
                  Reward asset
                </label>
                <input
                  id="reward-asset"
                  value={form.reward.asset}
                  onChange={(e) => {
                    setForm((current) => ({
                      ...current,
                      reward: { ...current.reward, asset: e.target.value },
                    }));
                    clearError("asset");
                  }}
                  aria-invalid={Boolean(fieldErrors.asset)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                {fieldErrors.asset && <p className="mt-1 text-xs text-red-700">{fieldErrors.asset}</p>}
              </div>

              <div>
                <label htmlFor="reward-amount" className="block text-sm font-medium text-slate-700">
                  Reward amount (minor units)
                </label>
                <input
                  id="reward-amount"
                  type="number"
                  min={0}
                  value={form.reward.amountMinor}
                  onChange={(e) => {
                    setForm((current) => ({
                      ...current,
                      reward: { ...current.reward, amountMinor: toNumber(e.target.value) },
                    }));
                    clearError("amountMinor");
                  }}
                  aria-invalid={Boolean(fieldErrors.amountMinor)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                {fieldErrors.amountMinor && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.amountMinor}</p>
                )}
              </div>

              <div>
                <label htmlFor="reward-fee" className="block text-sm font-medium text-slate-700">
                  Fee (basis points)
                </label>
                <input
                  id="reward-fee"
                  type="number"
                  min={0}
                  max={10000}
                  value={form.reward.feeBps}
                  onChange={(e) => {
                    setForm((current) => ({
                      ...current,
                      reward: { ...current.reward, feeBps: toNumber(e.target.value) },
                    }));
                    clearError("feeBps");
                  }}
                  aria-invalid={Boolean(fieldErrors.feeBps)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                {fieldErrors.feeBps && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.feeBps}</p>
                )}
              </div>

              <div>
                <label htmlFor="cap-per-referral" className="block text-sm font-medium text-slate-700">
                  Per-referral cap (minor units)
                </label>
                <input
                  id="cap-per-referral"
                  type="number"
                  min={0}
                  value={form.caps.perReferralMinor}
                  onChange={(e) => {
                    setForm((current) => ({
                      ...current,
                      caps: { ...current.caps, perReferralMinor: toNumber(e.target.value) },
                    }));
                    clearError("perReferralMinor");
                  }}
                  aria-invalid={Boolean(fieldErrors.perReferralMinor)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                {fieldErrors.perReferralMinor && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.perReferralMinor}</p>
                )}
              </div>

              <div>
                <label htmlFor="cap-per-program" className="block text-sm font-medium text-slate-700">
                  Program cap (minor units)
                </label>
                <input
                  id="cap-per-program"
                  type="number"
                  min={0}
                  value={form.caps.perProgramMinor}
                  onChange={(e) => {
                    setForm((current) => ({
                      ...current,
                      caps: { ...current.caps, perProgramMinor: toNumber(e.target.value) },
                    }));
                    clearError("perProgramMinor");
                  }}
                  aria-invalid={Boolean(fieldErrors.perProgramMinor)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                {fieldErrors.perProgramMinor && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.perProgramMinor}</p>
                )}
              </div>

              <div>
                <label htmlFor="max-referrals-program" className="block text-sm font-medium text-slate-700">
                  Max referrals per program
                </label>
                <input
                  id="max-referrals-program"
                  type="number"
                  min={1}
                  value={form.caps.maxReferrals}
                  onChange={(e) => {
                    setForm((current) => ({
                      ...current,
                      caps: { ...current.caps, maxReferrals: toNumber(e.target.value) },
                    }));
                    clearError("maxReferrals");
                  }}
                  aria-invalid={Boolean(fieldErrors.maxReferrals)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                {fieldErrors.maxReferrals && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.maxReferrals}</p>
                )}
              </div>

              <div>
                <label htmlFor="terms-version" className="block text-sm font-medium text-slate-700">
                  Terms version
                </label>
                <input
                  id="terms-version"
                  value={form.termsVersion}
                  onChange={(e) => {
                    setForm((current) => ({ ...current, termsVersion: e.target.value }));
                    clearError("termsVersion");
                  }}
                  aria-invalid={Boolean(fieldErrors.termsVersion)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                {fieldErrors.termsVersion && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.termsVersion}</p>
                )}
              </div>
            </div>

            <fieldset aria-describedby={fieldErrors.exclusions ? "exclusions-err" : undefined}>
              <legend className="text-sm font-medium text-slate-700">Exclusions</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {REFERRAL_EXCLUSIONS.map((exclusion) => {
                  const mandatory = MANDATORY_EXCLUSIONS.includes(exclusion);
                  return (
                    <label key={exclusion} className="flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        disabled={mandatory}
                        checked={mandatory || form.exclusions.includes(exclusion)}
                        onChange={() => toggleExclusion(exclusion)}
                      />
                      {REFERRAL_EXCLUSION_LABELS[exclusion]}
                      {mandatory && <span className="text-xs text-slate-500">(required)</span>}
                    </label>
                  );
                })}
              </div>
              {fieldErrors.exclusions && (
                <p id="exclusions-err" className="mt-1 text-xs text-red-700">
                  {fieldErrors.exclusions}
                </p>
              )}
            </fieldset>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked disabled />
              Candidate consent is required for every referral
            </label>

            <div>
              <label htmlFor="published-terms" className="block text-sm font-medium text-slate-700">
                Published terms
              </label>
              <textarea
                id="published-terms"
                rows={3}
                value={form.publishedTerms}
                onChange={(e) => {
                  setForm((current) => ({ ...current, publishedTerms: e.target.value }));
                  clearError("publishedTerms");
                }}
                aria-invalid={Boolean(fieldErrors.publishedTerms)}
                aria-describedby={fieldErrors.publishedTerms ? "published-terms-err" : undefined}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
              {fieldErrors.publishedTerms && (
                <p id="published-terms-err" className="mt-1 text-xs text-red-700">
                  {fieldErrors.publishedTerms}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !online}
              className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {isSubmitting
                ? "Saving..."
                : editing
                  ? "Save new immutable version"
                  : "Save referral program"}
            </button>
          </form>
        </section>

        <aside aria-label="Program terms preview" className="lg:col-span-2">
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-5">
            <h2 className="text-base font-semibold text-slate-900">Published terms preview</h2>
            <p className="text-sm text-slate-600">
              Candidates and referrers see these terms exactly when a referral is attributed.
            </p>
            <p className="text-sm font-medium text-slate-800">
              {form.name.trim() || "Untitled referral program"}{" "}
              {form.termsVersion.trim() ? `(${form.termsVersion.trim()})` : ""}
            </p>
            <p className="whitespace-pre-wrap text-sm text-slate-600">
              {form.publishedTerms.trim() || "Published terms are not set yet."}
            </p>
            <dl className="space-y-1 text-xs text-slate-600">
              <div>
                <dt className="inline font-medium text-slate-700">Attribution: </dt>
                <dd className="inline">{form.attributionWindowDays} days</dd>
              </div>
              <div>
                <dt className="inline font-medium text-slate-700">Duplicate rule: </dt>
                <dd className="inline">{DUPLICATE_HANDLING_LABELS[form.duplicateHandling]}</dd>
              </div>
              <div>
                <dt className="inline font-medium text-slate-700">Reward: </dt>
                <dd className="inline">
                  {form.reward.amountMinor} {form.reward.asset} minor units (fee {form.reward.feeBps} bps)
                </dd>
              </div>
              <div>
                <dt className="inline font-medium text-slate-700">Caps: </dt>
                <dd className="inline">
                  {form.caps.perReferralMinor} per referral / {form.caps.perProgramMinor} per program /{" "}
                  {form.caps.maxReferrals} referrals
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>

      <section aria-label="Referral programs" className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">Referral programs</h2>
        {programsQuery.isLoading && <CapstoneLoadingState label="Loading referral programs..." />}
        {programsQuery.isError && (
          <CapstoneErrorState
            message={
              programsQuery.error instanceof Error
                ? programsQuery.error.message
                : "Failed to load referral programs."
            }
            onRetry={refresh}
          />
        )}
        {!programsQuery.isLoading && !programsQuery.isError && programs.length === 0 && (
          <CapstoneEmptyState
            title="No referral programs yet"
            description="Create a program above to publish referral terms for your roles."
          />
        )}
        {programs.length > 0 && (
          <ul className="grid gap-4 md:grid-cols-2">
            {programs.map((program) => {
              const latest = program.versions.find((v) => v.version === program.currentVersion);
              return (
                <li
                  key={program.id}
                  className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-900">{latest?.name ?? program.id}</h3>
                      <p className="text-xs text-slate-500">
                        {program.id} &middot; version {program.currentVersion} (immutable) &middot;{" "}
                        {program.versions.length} version(s)
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLES[program.status]}`}
                    >
                      {program.status}
                    </span>
                  </div>
                  {latest && (
                    <>
                      <p className="text-sm text-slate-600">
                        Eligible roles:{" "}
                        {latest.eligibleRoles
                          .map((role) => `${role.roleId} (opp v${role.opportunityVersion})`)
                          .join(", ")}
                      </p>
                      <p className="text-xs text-slate-500">
                        Attribution {latest.attributionWindowDays} days &middot;{" "}
                        {DUPLICATE_HANDLING_LABELS[latest.duplicateHandling]} &middot; Terms{" "}
                        {latest.termsVersion}
                      </p>
                    </>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {program.status === "draft" && (
                      <button
                        type="button"
                        disabled={isSubmitting || !online}
                        onClick={() => handlePublish(program)}
                        className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        Publish program {program.id}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startNewVersion(program)}
                      className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Start new version for {program.id}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTermsProgram(program)}
                      className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      View terms for {program.id}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <AccessibleDialog
        open={termsProgram !== null}
        title={`Published terms for ${termsProgram?.id ?? ""}`}
        description={`Terms version ${latestTermsProgram?.termsVersion ?? ""} (program version ${
          termsProgram?.currentVersion ?? ""
        } is immutable)`}
        onClose={() => setTermsProgram(null)}
      >
        {latestTermsProgram && (
          <div className="space-y-3 text-sm text-slate-700">
            <p className="whitespace-pre-wrap">{latestTermsProgram.publishedTerms}</p>
            <p>
              Reward: {latestTermsProgram.reward.amountMinor} {latestTermsProgram.reward.asset}{" "}
              minor units, fee {latestTermsProgram.reward.feeBps} bps.
            </p>
            <p>
              Caps: {latestTermsProgram.caps.perReferralMinor} per referral /{" "}
              {latestTermsProgram.caps.perProgramMinor} per program /{" "}
              {latestTermsProgram.caps.maxReferrals} referrals.
            </p>
            <p>
              Exclusions:{" "}
              {latestTermsProgram.exclusions
                .map((exclusion) => REFERRAL_EXCLUSION_LABELS[exclusion])
                .join("; ")}
            </p>
          </div>
        )}
      </AccessibleDialog>
    </main>
  );
}
