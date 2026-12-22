import type { CareerActor } from "@/src/features/career/shared/workflow";
import type { ReferralRewardRecord } from "./types";

export const FIXTURE_FINANCE_135: CareerActor = {
  id: "actor-finance-135",
  tenantId: "tenant-acme",
  roles: ["finance"],
};

export const FIXTURE_STUDENT_135: CareerActor = {
  id: "actor-student-135",
  tenantId: "tenant-acme",
  roles: ["student"],
};

const BASE_RECORD: ReferralRewardRecord = {
  id: "refreward-135-1",
  tenantId: "tenant-acme",
  referralId: "ref-135-1",
  programId: "refprog-134-1",
  programVersion: 2,
  opportunityVersion: 3,
  asset: "USDC",
  amountMinor: 100000,
  feeBps: 250,
  fundedMinor: 150000,
  reservedMinor: 0,
  releasedMinor: 0,
  refundedMinor: 0,
  payer: "employer-treasury-acme",
  recipient: "referrer-alumni-1",
  status: "pending",
  conditions: {
    placementVerified: true,
    retentionDaysRequired: 90,
    retentionDaysCompleted: 90,
    verifiedAt: "2026-12-18T10:00:00Z",
  },
  challengeWindowEndsAt: "2026-12-01T00:00:00Z",
  dispute: { state: "none", note: null },
  version: 1,
  processedRequestIds: [],
  updatedAt: "2026-12-18T10:00:00Z",
};

export const FIXTURE_PENDING_REWARD: ReferralRewardRecord = BASE_RECORD;

export const FIXTURE_RESERVED_REWARD: ReferralRewardRecord = {
  ...BASE_RECORD,
  id: "refreward-135-reserved",
  referralId: "ref-135-reserved",
  status: "reserved",
  reservedMinor: 97500,
  version: 2,
};

export const FIXTURE_FROZEN_REWARD: ReferralRewardRecord = {
  ...FIXTURE_RESERVED_REWARD,
  id: "refreward-135-frozen",
  referralId: "ref-135-frozen",
  status: "frozen",
  dispute: { state: "eligible", note: "Placement dispute under review." },
  version: 3,
};

export const FIXTURE_UNDERFUNDED_REWARD: ReferralRewardRecord = {
  ...BASE_RECORD,
  id: "refreward-135-underfunded",
  referralId: "ref-135-underfunded",
  fundedMinor: 50000,
};

export const FIXTURE_CONDITIONS_PENDING_REWARD: ReferralRewardRecord = {
  ...BASE_RECORD,
  id: "refreward-135-conditions",
  referralId: "ref-135-conditions",
  conditions: {
    ...BASE_RECORD.conditions,
    retentionDaysCompleted: 30,
  },
};
