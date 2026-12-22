import { apiClient } from "@/src/lib/api-client";
import {
  assertOnline,
  CareerWorkflowError,
  emitCareerAnalytics,
  normalizeWorkflowError,
  WORKFLOW_ERROR_MESSAGES,
} from "@/src/features/career/shared/career-guards";
import type { ReferralRewardRecord, RewardActionId } from "../types";

const BASE = "/career/referral-rewards";

export interface RewardMutationMeta {
  actorId: string;
  idempotencyKey: string;
  expectedVersion: number;
  timestamp?: string;
}

export interface ReferralRewardsApiClient {
  listRewardObligations(tenantId: string): Promise<ReferralRewardRecord[]>;
  settleRewardAction(
    id: string,
    tenantId: string,
    action: RewardActionId,
    meta: RewardMutationMeta,
  ): Promise<ReferralRewardRecord>;
}

const actionPath: Readonly<Record<RewardActionId, string>> = {
  reserve: "reserve",
  release: "release",
  refund: "refund",
};

export const referralRewardsApi: ReferralRewardsApiClient = {
  async listRewardObligations(tenantId) {
    try {
      const data = await apiClient.get<{ items: ReferralRewardRecord[] }>(
        `${BASE}?tenantId=${encodeURIComponent(tenantId)}`,
      );
      return (data.items ?? []).filter((item) => item.tenantId === tenantId);
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async settleRewardAction(id, tenantId, action, meta) {
    assertOnline();
    try {
      const updated = await apiClient.post<ReferralRewardRecord>(
        `${BASE}/${encodeURIComponent(id)}/${actionPath[action]}`,
        {
          tenantId,
          actorId: meta.actorId,
          timestamp: meta.timestamp ?? new Date().toISOString(),
          version: meta.expectedVersion,
        },
        { idempotencyKey: meta.idempotencyKey, expectedVersion: meta.expectedVersion },
      );
      emitCareerAnalytics({
        event: "career_referral_reward_action",
        opaqueId: updated.id,
        tenantScope: tenantId,
        category: action,
        outcome: updated.status,
      });
      return updated;
    } catch (error) {
      if (error instanceof CareerWorkflowError) throw error;
      throw normalizeWorkflowError(error);
    }
  },
};

export function rewardErrorMessage(error: unknown): string {
  if (error instanceof CareerWorkflowError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return WORKFLOW_ERROR_MESSAGES.CONFLICT;
}
