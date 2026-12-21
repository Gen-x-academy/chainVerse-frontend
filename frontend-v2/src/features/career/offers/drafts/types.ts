import type { CareerRole } from "@/src/features/career/shared/workflow";

export type WorkMode = "remote" | "hybrid" | "onsite";
export type OfferDraftStatus = "draft" | "in_review" | "ready_for_approval";

export interface OfferCompensation {
  base: number;
  currency: string;
  bonus: number;
  equity: string;
}

export interface OfferDraft {
  id: string;
  tenantId: string;
  roleId: string;
  roleTitle: string;
  employerId: string;
  candidateId: string;
  compensation: OfferCompensation;
  benefits: string[];
  location: string;
  workMode: WorkMode;
  startDate: string;
  conditions: string[];
  expiresAt: string;
  authorizedSigners: string[];
  status: OfferDraftStatus;
  version: number;
  updatedBy: string;
  updatedAt: string;
}

export interface OfferDraftInput {
  tenantId: string;
  roleId: string;
  roleTitle: string;
  employerId: string;
  candidateId: string;
  compensation: OfferCompensation;
  benefits: string[];
  location: string;
  workMode: WorkMode;
  startDate: string;
  conditions: string[];
  expiresAt: string;
  authorizedSigners: string[];
}

export interface OfferDraftValidationErrors {
  roleId?: string;
  roleTitle?: string;
  employerId?: string;
  candidateId?: string;
  base?: string;
  currency?: string;
  bonus?: string;
  location?: string;
  startDate?: string;
  expiresAt?: string;
  authorizedSigners?: string;
}

export const OFFER_DRAFT_ROLE_ALLOWLIST: readonly CareerRole[] = [
  "recruiter",
  "hiring-manager",
  "employer",
  "finance",
  "administrator",
];

export const OFFER_DRAFT_STATUS_LABELS: Readonly<Record<OfferDraftStatus, string>> = {
  draft: "Draft",
  in_review: "In review",
  ready_for_approval: "Ready for approval",
};

export function validateOfferDraft(
  draft: OfferDraftInput,
  todayIso: string = new Date().toISOString().slice(0, 10),
): OfferDraftValidationErrors {
  const errors: OfferDraftValidationErrors = {};
  if (!draft.roleId.trim()) errors.roleId = "Role ID is required.";
  if (!draft.roleTitle.trim()) errors.roleTitle = "Role title is required.";
  if (!draft.employerId.trim()) errors.employerId = "Employer ID is required.";
  if (!draft.candidateId.trim()) errors.candidateId = "Candidate ID is required.";
  if (!Number.isFinite(draft.compensation.base) || draft.compensation.base <= 0) {
    errors.base = "Base compensation must be greater than 0.";
  }
  if (!draft.compensation.currency.trim()) {
    errors.currency = "Currency is required.";
  }
  if (!Number.isFinite(draft.compensation.bonus) || draft.compensation.bonus < 0) {
    errors.bonus = "Bonus must be 0 or greater.";
  }
  if (!draft.location.trim()) errors.location = "Location is required.";

  const startMs = Date.parse(draft.startDate);
  if (!draft.startDate || !Number.isFinite(startMs)) {
    errors.startDate = "Enter a valid start date.";
  }

  const expiryMs = Date.parse(draft.expiresAt);
  const todayMs = Date.parse(todayIso);
  if (!draft.expiresAt || !Number.isFinite(expiryMs)) {
    errors.expiresAt = "Enter a valid expiration date.";
  } else if (Number.isFinite(todayMs) && expiryMs <= todayMs) {
    errors.expiresAt = "Expiration date must be after today.";
  }

  const signers = draft.authorizedSigners.map((s) => s.trim()).filter(Boolean);
  if (signers.length === 0) {
    errors.authorizedSigners = "At least one authorized signer is required.";
  }

  return errors;
}
