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
  referralRewardsApi,
  rewardErrorMessage,
  type ReferralRewardsApiClient,
} from "./api/referralRewards";
import {
  computeRewardBreakdown,
  getRewardActionBlockReason,
  isChallengeWindowOpen,
  isDisputeFrozen,
  REWARD_ACTION_IDS,
  REWARD_ACTION_LABELS,
  REWARD_ERROR_MESSAGES,
  REWARD_STATUS_LABELS,
  SETTLEMENT_ROLES,
  type ReferralRewardRecord,
  type RewardActionId,
} from "./types";

interface ReferralRewardsViewProps {
  api?: ReferralRewardsApiClient;
  actorOverride?: CareerActor | null;
  initialRecords?: ReferralRewardRecord[];
  now?: () => string;
}

const STATUS_STYLES: Readonly<Record<ReferralRewardRecord["status"], string>> = {
  pending: "bg-amber-100 text-amber-900",
  reserved: "bg-blue-100 text-blue-900",
  releasable: "bg-emerald-100 text-emerald-900",
  released: "bg-emerald-100 text-emerald-900",
  refunded: "bg-slate-100 text-slate-700",
  frozen: "bg-red-100 text-red-900",
};

export function ReferralRewardsView({
  api = referralRewardsApi,
  actorOverride,
  initialRecords,
  now = () => new Date().toISOString(),
}: ReferralRewardsViewProps) {
  const headingId = useId();
  const online = useOnlineStatus();
  const queryClient = useQueryClient();

  const sessionQuery = useQuery({
    queryKey: ["career", "session"],
    queryFn: careerApi.session,
    enabled: actorOverride === undefined,
  });

  const actor = actorOverride !== undefined ? actorOverride : sessionQuery.data ?? null;
  const authorized = isRoleAllowed(actor, SETTLEMENT_ROLES);

  const recordsQuery = useQuery({
    queryKey: ["career", "referral-rewards", actor?.tenantId ?? ""],
    queryFn: () => api.listRewardObligations(actor!.tenantId),
    enabled: Boolean(actor?.tenantId && authorized && initialRecords === undefined),
    initialData: initialRecords,
  });

  const records = (recordsQuery.data ?? []).filter(
    (record) => record.tenantId === actor?.tenantId,
  );

  const [pendingAction, setPendingAction] = useState<{
    record: ReferralRewardRecord;
    action: RewardActionId;
  } | null>(null);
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
      queryKey: ["career", "referral-rewards", actor?.tenantId ?? ""],
    });
  };

  const openAction = (record: ReferralRewardRecord, action: RewardActionId) => {
    if (getRewardActionBlockReason(record, action, actor, now())) return;
    setPendingAction({ record, action });
    setFormError(null);
  };

  const closeAction = () => {
    setPendingAction(null);
    setFormError(null);
  };

  const handleConfirm = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!actor || !pendingAction || isSubmitting) return;
    if (!online) {
      setFormError("You are offline. Reconnect before settling the reward.");
      return;
    }
    const { record, action } = pendingAction;
    const intent = `${action}:${record.id}:${record.version}`;
    setIsSubmitting(true);
    setFormError(null);
    try {
      await api.settleRewardAction(record.id, actor.tenantId, action, {
        actorId: actor.id,
        expectedVersion: record.version,
        idempotencyKey: getKey(intent),
      });
      idempotencyKeys.current.delete(intent);
      setStatusMessage(`${REWARD_ACTION_LABELS[action]} completed for ${record.referralId}.`);
      setPendingAction(null);
      await refresh();
    } catch (error) {
      if (
        error instanceof CareerWorkflowError &&
        (error.code === "STALE_VERSION" || error.code === "CONFLICT")
      ) {
        setConflictMessage(error.message);
        setPendingAction(null);
      } else {
        setFormError(rewardErrorMessage(error));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (actorOverride === undefined && sessionQuery.isLoading) {
    return <CapstoneLoadingState label="Verifying settlement permissions..." />;
  }

  if (!actor || !authorized) {
    return (
      <CapstonePermissionDeniedState message="Only finance or administrator roles can settle referral rewards." />
    );
  }

  const pendingBreakdown = pendingAction
    ? computeRewardBreakdown(pendingAction.record)
    : null;

  return (
    <main aria-labelledby={headingId} className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="space-y-2 border-b border-slate-200 pb-4">
        <h1 id={headingId} className="text-2xl font-semibold text-slate-900">
          Settle Verified Referral Rewards
        </h1>
        <p className="text-sm text-slate-600">
          Reserve and release rewards only after placement and retention conditions pass.
          Settlement is replay-safe, capped by funded value, and frozen during eligible disputes.
        </p>
      </header>

      <LiveStatusRegion message={statusMessage} />
      {!online && <OfflineBanner />}
      {conflictMessage && <CapstoneConflictState message={conflictMessage} onRefresh={refresh} />}
      {statusMessage && (
        <CapstoneSuccessState>
          <p className="font-semibold">Reward updated</p>
          <p>{statusMessage}</p>
        </CapstoneSuccessState>
      )}

      <section aria-label="Referral reward obligations" className="space-y-4">
        {recordsQuery.isLoading && <CapstoneLoadingState label="Loading reward obligations..." />}
        {recordsQuery.isError && (
          <CapstoneErrorState
            message={
              recordsQuery.error instanceof Error
                ? recordsQuery.error.message
                : "Failed to load reward obligations."
            }
            onRetry={refresh}
          />
        )}
        {!recordsQuery.isLoading && !recordsQuery.isError && records.length === 0 && (
          <CapstoneEmptyState
            title="No referral rewards to settle"
            description="Verified referral obligations that meet policy conditions will appear here."
          />
        )}

        {records.length > 0 && (
          <ul className="space-y-4">
            {records.map((record) => {
              const frozen = isDisputeFrozen(record);
              const status = frozen ? "frozen" : record.status;
              const breakdown = computeRewardBreakdown(record);
              const challengeOpen = isChallengeWindowOpen(record, now());
              const blockReasons = REWARD_ACTION_IDS.map((action) => ({
                action,
                reason: getRewardActionBlockReason(record, action, actor, now()),
              }));
              return (
                <li
                  key={record.id}
                  className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-semibold text-slate-900">
                        Referral {record.referralId}
                      </h2>
                      <p className="text-xs text-slate-500">
                        Reward {record.id} &middot; program {record.programId} v
                        {record.programVersion} &middot; opportunity v{record.opportunityVersion}{" "}
                        &middot; record v{record.version}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLES[status]}`}
                    >
                      {REWARD_STATUS_LABELS[status]}
                    </span>
                  </div>

                  <dl className="grid gap-3 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="font-medium text-slate-700">Asset &amp; gross reward</dt>
                      <dd className="text-slate-600">
                        {record.amountMinor} {record.asset} minor units
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-700">Fee ({record.feeBps} bps)</dt>
                      <dd className="text-slate-600">
                        {breakdown.feeMinor} {record.asset} minor units
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-700">Net reward</dt>
                      <dd className="text-slate-600">
                        {breakdown.netMinor} {record.asset} minor units
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-700">Payer</dt>
                      <dd className="text-slate-600">{record.payer}</dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-700">Recipient</dt>
                      <dd className="text-slate-600">{record.recipient}</dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-700">Funded / available</dt>
                      <dd className="text-slate-600">
                        {record.fundedMinor} / {breakdown.availableFundedMinor} {record.asset}{" "}
                        minor units
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-700">Reserved / released / refunded</dt>
                      <dd className="text-slate-600">
                        {record.reservedMinor} / {record.releasedMinor} / {record.refundedMinor}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-700">Conditions</dt>
                      <dd className="text-slate-600">
                        Placement {record.conditions.placementVerified ? "verified" : "pending"};
                        retention {record.conditions.retentionDaysCompleted}/
                        {record.conditions.retentionDaysRequired} days
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-700">Challenge window</dt>
                      <dd className="text-slate-600">
                        {challengeOpen ? "Open until " : "Closed as of "}
                        {new Date(record.challengeWindowEndsAt).toLocaleDateString()}
                      </dd>
                    </div>
                  </dl>

                  {breakdown.capApplied && (
                    <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">
                      Payable value is capped by funded value: {breakdown.payableMinor} of{" "}
                      {breakdown.netMinor} {record.asset} minor units.
                    </p>
                  )}

                  {(frozen || record.dispute.state === "resolved") && (
                    <p className="rounded-md bg-red-50 p-2 text-xs text-red-900">
                      Dispute status: {record.dispute.state}
                      {record.dispute.note ? ` - ${record.dispute.note}` : ""}. Settlement is
                      frozen while an eligible dispute is open.
                    </p>
                  )}

                  <div className="flex flex-wrap items-start gap-2 border-t border-slate-100 pt-3">
                    {REWARD_ACTION_IDS.map((action) => {
                      const reason = blockReasons.find((item) => item.action === action)?.reason;
                      return (
                        <div key={action} className="space-y-1">
                          <button
                            type="button"
                            disabled={Boolean(reason) || !online || isSubmitting}
                            onClick={() => openAction(record, action)}
                            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {REWARD_ACTION_LABELS[action]}
                          </button>
                          {reason && (
                            <p className="max-w-xs text-[11px] text-slate-500">
                              {REWARD_ERROR_MESSAGES[reason]}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <AccessibleDialog
        open={pendingAction !== null}
        title={
          pendingAction
            ? `${REWARD_ACTION_LABELS[pendingAction.action]} for ${pendingAction.record.referralId}`
            : ""
        }
        description="Settlement is exactly once. Retrying with the same request key cannot release funds twice."
        onClose={closeAction}
      >
        {pendingAction && pendingBreakdown && (
          <form onSubmit={handleConfirm} className="space-y-4">
            {formError && (
              <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
                {formError}
              </div>
            )}
            <dl className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="font-medium text-slate-700">Action</dt>
                <dd className="text-slate-600">
                  {REWARD_ACTION_LABELS[pendingAction.action]}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-slate-700">Asset</dt>
                <dd className="text-slate-600">{pendingAction.record.asset}</dd>
              </div>
              <div>
                <dt className="font-medium text-slate-700">Gross reward</dt>
                <dd className="text-slate-600">{pendingBreakdown.grossMinor} minor units</dd>
              </div>
              <div>
                <dt className="font-medium text-slate-700">Fee</dt>
                <dd className="text-slate-600">{pendingBreakdown.feeMinor} minor units</dd>
              </div>
              <div>
                <dt className="font-medium text-slate-700">Net reward</dt>
                <dd className="text-slate-600">{pendingBreakdown.netMinor} minor units</dd>
              </div>
              <div>
                <dt className="font-medium text-slate-700">Payable after funded cap</dt>
                <dd className="text-slate-600">{pendingBreakdown.payableMinor} minor units</dd>
              </div>
              <div>
                <dt className="font-medium text-slate-700">Payer</dt>
                <dd className="text-slate-600">{pendingAction.record.payer}</dd>
              </div>
              <div>
                <dt className="font-medium text-slate-700">Recipient</dt>
                <dd className="text-slate-600">{pendingAction.record.recipient}</dd>
              </div>
            </dl>
            <p className="text-xs text-slate-600">
              {pendingAction.action === "refund"
                ? `Reserved value of ${pendingAction.record.reservedMinor} minor units returns to the funder.`
                : pendingBreakdown.capApplied
                  ? "The payable amount is capped by the funded value."
                  : "The reward is fully covered by funded value."}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={closeAction}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !online}
                className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {isSubmitting ? "Settling..." : `Confirm ${pendingAction.action}`}
              </button>
            </div>
          </form>
        )}
      </AccessibleDialog>
    </main>
  );
}
