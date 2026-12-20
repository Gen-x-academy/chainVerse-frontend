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
import { offerApprovalsApi, type OfferApprovalsApiClient } from "./api/offerApprovals";
import {
  APPROVAL_STAGES,
  APPROVAL_STATUS_LABELS,
  canApproveStage,
  OFFER_APPROVAL_ROLE_ALLOWLIST,
  STAGE_LABELS,
  type ApprovalStage,
  type OfferApprovalBundle,
} from "./types";

interface OfferApprovalsViewProps {
  offerId?: string;
  api?: OfferApprovalsApiClient;
  actorOverride?: CareerActor | null;
  initialBundle?: OfferApprovalBundle;
}

const STATUS_BADGE_STYLES = {
  pending: "bg-slate-100 text-slate-800",
  approved: "bg-emerald-100 text-emerald-900",
  rejected: "bg-red-100 text-red-900",
  reapproval_required: "bg-amber-100 text-amber-900",
} as const;

export function OfferApprovalsView({
  offerId = "offer-draft-083-1",
  api = offerApprovalsApi,
  actorOverride,
  initialBundle,
}: OfferApprovalsViewProps) {
  const headingId = useId();
  const online = useOnlineStatus();
  const queryClient = useQueryClient();

  const sessionQuery = useQuery({
    queryKey: ["career", "session"],
    queryFn: careerApi.session,
    enabled: actorOverride === undefined,
  });

  const actor = actorOverride !== undefined ? actorOverride : sessionQuery.data ?? null;
  const authorized = isRoleAllowed(actor, OFFER_APPROVAL_ROLE_ALLOWLIST);

  const bundleQuery = useQuery({
    queryKey: ["career", "offer-approvals", offerId, actor?.tenantId ?? ""],
    queryFn: () => api.listOfferVersions(offerId, actor!.tenantId),
    enabled: Boolean(actor?.tenantId && authorized && initialBundle === undefined),
    initialData: initialBundle,
  });

  const bundle =
    bundleQuery.data && bundleQuery.data.tenantId === actor?.tenantId
      ? bundleQuery.data
      : null;

  const [selectedVersionNumber, setSelectedVersionNumber] = useState<number>(
    initialBundle?.currentVersion ?? 0,
  );
  const [activeStage, setActiveStage] = useState<ApprovalStage | null>(null);
  const [decisionType, setDecisionType] = useState<"approved" | "rejected">("approved");
  const [reason, setReason] = useState("");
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

  const handleRefresh = async () => {
    setConflictMessage(null);
    await queryClient.invalidateQueries({ queryKey: ["career", "offer-approvals", offerId] });
    setStatusMessage("Refreshed offer approval versions.");
  };

  const openDecisionDialog = (stage: ApprovalStage, decision: "approved" | "rejected") => {
    setActiveStage(stage);
    setDecisionType(decision);
    setReason("");
    setFormError(null);
  };

  const handleDecisionSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!actor || !bundle || !activeStage || isSubmitting) return;
    if (!online) {
      setFormError("You are offline. Reconnect before submitting your decision.");
      return;
    }
    if (!reason.trim()) {
      setFormError("A reason is required for every approval or rejection decision.");
      return;
    }
    const intent = `decide:${bundle.offerId}:${bundle.currentVersion}:${activeStage}:${decisionType}`;
    setIsSubmitting(true);
    setFormError(null);
    try {
      await api.submitApprovalDecision({
        offerId: bundle.offerId,
        tenantId: actor.tenantId,
        stage: activeStage,
        decision: decisionType,
        actorId: actor.id,
        reason,
        expectedVersion: bundle.currentVersion,
        idempotencyKey: getKey(intent),
      });
      idempotencyKeys.current.delete(intent);
      setStatusMessage(
        `${STAGE_LABELS[activeStage]} stage marked as ${APPROVAL_STATUS_LABELS[decisionType]}.`,
      );
      setActiveStage(null);
      await queryClient.invalidateQueries({ queryKey: ["career", "offer-approvals", offerId] });
    } catch (error) {
      if (
        error instanceof CareerWorkflowError &&
        (error.code === "STALE_VERSION" || error.code === "CONFLICT")
      ) {
        setConflictMessage(error.message);
        setActiveStage(null);
      } else {
        setFormError(error instanceof Error ? error.message : "Decision failed.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (actorOverride === undefined && sessionQuery.isLoading) {
    return <CapstoneLoadingState label="Verifying approval permissions..." />;
  }

  if (!actor || !authorized) {
    return (
      <CapstonePermissionDeniedState message="Your role is not authorized to review or approve offer versions." />
    );
  }

  const versions = bundle?.versions ?? [];
  const activeVersion =
    versions.find((v) => v.versionNumber === selectedVersionNumber) ??
    versions[versions.length - 1] ??
    null;

  return (
    <main aria-labelledby={headingId} className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="space-y-2 border-b border-slate-200 pb-4">
        <h1 id={headingId} className="text-2xl font-bold tracking-tight text-slate-900">
          Offer Versioning &amp; Approvals
        </h1>
        <p className="text-sm text-slate-600">
          Prior versions are strictly immutable. Material changes automatically flag affected stages
          for reapproval with a complete actor, reason, and timestamp trail.
        </p>
      </header>

      <LiveStatusRegion message={statusMessage} />
      {!online && <OfflineBanner />}
      {conflictMessage && <CapstoneConflictState message={conflictMessage} onRefresh={handleRefresh} />}
      {statusMessage && <CapstoneSuccessState title="Decision recorded" message={statusMessage} />}

      {bundleQuery.isLoading && <CapstoneLoadingState label="Loading offer versions and approvals..." />}
      {bundleQuery.isError && (
        <CapstoneErrorState
          message={bundleQuery.error instanceof Error ? bundleQuery.error.message : "Failed to load approvals."}
          onRetry={handleRefresh}
        />
      )}
      {!bundleQuery.isLoading && !bundleQuery.isError && !bundle && (
        <CapstoneEmptyState
          title="No offer approval workflow found"
          description="Submit an offer draft for approval to start the 5-stage review process."
        />
      )}

      {bundle && (
        <div className="space-y-6">
          <section
            aria-label="Five-stage approval tracker"
            className="rounded-xl border border-slate-200 bg-white p-5"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Approval workflow tracker &mdash; {bundle.offerId} (v{bundle.currentVersion})
              </h2>
            </div>

            <ol className="grid gap-3 md:grid-cols-5">
              {APPROVAL_STAGES.map((stage) => {
                const decision = bundle.decisions.find((d) => d.stage === stage);
                const status = decision?.status ?? "pending";
                const canAct = canApproveStage(actor.roles, stage);
                return (
                  <li
                    key={stage}
                    className="flex flex-col justify-between rounded-lg border border-slate-200 p-3 text-xs"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-slate-900">{STAGE_LABELS[stage]}</span>
                      </div>
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_BADGE_STYLES[status]}`}
                      >
                        {APPROVAL_STATUS_LABELS[status]}
                      </span>
                      <p className="text-slate-600">{decision?.reason || "Pending review."}</p>
                      {decision?.actorId && (
                        <p className="text-slate-500">Actor: {decision.actorId}</p>
                      )}
                      {decision?.decidedAt && (
                        <p className="text-slate-500">
                          {new Date(decision.decidedAt).toLocaleString()}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 flex flex-col gap-1.5 border-t border-slate-100 pt-2">
                      {canAct ? (
                        <>
                          <button
                            type="button"
                            disabled={!online}
                            onClick={() => openDecisionDialog(stage, "approved")}
                            className="rounded bg-emerald-700 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                          >
                            Approve {STAGE_LABELS[stage]}
                          </button>
                          <button
                            type="button"
                            disabled={!online}
                            onClick={() => openDecisionDialog(stage, "rejected")}
                            className="rounded border border-red-300 bg-red-50 px-2 py-1 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50"
                          >
                            Reject {STAGE_LABELS[stage]}
                          </button>
                        </>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          Restricted to authorized stage reviewers
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          <section
            aria-label="Immutable version history and diff viewer"
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900">
                Immutable version history &amp; diff viewer
              </h2>
              <div>
                <label htmlFor="version-selector" className="mr-2 text-xs font-medium text-slate-700">
                  Select version
                </label>
                <select
                  id="version-selector"
                  value={activeVersion?.versionNumber ?? ""}
                  onChange={(e) => setSelectedVersionNumber(Number(e.target.value))}
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                >
                  {versions.map((v) => (
                    <option key={v.versionNumber} value={v.versionNumber}>
                      v{v.versionNumber} (immutable) — {new Date(v.createdAt).toLocaleDateString()}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {activeVersion && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-800">
                    Immutable snapshot
                  </span>
                  {activeVersion.materialChangeDetected && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                      Material change — reapproval required
                    </span>
                  )}
                  <span>
                    Created by {activeVersion.createdBy} &middot; Reason: {activeVersion.reason}
                  </span>
                </div>

                {activeVersion.diffFromPrevious.length === 0 ? (
                  <p className="text-sm text-slate-600">
                    Baseline version (no changes from a previous version).
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[480px] border-collapse text-left text-sm">
                      <caption className="sr-only">
                        Changes in version {activeVersion.versionNumber}
                      </caption>
                      <thead>
                        <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                          <th scope="col" className="py-2 pr-4">Field</th>
                          <th scope="col" className="py-2 pr-4">Previous</th>
                          <th scope="col" className="py-2 pr-4">New</th>
                          <th scope="col" className="py-2">Classification</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeVersion.diffFromPrevious.map((diff) => (
                          <tr key={diff.field}>
                            <th scope="row" className="py-2 pr-4 font-mono text-xs text-slate-900">
                              {diff.field}
                            </th>
                            <td className="py-2 pr-4 text-slate-600">{diff.previousValue}</td>
                            <td className="py-2 pr-4 font-medium text-slate-900">
                              {diff.nextValue}
                            </td>
                            <td className="py-2">
                              {diff.isMaterial ? (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                                  Material
                                </span>
                              ) : (
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                                  Non-material
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      <AccessibleDialog
        open={activeStage !== null}
        variant="dialog"
        title={`${decisionType === "approved" ? "Approve" : "Reject"} ${
          activeStage ? STAGE_LABELS[activeStage] : ""
        } stage`}
        description="A reason is required and will be permanently recorded in the offer approval audit trail."
        onClose={() => setActiveStage(null)}
      >
        <form onSubmit={handleDecisionSubmit} className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
              {formError}
            </div>
          )}
          <div>
            <label htmlFor="approval-reason" className="block text-sm font-medium text-slate-700">
              Decision reason
            </label>
            <textarea
              id="approval-reason"
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActiveStage(null)}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !online}
              className={`rounded-md px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                decisionType === "approved" ? "bg-emerald-700" : "bg-red-700"
              }`}
            >
              {isSubmitting
                ? "Submitting..."
                : decisionType === "approved"
                  ? "Confirm approval"
                  : "Confirm rejection"}
            </button>
          </div>
        </form>
      </AccessibleDialog>
    </main>
  );
}
