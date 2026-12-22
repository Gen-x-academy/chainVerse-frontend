import type { CareerActor } from "@/src/features/career/shared/workflow";
import type { ReferralProgram, ReferralProgramInput } from "./types";

export const FIXTURE_EMPLOYER_134: CareerActor = {
  id: "actor-employer-134",
  tenantId: "tenant-acme",
  roles: ["employer"],
};

export const FIXTURE_INVALID_PROGRAM_INPUT: ReferralProgramInput = {
  tenantId: "tenant-acme",
  employerId: "actor-employer-134",
  name: "",
  eligibleRoles: [],
  referrerRules: { allowedReferrerRoles: [], maxReferralsPerReferrer: 0 },
  candidateConsentRequired: true,
  attributionWindowDays: 0,
  duplicateHandling: "first_valid",
  rewardConditions: [],
  reward: { asset: "", amountMinor: 0, feeBps: 0 },
  caps: { perReferralMinor: 0, perProgramMinor: 0, maxReferrals: 0 },
  exclusions: [],
  challengeWindowDays: 0,
  publishedTerms: "",
  termsVersion: "",
};

export const FIXTURE_VALID_PROGRAM_INPUT: ReferralProgramInput = {
  tenantId: "tenant-acme",
  employerId: "actor-employer-134",
  name: "Acme Senior Engineer Referrals",
  eligibleRoles: [
    { roleId: "role-eng-1", opportunityVersion: 3 },
    { roleId: "role-design-2", opportunityVersion: 1 },
  ],
  referrerRules: { allowedReferrerRoles: ["alumni", "employee"], maxReferralsPerReferrer: 5 },
  candidateConsentRequired: true,
  attributionWindowDays: 30,
  duplicateHandling: "first_valid",
  rewardConditions: [
    { type: "placement_verified", retentionDays: null },
    { type: "retention_days", retentionDays: 90 },
  ],
  reward: { asset: "USDC", amountMinor: 100000, feeBps: 250 },
  caps: { perReferralMinor: 100000, perProgramMinor: 1000000, maxReferrals: 10 },
  exclusions: ["self_referral", "undisclosed_conflict", "current_employees"],
  challengeWindowDays: 7,
  publishedTerms:
    "Referral rewards are paid only after verified placement and 90 days of retention. Duplicate referrals keep the first valid attribution.",
  termsVersion: "2026-12-v1",
};

export const FIXTURE_DRAFT_PROGRAM: ReferralProgram = {
  id: "refprog-134-1",
  tenantId: "tenant-acme",
  employerId: "actor-employer-134",
  status: "draft",
  currentVersion: 1,
  versions: [
    {
      ...FIXTURE_VALID_PROGRAM_INPUT,
      version: 1,
      isImmutable: true,
      createdBy: "actor-employer-134",
      createdAt: "2026-12-18T10:00:00Z",
      reason: "Initial program terms.",
    },
  ],
  updatedAt: "2026-12-18T10:00:00Z",
};

export const FIXTURE_PUBLISHED_PROGRAM: ReferralProgram = {
  ...FIXTURE_DRAFT_PROGRAM,
  id: "refprog-134-published",
  status: "published",
};
