import type { CareerActor } from "@/src/features/career/shared/workflow";
import type { CancellationRecord } from "./types";

export const FIXTURE_COORDINATOR: CareerActor = {
  id: "actor-recruiter-081",
  tenantId: "tenant-acme",
  roles: ["recruiter"],
};

export const FIXTURE_CANDIDATE: CareerActor = {
  id: "actor-candidate-081",
  tenantId: "tenant-acme",
  roles: ["student"],
};

export const FIXTURE_OTHER_TENANT_ACTOR: CareerActor = {
  id: "actor-other-081",
  tenantId: "tenant-other",
  roles: ["recruiter"],
};

export const FIXTURE_SCHEDULED_INTERVIEW: CancellationRecord = {
  interviewId: "int-081-scheduled",
  tenantId: "tenant-acme",
  actorId: "actor-recruiter-081",
  actorRole: "recruiter",
  status: "scheduled",
  reasonCode: "other",
  reasonNote: "Initial interview scheduled.",
  noticeHours: 36,
  attendanceEvidence: null,
  rescheduleEligible: true,
  escalationLevel: "none",
  version: 1,
  updatedAt: "2026-12-18T09:00:00Z",
  scheduledAt: "2026-12-20T15:00:00Z",
  history: [
    {
      id: "hist-081-1",
      idempotencyKey: "11111111-1111-4111-8111-111111111101",
      actorId: "actor-recruiter-081",
      actorRole: "recruiter",
      fromStatus: "scheduled",
      toStatus: "scheduled",
      reasonCode: "other",
      reason: "Interview booked.",
      timestamp: "2026-12-18T09:00:00Z",
      version: 1,
    },
  ],
};

export const FIXTURE_CANDIDATE_CANCEL: CancellationRecord = {
  interviewId: "int-081-cand-cancel",
  tenantId: "tenant-acme",
  actorId: "actor-candidate-081",
  actorRole: "student",
  status: "cancelled_by_candidate",
  reasonCode: "illness_or_emergency",
  reasonNote: "Unable to attend due to sudden illness.",
  noticeHours: 18,
  attendanceEvidence: null,
  rescheduleEligible: true,
  escalationLevel: "none",
  version: 2,
  updatedAt: "2026-12-18T11:30:00Z",
  history: [
    {
      id: "hist-081-c1",
      idempotencyKey: "11111111-1111-4111-8111-111111111201",
      actorId: "actor-candidate-081",
      actorRole: "student",
      fromStatus: "scheduled",
      toStatus: "cancelled_by_candidate",
      reasonCode: "illness_or_emergency",
      reason: "Unable to attend due to sudden illness.",
      timestamp: "2026-12-18T11:30:00Z",
      version: 2,
    },
  ],
};

export const FIXTURE_EMPLOYER_CANCEL: CancellationRecord = {
  interviewId: "int-081-emp-cancel",
  tenantId: "tenant-acme",
  actorId: "actor-recruiter-081",
  actorRole: "recruiter",
  status: "cancelled_by_employer",
  reasonCode: "schedule_conflict",
  reasonNote: "Panelist pulled into urgent incident response.",
  noticeHours: 4,
  attendanceEvidence: null,
  rescheduleEligible: true,
  escalationLevel: "none",
  version: 2,
  updatedAt: "2026-12-18T12:00:00Z",
  history: [
    {
      id: "hist-081-e1",
      idempotencyKey: "11111111-1111-4111-8111-111111111301",
      actorId: "actor-recruiter-081",
      actorRole: "recruiter",
      fromStatus: "scheduled",
      toStatus: "cancelled_by_employer",
      reasonCode: "schedule_conflict",
      reason: "Panelist pulled into urgent incident response.",
      timestamp: "2026-12-18T12:00:00Z",
      version: 2,
    },
  ],
};

export const FIXTURE_NO_SHOW_WITH_EVIDENCE: CancellationRecord = {
  interviewId: "int-081-noshow",
  tenantId: "tenant-acme",
  actorId: "actor-recruiter-081",
  actorRole: "recruiter",
  status: "no_show_candidate",
  reasonCode: "unresponsive_after_grace_period",
  reasonNote: "No join after 15-minute grace period and follow-up message.",
  noticeHours: 0,
  attendanceEvidence: {
    referenceId: "evd-private-001",
    fileName: "call-log-redacted.pdf",
    recordedAt: "2026-12-18T15:20:00Z",
    isPrivate: true,
  },
  rescheduleEligible: true,
  escalationLevel: "coordinator_review",
  version: 3,
  updatedAt: "2026-12-18T15:25:00Z",
  history: [
    {
      id: "hist-081-n1",
      idempotencyKey: "11111111-1111-4111-8111-111111111401",
      actorId: "actor-recruiter-081",
      actorRole: "recruiter",
      fromStatus: "scheduled",
      toStatus: "no_show_candidate",
      reasonCode: "unresponsive_after_grace_period",
      reason: "No join after 15-minute grace period and follow-up message.",
      timestamp: "2026-12-18T15:25:00Z",
      version: 3,
    },
  ],
};

export const FIXTURE_CANCELLATION_LIST: CancellationRecord[] = [
  FIXTURE_SCHEDULED_INTERVIEW,
  FIXTURE_CANDIDATE_CANCEL,
  FIXTURE_EMPLOYER_CANCEL,
  FIXTURE_NO_SHOW_WITH_EVIDENCE,
];

export const FIXTURE_STALE_CONFLICT_RESPONSE = {
  status: 409,
  code: "STALE_VERSION",
  message: "Interview was updated by another coordinator. Please refresh.",
  currentVersion: 5,
};
