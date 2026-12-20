"use client";

import React, { useCallback, useId, useMemo, useRef, useState } from "react";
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
import type { CareerActor, CareerRole } from "@/src/features/career/shared/workflow";
import {
  buildFairCandidateNoticePreview,
  cancellationApi,
  evaluateDefaultRescheduleEligibility,
  type CancellationApiClient,
} from "./api/cancellation";
import {
  CANCELLATION_COORDINATOR_ROLES,
  CANCELLATION_ROLE_ALLOWLIST,
  REASON_CODE_LABELS,
  STATUS_LABELS,
  type CancellationReasonCode,
  type CancellationRecord,
  type EscalationLevel,
} from "./types";

interface CancellationViewProps {
  api?: CancellationApiClient;
  actorOverride?: CareerActor | null;
  initialRecords?: CancellationRecord[];
}

export function CancellationView({
  api = cancellationApi,
  actorOverride,
  initialRecords,
}: CancellationViewProps) {
  const headingId = useId();
  const online = useOnlineStatus();
  const queryClient = useQueryClient();

  const [selected, setSelected] = useState<CancellationRecord | null>(null);
  const [drawerMode, setDrawerMode] = useState<"cancel" | "no_show" | "preview" | "escalate" | null>(
    null,
  );
  const [reasonCode, setReasonCode] = useState<CancellationReasonCode>("schedule_conflict");
  const [reasonNote, setReasonNote] = useState("");
  const [noticeHours, setNoticeHours] = useState<number>(24);
  const [party, setParty] = useState<"candidate" | "employer">("candidate");
  const [evidenceRefId, setEvidenceRefId] = useState("");
  const [evidenceFileName, setEvidenceFileName] = useState("");
  const [rescheduleEligible, setRescheduleEligible] = useState(true);
  const [escalationLevel, setEscalationLevel] = useState<Exclude<EscalationLevel, "none">>(
    "coordinator_review",
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const idempotencyKeys = useRef(new Map<string, string>());
  const getIntentKey = (intent: string) => {
    const existing = idempotencyKeys.current.get(intent);
    if (existing) return existing;
    const next = newIdempotencyKey();
    idempotencyKeys.current.set(intent, next);
    return next;
  };
  const clearIntentKey = (intent: string) => {
    idempotencyKeys.current.delete(intent);
  };

  const sessionQuery = useQuery({
    queryKey: ["career", "session"],
    queryFn: careerApi.session,
    enabled: actorOverride === undefined,
  });

  const actor = actorOverride !== undefined ? actorOverride : sessionQuery.data ?? null;
  const authorized = isRoleAllowed(actor, CANCELLATION_ROLE_ALLOWLIST);
  const isCoordinator = isRoleAllowed(actor, CANCELLATION_COORDINATOR_ROLES);
  const actorRole: CareerRole = actor?.roles[0] ?? "student";

  const listQuery = useQuery({
    queryKey: ["career", "interview-cancellations", actor?.tenantId ?? ""],
    queryFn: () => api.listCancellations(actor!.tenantId),
    enabled: Boolean(actor?.tenantId && authorized && initialRecords === undefined),
    initialData: initialRecords,
  });

  const records = useMemo(
    () => (listQuery.data ?? []).filter((r) => r.tenantId === actor?.tenantId),
    [listQuery.data, actor?.tenantId],
  );

  const resetDrawer = useCallback(() => {
    setDrawerMode(null);
    setSelected(null);
    setFormError(null);
    setReasonNote("");
    setEvidenceRefId("");
    setEvidenceFileName("");
  }, []);

  const openAction = (
    record: CancellationRecord,
    mode: "cancel" | "no_show" | "preview" | "escalate",
  ) => {
    setSelected(record);
    setDrawerMode(mode);
    setFormError(null);
    setReasonCode(record.reasonCode);
    setReasonNote("");
    setNoticeHours(record.noticeHours);
    setParty(isCoordinator ? "employer" : "candidate");
    setRescheduleEligible(
      evaluateDefaultRescheduleEligibility(record.status, record.noticeHours, record.reasonCode),
    );
    setEvidenceRefId("");
    setEvidenceFileName("");
    setEscalationLevel("coordinator_review");
  };

  const handleRefresh = async () => {
    setConflictError(null);
    setStatusMessage("Refreshed interview cancellation records.");
    await queryClient.invalidateQueries({
      queryKey: ["career", "interview-cancellations", actor?.tenantId ?? ""],
    });
  };

  const handleMutationError = (error: unknown) => {
    if (error instanceof CareerWorkflowError) {
      if (error.code === "STALE_VERSION" || error.code === "CONFLICT") {
        setConflictError(error.message);
        setDrawerMode(null);
        return;
      }
      if (error.code === "OFFLINE") {
        setFormError("You are offline. Reconnect before submitting.");
        return;
      }
      setFormError(error.message);
      return;
    }
    setFormError("Unable to complete request. Please try again.");
  };

  const handleSubmitCancellation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!actor || !selected || isSubmitting) return;
    if (!online) {
      setFormError("You are offline. Reconnect before recording a cancellation.");
      return;
    }
    if (!reasonNote.trim()) {
      setFormError("Please enter a reason note.");
      return;
    }
    const intent = `cancel:${selected.interviewId}:${selected.version}:${reasonCode}:${party}`;
    setIsSubmitting(true);
    setFormError(null);
    try {
      const updated = await api.recordCancellation(
        {
          interviewId: selected.interviewId,
          tenantId: actor.tenantId,
          actorId: actor.id,
          actorRole,
          cancelledBy: isCoordinator ? party : "candidate",
          reasonCode,
          reasonNote,
          noticeHours,
          rescheduleEligible,
          idempotencyKey: getIntentKey(intent),
          expectedVersion: selected.version,
        },
        selected.status,
      );
      clearIntentKey(intent);
      await queryClient.invalidateQueries({
        queryKey: ["career", "interview-cancellations", actor.tenantId],
      });
      setStatusMessage(
        `Interview ${updated.interviewId} marked as ${STATUS_LABELS[updated.status]}.`,
      );
      resetDrawer();
    } catch (error) {
      handleMutationError(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitNoShow = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!actor || !selected || isSubmitting) return;
    if (!online) {
      setFormError("You are offline. Reconnect before recording a no-show.");
      return;
    }
    if (!reasonNote.trim()) {
      setFormError("Please enter a reason note.");
      return;
    }
    const intent = `noshow:${selected.interviewId}:${selected.version}:${party}`;
    setIsSubmitting(true);
    setFormError(null);
    try {
      const attendanceEvidence = evidenceRefId.trim()
        ? {
            referenceId: evidenceRefId.trim(),
            fileName: evidenceFileName.trim() || undefined,
            recordedAt: new Date().toISOString(),
            isPrivate: true as const,
          }
        : null;
      const updated = await api.recordNoShow(
        {
          interviewId: selected.interviewId,
          tenantId: actor.tenantId,
          actorId: actor.id,
          actorRole,
          noShowParty: party,
          reasonCode,
          reasonNote,
          noticeHours: 0,
          attendanceEvidence,
          rescheduleEligible,
          idempotencyKey: getIntentKey(intent),
          expectedVersion: selected.version,
        },
        selected.status,
      );
      clearIntentKey(intent);
      await queryClient.invalidateQueries({
        queryKey: ["career", "interview-cancellations", actor.tenantId],
      });
      setStatusMessage(
        `No-show recorded for ${updated.interviewId} (${STATUS_LABELS[updated.status]}).`,
      );
      resetDrawer();
    } catch (error) {
      handleMutationError(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEscalate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!actor || !selected || isSubmitting) return;
    if (!online) {
      setFormError("You are offline. Reconnect before escalating.");
      return;
    }
    if (!reasonNote.trim()) {
      setFormError("Provide a reason for escalation.");
      return;
    }
    const intent = `escalate:${selected.interviewId}:${selected.version}:${escalationLevel}`;
    setIsSubmitting(true);
    setFormError(null);
    try {
      const updated = await api.escalateIncident(
        {
          interviewId: selected.interviewId,
          tenantId: actor.tenantId,
          actorId: actor.id,
          actorRole,
          escalationLevel,
          reasonCode,
          reasonNote,
          idempotencyKey: getIntentKey(intent),
          expectedVersion: selected.version,
        },
        selected.status,
      );
      clearIntentKey(intent);
      await queryClient.invalidateQueries({
        queryKey: ["career", "interview-cancellations", actor.tenantId],
      });
      setStatusMessage(`Incident escalated for ${updated.interviewId}.`);
      resetDrawer();
    } catch (error) {
      handleMutationError(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendNotice = async () => {
    if (!actor || !selected || isSubmitting) return;
    if (!online) {
      setFormError("You are offline. Reconnect before sending notice.");
      return;
    }
    const preview = buildFairCandidateNoticePreview(selected);
    const intent = `notice:${selected.interviewId}:${selected.version}:${preview.templateId}`;
    setIsSubmitting(true);
    setFormError(null);
    try {
      await api.sendFairCandidateNotice({
        interviewId: selected.interviewId,
        tenantId: actor.tenantId,
        actorId: actor.id,
        actorRole,
        templateId: preview.templateId,
        reason: "Fair candidate notification dispatched after review.",
        idempotencyKey: getIntentKey(intent),
        expectedVersion: selected.version,
      });
      clearIntentKey(intent);
      await queryClient.invalidateQueries({
        queryKey: ["career", "interview-cancellations", actor.tenantId],
      });
      setStatusMessage(`Fair candidate notice sent for ${selected.interviewId}.`);
      resetDrawer();
    } catch (error) {
      handleMutationError(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const previewCopy = useMemo(
    () => (selected && drawerMode === "preview" ? buildFairCandidateNoticePreview(selected) : null),
    [selected, drawerMode],
  );

  if (actorOverride === undefined && sessionQuery.isLoading) {
    return <CapstoneLoadingState label="Verifying career session..." />;
  }

  if (!actor || !authorized) {
    return (
      <CapstonePermissionDeniedState message="Your role is not authorized to view or manage interview cancellations." />
    );
  }

  return (
    <main aria-labelledby={headingId} className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="space-y-2 border-b border-slate-200 pb-4">
        <h1 id={headingId} className="text-2xl font-bold tracking-tight text-slate-900">
          Interview Cancellation &amp; No-Shows
        </h1>
        <p className="text-sm text-slate-600">
          Record cancellations and no-shows with structured reasons, private attendance evidence,
          reschedule eligibility, and neutral candidate communications.
        </p>
      </header>

      <LiveStatusRegion message={statusMessage} />
      {!online && <OfflineBanner />}
      {conflictError && <CapstoneConflictState message={conflictError} onRefresh={handleRefresh} />}
      {statusMessage && <CapstoneSuccessState title="Updated" message={statusMessage} />}

      {listQuery.isLoading && <CapstoneLoadingState label="Loading interview records..." />}
      {listQuery.isError && (
        <CapstoneErrorState
          message={
            listQuery.error instanceof Error
              ? listQuery.error.message
              : "Failed to load interview records."
          }
          onRetry={handleRefresh}
        />
      )}

      {!listQuery.isLoading && !listQuery.isError && records.length === 0 && (
        <CapstoneEmptyState
          title="No interview cancellations or scheduled interviews"
          description="When interviews are scheduled or cancelled for your organization, they will appear here."
        />
      )}

      {!listQuery.isLoading && !listQuery.isError && records.length > 0 && (
        <section aria-label="Interview outcome records" className="grid gap-4 md:grid-cols-2">
          {records.map((record) => {
            const noticeTone =
              record.noticeHours < 12
                ? "bg-amber-100 text-amber-900"
                : "bg-emerald-100 text-emerald-900";
            return (
              <article
                key={record.interviewId}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        Interview {record.interviewId}
                      </h2>
                      <p className="text-xs text-slate-500">
                        Version {record.version} &middot; Updated{" "}
                        {new Date(record.updatedAt).toLocaleString()}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800">
                      {STATUS_LABELS[record.status]}
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Reason</dt>
                      <dd className="text-slate-800">{REASON_CODE_LABELS[record.reasonCode]}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Notice window</dt>
                      <dd>
                        <span className={`rounded px-2 py-0.5 text-xs font-medium ${noticeTone}`}>
                          {record.noticeHours}h notice
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Reschedule eligible</dt>
                      <dd className="text-slate-800">
                        {record.rescheduleEligible ? "Yes" : "No"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Escalation</dt>
                      <dd className="text-slate-800 capitalize">
                        {record.escalationLevel.replaceAll("_", " ")}
                      </dd>
                    </div>
                  </dl>

                  {record.attendanceEvidence && (
                    <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                      Private attendance evidence attached (ref:{" "}
                      <span className="font-mono">{record.attendanceEvidence.referenceId}</span>)
                    </p>
                  )}

                  <details className="rounded-md border border-slate-200 p-3">
                    <summary className="cursor-pointer text-xs font-semibold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
                      Audit timeline ({record.history.length})
                    </summary>
                    <ol className="mt-2 space-y-2 border-l border-slate-200 pl-3 text-xs text-slate-600">
                      {record.history.map((entry) => (
                        <li key={entry.id}>
                          <div className="font-medium text-slate-800">
                            v{entry.version}: {STATUS_LABELS[entry.fromStatus]} &rarr;{" "}
                            {STATUS_LABELS[entry.toStatus]}
                          </div>
                          <div>
                            Actor: {entry.actorId} ({entry.actorRole}) &middot;{" "}
                            {new Date(entry.timestamp).toLocaleString()}
                          </div>
                          <div>Reason: {entry.reason}</div>
                        </li>
                      ))}
                    </ol>
                  </details>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    disabled={!online}
                    onClick={() => openAction(record, "cancel")}
                    className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    Record cancellation
                  </button>
                  {isCoordinator && (
                    <button
                      type="button"
                      disabled={!online}
                      onClick={() => openAction(record, "no_show")}
                      className="rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                    >
                      Record no-show
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openAction(record, "preview")}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    Preview fair notice
                  </button>
                  {isCoordinator && (
                    <button
                      type="button"
                      disabled={!online}
                      onClick={() => openAction(record, "escalate")}
                      className="rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                    >
                      Escalate
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      <AccessibleDialog
        open={drawerMode === "cancel" && selected !== null}
        variant="drawer"
        title={`Record cancellation — ${selected?.interviewId ?? ""}`}
        description={`Acting as ${actor.id} (${actorRole}). Tenant: ${actor.tenantId}.`}
        onClose={resetDrawer}
      >
        <form onSubmit={handleSubmitCancellation} className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
              {formError}
            </div>
          )}
          {isCoordinator && (
            <div>
              <label htmlFor="cancel-party" className="block text-sm font-medium text-slate-700">
                Cancelled by
              </label>
              <select
                id="cancel-party"
                value={party}
                onChange={(e) => setParty(e.target.value as "candidate" | "employer")}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="candidate">Candidate</option>
                <option value="employer">Employer</option>
              </select>
            </div>
          )}
          <div>
            <label htmlFor="cancel-reason-code" className="block text-sm font-medium text-slate-700">
              Reason code
            </label>
            <select
              id="cancel-reason-code"
              value={reasonCode}
              onChange={(e) => setReasonCode(e.target.value as CancellationReasonCode)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              {Object.entries(REASON_CODE_LABELS).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cancel-notice-hours" className="block text-sm font-medium text-slate-700">
              Notice hours before interview
            </label>
            <input
              id="cancel-notice-hours"
              type="number"
              min={0}
              value={noticeHours}
              onChange={(e) => setNoticeHours(Math.max(0, Number(e.target.value)))}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="cancel-reason-note" className="block text-sm font-medium text-slate-700">
              Reason note (kept private)
            </label>
            <textarea
              id="cancel-reason-note"
              required
              rows={3}
              value={reasonNote}
              onChange={(e) => setReasonNote(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={rescheduleEligible}
              onChange={(e) => setRescheduleEligible(e.target.checked)}
            />
            Eligible for reschedule
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={resetDrawer}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !online}
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {isSubmitting ? "Submitting..." : "Confirm cancellation"}
            </button>
          </div>
        </form>
      </AccessibleDialog>

      <AccessibleDialog
        open={drawerMode === "no_show" && selected !== null}
        variant="drawer"
        title={`Record no-show — ${selected?.interviewId ?? ""}`}
        description="Attendance evidence references remain private and are never logged or emitted."
        onClose={resetDrawer}
      >
        <form onSubmit={handleSubmitNoShow} className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
              {formError}
            </div>
          )}
          <div>
            <label htmlFor="noshow-party" className="block text-sm font-medium text-slate-700">
              No-show party
            </label>
            <select
              id="noshow-party"
              value={party}
              onChange={(e) => setParty(e.target.value as "candidate" | "employer")}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="candidate">Candidate</option>
              <option value="employer">Employer</option>
            </select>
          </div>
          <div>
            <label htmlFor="noshow-reason-code" className="block text-sm font-medium text-slate-700">
              Reason code
            </label>
            <select
              id="noshow-reason-code"
              value={reasonCode}
              onChange={(e) => setReasonCode(e.target.value as CancellationReasonCode)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              {Object.entries(REASON_CODE_LABELS).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="noshow-evidence-ref" className="block text-sm font-medium text-slate-700">
              Private attendance evidence reference ID (optional)
            </label>
            <input
              id="noshow-evidence-ref"
              type="text"
              placeholder="evd-private-..."
              value={evidenceRefId}
              onChange={(e) => setEvidenceRefId(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="noshow-evidence-file" className="block text-sm font-medium text-slate-700">
              Evidence filename (optional, kept private)
            </label>
            <input
              id="noshow-evidence-file"
              type="text"
              placeholder="call-log.pdf"
              value={evidenceFileName}
              onChange={(e) => setEvidenceFileName(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="noshow-reason-note" className="block text-sm font-medium text-slate-700">
              Reason note (kept private)
            </label>
            <textarea
              id="noshow-reason-note"
              required
              rows={3}
              value={reasonNote}
              onChange={(e) => setReasonNote(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={rescheduleEligible}
              onChange={(e) => setRescheduleEligible(e.target.checked)}
            />
            Allow fair reschedule opportunity
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={resetDrawer}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !online}
              className="rounded-md bg-amber-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {isSubmitting ? "Submitting..." : "Confirm no-show"}
            </button>
          </div>
        </form>
      </AccessibleDialog>

      <AccessibleDialog
        open={drawerMode === "escalate" && selected !== null}
        variant="dialog"
        title={`Escalate incident — ${selected?.interviewId ?? ""}`}
        description="Route repeated or high-impact cancellations/no-shows for review."
        onClose={resetDrawer}
      >
        <form onSubmit={handleEscalate} className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
              {formError}
            </div>
          )}
          <div>
            <label htmlFor="escalation-level" className="block text-sm font-medium text-slate-700">
              Escalation level
            </label>
            <select
              id="escalation-level"
              value={escalationLevel}
              onChange={(e) =>
                setEscalationLevel(e.target.value as Exclude<EscalationLevel, "none">)
              }
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="coordinator_review">Coordinator review</option>
              <option value="hr_compliance">HR &amp; compliance</option>
              <option value="executive_review">Executive review</option>
            </select>
          </div>
          <div>
            <label htmlFor="escalation-reason" className="block text-sm font-medium text-slate-700">
              Escalation reason
            </label>
            <textarea
              id="escalation-reason"
              required
              rows={3}
              value={reasonNote}
              onChange={(e) => setReasonNote(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={resetDrawer}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !online}
              className="rounded-md bg-red-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {isSubmitting ? "Escalating..." : "Submit escalation"}
            </button>
          </div>
        </form>
      </AccessibleDialog>

      <AccessibleDialog
        open={drawerMode === "preview" && previewCopy !== null}
        variant="dialog"
        title="Fair candidate communication preview"
        description="Neutral, non-punitive message template reviewed before sending."
        onClose={resetDrawer}
      >
        {previewCopy && (
          <div className="space-y-4">
            {formError && (
              <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
                {formError}
              </div>
            )}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Template: {previewCopy.templateId} &middot; Tone: Neutral, non-punitive
              </div>
              <div className="mt-2 font-semibold">Subject: {previewCopy.subject}</div>
              <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-700">
                {previewCopy.body}
              </pre>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={resetDrawer}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Close
              </button>
              {isCoordinator && (
                <button
                  type="button"
                  disabled={isSubmitting || !online}
                  onClick={handleSendNotice}
                  className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {isSubmitting ? "Sending..." : "Send fair notice"}
                </button>
              )}
            </div>
          </div>
        )}
      </AccessibleDialog>
    </main>
  );
}
