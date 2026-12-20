import type { CareerRole } from "@/src/features/career/shared/workflow";

export type InterviewOutcomeStatus =
  | "scheduled"
  | "cancelled_by_candidate"
  | "cancelled_by_employer"
  | "no_show_candidate"
  | "no_show_employer"
  | "reschedule_pending"
  | "escalated";

export type CancellationReasonCode =
  | "schedule_conflict"
  | "role_filled"
  | "technical_issue"
  | "illness_or_emergency"
  | "unresponsive_after_grace_period"
  | "travel_or_connectivity"
  | "other";

export type EscalationLevel = "none" | "coordinator_review" | "hr_compliance" | "executive_review";

export interface AttendanceEvidence {
  referenceId: string;
  fileName?: string;
  recordedAt: string;
  /** Always private — never logged, emitted to analytics, or placed on public ledgers. */
  isPrivate: true;
}

export interface CancellationAuditEntry {
  id: string;
  idempotencyKey: string;
  actorId: string;
  actorRole: CareerRole;
  fromStatus: InterviewOutcomeStatus;
  toStatus: InterviewOutcomeStatus;
  reasonCode: CancellationReasonCode;
  reason: string;
  timestamp: string;
  version: number;
}

export interface CancellationRecord {
  interviewId: string;
  tenantId: string;
  actorId: string;
  actorRole: CareerRole;
  status: InterviewOutcomeStatus;
  reasonCode: CancellationReasonCode;
  /** Kept private; never emitted to analytics or console logs. */
  reasonNote: string;
  noticeHours: number;
  attendanceEvidence?: AttendanceEvidence | null;
  rescheduleEligible: boolean;
  escalationLevel: EscalationLevel;
  version: number;
  updatedAt: string;
  candidateNoticeSentAt?: string | null;
  scheduledAt?: string;
  history: CancellationAuditEntry[];
}

export interface CandidateCommunicationPreview {
  interviewId: string;
  tenantId: string;
  templateId: string;
  subject: string;
  body: string;
  tone: "neutral_non_punitive";
  rescheduleLinkIncluded: boolean;
  generatedAt: string;
}

export interface CancellationMutationMeta {
  idempotencyKey: string;
  expectedVersion: number;
  actorId: string;
  actorRole: CareerRole;
  tenantId: string;
  timestamp?: string;
}

export interface RecordCancellationInput extends CancellationMutationMeta {
  interviewId: string;
  cancelledBy: "candidate" | "employer";
  reasonCode: CancellationReasonCode;
  reasonNote: string;
  noticeHours: number;
  rescheduleEligible?: boolean;
}

export interface RecordNoShowInput extends CancellationMutationMeta {
  interviewId: string;
  noShowParty: "candidate" | "employer";
  reasonCode: CancellationReasonCode;
  reasonNote: string;
  noticeHours: number;
  attendanceEvidence?: AttendanceEvidence | null;
  rescheduleEligible?: boolean;
}

export interface EscalateIncidentInput extends CancellationMutationMeta {
  interviewId: string;
  escalationLevel: Exclude<EscalationLevel, "none">;
  reasonCode: CancellationReasonCode;
  reasonNote: string;
}

export interface EvaluateRescheduleInput extends CancellationMutationMeta {
  interviewId: string;
  rescheduleEligible: boolean;
  reason: string;
}

export interface SendFairNoticeInput extends CancellationMutationMeta {
  interviewId: string;
  templateId: string;
  reason: string;
}

export const CANCELLATION_ROLE_ALLOWLIST: readonly CareerRole[] = [
  "recruiter",
  "hiring-manager",
  "interviewer",
  "student",
  "alumni",
  "administrator",
];

export const CANCELLATION_COORDINATOR_ROLES: readonly CareerRole[] = [
  "recruiter",
  "hiring-manager",
  "administrator",
];

export const REASON_CODE_LABELS: Readonly<Record<CancellationReasonCode, string>> = {
  schedule_conflict: "Schedule conflict",
  role_filled: "Role filled or paused",
  technical_issue: "Technical issue",
  illness_or_emergency: "Illness or emergency",
  unresponsive_after_grace_period: "Unresponsive after grace period",
  travel_or_connectivity: "Travel or connectivity disruption",
  other: "Other reason",
};

export const STATUS_LABELS: Readonly<Record<InterviewOutcomeStatus, string>> = {
  scheduled: "Scheduled",
  cancelled_by_candidate: "Cancelled by candidate",
  cancelled_by_employer: "Cancelled by employer",
  no_show_candidate: "Candidate no-show",
  no_show_employer: "Employer no-show",
  reschedule_pending: "Reschedule pending",
  escalated: "Escalated",
};

export const ALLOWED_CANCELLATION_TRANSITIONS: Readonly<
  Record<InterviewOutcomeStatus, readonly InterviewOutcomeStatus[]>
> = {
  scheduled: [
    "cancelled_by_candidate",
    "cancelled_by_employer",
    "no_show_candidate",
    "no_show_employer",
    "reschedule_pending",
    "escalated",
  ],
  cancelled_by_candidate: ["reschedule_pending", "escalated"],
  cancelled_by_employer: ["reschedule_pending", "escalated"],
  no_show_candidate: ["reschedule_pending", "escalated"],
  no_show_employer: ["reschedule_pending", "escalated"],
  reschedule_pending: ["scheduled", "cancelled_by_candidate", "cancelled_by_employer", "escalated"],
  escalated: ["reschedule_pending", "cancelled_by_candidate", "cancelled_by_employer"],
};

export function canTransitionOutcome(
  from: InterviewOutcomeStatus,
  to: InterviewOutcomeStatus,
): boolean {
  return ALLOWED_CANCELLATION_TRANSITIONS[from].includes(to);
}
