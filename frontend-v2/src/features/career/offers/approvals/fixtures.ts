import type { CareerActor } from "@/src/features/career/shared/workflow";
import { FIXTURE_VALID_OFFER_DRAFT } from "@/src/features/career/offers/drafts/fixtures";
import {
  detectMaterialChange,
  type OfferApprovalBundle,
  type OfferVersion,
} from "./types";

export const FIXTURE_FINANCE_APPROVER: CareerActor = {
  id: "actor-finance-084",
  tenantId: "tenant-acme",
  roles: ["finance"],
};

export const FIXTURE_ADMIN_APPROVER: CareerActor = {
  id: "actor-admin-084",
  tenantId: "tenant-acme",
  roles: ["administrator"],
};

const SNAPSHOT_V1 = { ...FIXTURE_VALID_OFFER_DRAFT, version: 1 };
const SNAPSHOT_V2 = {
  ...FIXTURE_VALID_OFFER_DRAFT,
  version: 2,
  compensation: {
    ...FIXTURE_VALID_OFFER_DRAFT.compensation,
    base: 180000,
    equity: "0.20% over 4 years",
  },
  workMode: "hybrid" as const,
};

const V2_DIFF = detectMaterialChange(SNAPSHOT_V1, SNAPSHOT_V2);

export const FIXTURE_VERSION_1: OfferVersion = {
  offerId: SNAPSHOT_V1.id,
  tenantId: "tenant-acme",
  versionNumber: 1,
  isImmutable: true,
  diffFromPrevious: [],
  materialChangeDetected: false,
  createdBy: "actor-recruiter-083",
  createdAt: "2026-12-18T10:00:00Z",
  reason: "Initial offer terms submitted.",
  snapshot: SNAPSHOT_V1,
};

export const FIXTURE_VERSION_2: OfferVersion = {
  offerId: SNAPSHOT_V2.id,
  tenantId: "tenant-acme",
  versionNumber: 2,
  isImmutable: true,
  diffFromPrevious: V2_DIFF.diffs,
  materialChangeDetected: V2_DIFF.materialChangeDetected,
  createdBy: "actor-recruiter-083",
  createdAt: "2026-12-19T09:00:00Z",
  reason: "Updated base salary, equity, and work mode after negotiation.",
  snapshot: SNAPSHOT_V2,
};

export const FIXTURE_APPROVAL_BUNDLE_FIVE_STAGE: OfferApprovalBundle = {
  offerId: SNAPSHOT_V1.id,
  tenantId: "tenant-acme",
  currentVersion: 2,
  versions: [FIXTURE_VERSION_1, FIXTURE_VERSION_2],
  decisions: [
    {
      stage: "hiring",
      actorId: "actor-hm-084",
      status: "reapproval_required",
      reason: "Material compensation change triggered reapproval.",
      decidedAt: "2026-12-18T12:00:00Z",
      version: 2,
    },
    {
      stage: "compensation",
      actorId: "actor-finance-084",
      status: "reapproval_required",
      reason: "Material compensation change triggered reapproval.",
      decidedAt: "2026-12-18T13:00:00Z",
      version: 2,
    },
    {
      stage: "finance",
      actorId: null,
      status: "pending",
      reason: "Awaiting budget sign-off.",
      decidedAt: null,
      version: 2,
    },
    {
      stage: "legal",
      actorId: null,
      status: "pending",
      reason: "Awaiting contract clause check.",
      decidedAt: null,
      version: 2,
    },
    {
      stage: "executive",
      actorId: null,
      status: "pending",
      reason: "Final approval required.",
      decidedAt: null,
      version: 2,
    },
  ],
};

export const FIXTURE_FULL_APPROVED_BUNDLE: OfferApprovalBundle = {
  ...FIXTURE_APPROVAL_BUNDLE_FIVE_STAGE,
  decisions: FIXTURE_APPROVAL_BUNDLE_FIVE_STAGE.decisions.map((d) => ({
    ...d,
    actorId: `actor-${d.stage}-084`,
    status: "approved",
    reason: `Approved at ${d.stage} stage.`,
    decidedAt: "2026-12-19T11:00:00Z",
  })),
};
