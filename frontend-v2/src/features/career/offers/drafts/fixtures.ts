import type { CareerActor } from "@/src/features/career/shared/workflow";
import type { OfferDraft } from "./types";

export const FIXTURE_OFFER_AUTHOR: CareerActor = {
  id: "actor-recruiter-083",
  tenantId: "tenant-acme",
  roles: ["recruiter"],
};

export const FIXTURE_VALID_OFFER_DRAFT: OfferDraft = {
  id: "offer-draft-083-1",
  tenantId: "tenant-acme",
  roleId: "role-eng-sr",
  roleTitle: "Senior Protocol Engineer",
  employerId: "emp-acme-01",
  candidateId: "cand-083-01",
  compensation: {
    base: 165000,
    currency: "USD",
    bonus: 15000,
    equity: "0.15% over 4 years",
  },
  benefits: ["Health & Dental", "Remote stipend", "Learning budget"],
  location: "Berlin / Remote (CET)",
  workMode: "remote",
  startDate: "2027-02-01",
  conditions: ["Background check", "Reference verification"],
  expiresAt: "2027-01-20",
  authorizedSigners: ["signer-vp-eng", "signer-finance-01"],
  status: "draft",
  version: 1,
  updatedBy: "actor-recruiter-083",
  updatedAt: "2026-12-18T10:00:00Z",
};

export const FIXTURE_INCOMPLETE_DRAFT_INPUT = {
  tenantId: "tenant-acme",
  roleId: "",
  roleTitle: "",
  employerId: "emp-acme-01",
  candidateId: "cand-083-02",
  compensation: { base: -10, currency: "USD", bonus: -1, equity: "" },
  benefits: [],
  location: "",
  workMode: "hybrid" as const,
  startDate: "",
  conditions: [],
  expiresAt: "2020-01-01",
  authorizedSigners: [],
};

export const FIXTURE_OFFER_CONFLICT_RESPONSE = {
  status: 409,
  code: "STALE_VERSION",
  message: "This offer draft was updated in another session. Reload to recover the latest terms.",
  currentVersion: 3,
};
