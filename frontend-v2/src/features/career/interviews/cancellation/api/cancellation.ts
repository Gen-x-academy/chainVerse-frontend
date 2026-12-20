import { apiClient } from "@/src/lib/api-client";
import {
  assertOnline,
  CareerWorkflowError,
  emitCareerAnalytics,
  normalizeWorkflowError,
  WORKFLOW_ERROR_MESSAGES,
} from "@/src/features/career/shared/career-guards";
import {
  canTransitionOutcome,
  STATUS_LABELS,
  type CancellationRecord,
  type CandidateCommunicationPreview,
  type EscalateIncidentInput,
  type EvaluateRescheduleInput,
  type RecordCancellationInput,
  type RecordNoShowInput,
  type SendFairNoticeInput,
} from "./types";

const BASE = "/career/interview-cancellations";

export function buildFairCandidateNoticePreview(
  record: CancellationRecord,
  nowIso = new Date().toISOString(),
): CandidateCommunicationPreview {
  const statusLabel = STATUS_LABELS[record.status];
  const rescheduleSentence = record.rescheduleEligible
    ? "You are eligible to reschedule at your convenience. Please reply or use the scheduling portal to select a new time that works best for you."
    : "If your circumstances change or you have questions about next steps, please reach out to our recruiting coordination team.";

  return {
    interviewId: record.interviewId,
    tenantId: record.tenantId,
    templateId: `fair-notice-${record.status}-v1`,
    subject: `Update regarding your upcoming interview (${statusLabel})`,
    body: [
      "Hello,",
      "",
      `We are writing to share a brief update regarding interview reference ${record.interviewId}. Its current status has been recorded as "${statusLabel}".`,
      "",
      "We recognize that unexpected conflicts and technical issues can happen. This notice is informational and is not a punitive mark on your profile.",
      "",
      rescheduleSentence,
      "",
      "Thank you for your time and understanding.",
    ].join("\n"),
    tone: "neutral_non_punitive",
    rescheduleLinkIncluded: record.rescheduleEligible,
    generatedAt: nowIso,
  };
}

export function evaluateDefaultRescheduleEligibility(
  status: CancellationRecord["status"],
  noticeHours: number,
  reasonCode: CancellationRecord["reasonCode"],
): boolean {
  if (status === "cancelled_by_employer" || status === "no_show_employer") return true;
  if (reasonCode === "technical_issue" || reasonCode === "illness_or_emergency") return true;
  return noticeHours >= 12;
}

export interface CancellationApiClient {
  listCancellations(tenantId: string): Promise<CancellationRecord[]>;
  getCancellation(interviewId: string, tenantId: string): Promise<CancellationRecord>;
  recordCancellation(
    input: RecordCancellationInput,
    currentStatus?: CancellationRecord["status"],
  ): Promise<CancellationRecord>;
  recordNoShow(
    input: RecordNoShowInput,
    currentStatus?: CancellationRecord["status"],
  ): Promise<CancellationRecord>;
  evaluateRescheduleEligibility(input: EvaluateRescheduleInput): Promise<CancellationRecord>;
  escalateIncident(
    input: EscalateIncidentInput,
    currentStatus?: CancellationRecord["status"],
  ): Promise<CancellationRecord>;
  sendFairCandidateNotice(input: SendFairNoticeInput): Promise<{
    sentAt: string;
    record: CancellationRecord;
    preview: CandidateCommunicationPreview;
  }>;
}

export const cancellationApi: CancellationApiClient = {
  async listCancellations(tenantId) {
    try {
      const data = await apiClient.get<{ items: CancellationRecord[] }>(
        `${BASE}?tenantId=${encodeURIComponent(tenantId)}`,
      );
      return (data.items ?? []).filter((item) => item.tenantId === tenantId);
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async getCancellation(interviewId, tenantId) {
    try {
      const record = await apiClient.get<CancellationRecord>(
        `${BASE}/${encodeURIComponent(interviewId)}`,
      );
      if (record.tenantId !== tenantId) {
        throw new CareerWorkflowError("FORBIDDEN", WORKFLOW_ERROR_MESSAGES.FORBIDDEN, {
          status: 403,
        });
      }
      return record;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async recordCancellation(input, currentStatus) {
    assertOnline();
    if (!input.reasonNote.trim()) {
      throw new CareerWorkflowError("VALIDATION_ERROR", "A cancellation reason note is required.");
    }
    const targetStatus =
      input.cancelledBy === "candidate" ? "cancelled_by_candidate" : "cancelled_by_employer";
    if (currentStatus && !canTransitionOutcome(currentStatus, targetStatus)) {
      throw new CareerWorkflowError(
        "INVALID_TRANSITION",
        WORKFLOW_ERROR_MESSAGES.INVALID_TRANSITION,
      );
    }
    try {
      const record = await apiClient.post<CancellationRecord>(
        `${BASE}/${encodeURIComponent(input.interviewId)}/cancel`,
        {
          tenantId: input.tenantId,
          actorId: input.actorId,
          actorRole: input.actorRole,
          reason: input.reasonNote.trim(),
          reasonCode: input.reasonCode,
          noticeHours: input.noticeHours,
          cancelledBy: input.cancelledBy,
          rescheduleEligible: input.rescheduleEligible,
          timestamp: input.timestamp ?? new Date().toISOString(),
          version: input.expectedVersion,
        },
        { idempotencyKey: input.idempotencyKey, expectedVersion: input.expectedVersion },
      );
      emitCareerAnalytics({
        event: "career_interview_cancelled",
        opaqueId: input.interviewId,
        tenantScope: input.tenantId,
        category: input.reasonCode,
        outcome: targetStatus,
      });
      return record;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async recordNoShow(input, currentStatus) {
    assertOnline();
    if (!input.reasonNote.trim()) {
      throw new CareerWorkflowError("VALIDATION_ERROR", "A reason note is required for a no-show.");
    }
    const targetStatus =
      input.noShowParty === "candidate" ? "no_show_candidate" : "no_show_employer";
    if (currentStatus && !canTransitionOutcome(currentStatus, targetStatus)) {
      throw new CareerWorkflowError(
        "INVALID_TRANSITION",
        WORKFLOW_ERROR_MESSAGES.INVALID_TRANSITION,
      );
    }
    try {
      const record = await apiClient.post<CancellationRecord>(
        `${BASE}/${encodeURIComponent(input.interviewId)}/no-show`,
        {
          tenantId: input.tenantId,
          actorId: input.actorId,
          actorRole: input.actorRole,
          reason: input.reasonNote.trim(),
          reasonCode: input.reasonCode,
          noticeHours: input.noticeHours,
          noShowParty: input.noShowParty,
          attendanceEvidence: input.attendanceEvidence ?? null,
          rescheduleEligible: input.rescheduleEligible,
          timestamp: input.timestamp ?? new Date().toISOString(),
          version: input.expectedVersion,
        },
        { idempotencyKey: input.idempotencyKey, expectedVersion: input.expectedVersion },
      );
      // Never log or emit attendanceEvidence or reasonNote.
      emitCareerAnalytics({
        event: "career_interview_no_show_recorded",
        opaqueId: input.interviewId,
        tenantScope: input.tenantId,
        category: input.reasonCode,
        outcome: targetStatus,
      });
      return record;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async evaluateRescheduleEligibility(input) {
    assertOnline();
    if (!input.reason.trim()) {
      throw new CareerWorkflowError(
        "VALIDATION_ERROR",
        "Provide a reason when updating reschedule eligibility.",
      );
    }
    try {
      const record = await apiClient.post<CancellationRecord>(
        `${BASE}/${encodeURIComponent(input.interviewId)}/reschedule-eligibility`,
        {
          tenantId: input.tenantId,
          actorId: input.actorId,
          actorRole: input.actorRole,
          rescheduleEligible: input.rescheduleEligible,
          reason: input.reason.trim(),
          timestamp: input.timestamp ?? new Date().toISOString(),
          version: input.expectedVersion,
        },
        { idempotencyKey: input.idempotencyKey, expectedVersion: input.expectedVersion },
      );
      emitCareerAnalytics({
        event: "career_interview_reschedule_eligibility_updated",
        opaqueId: input.interviewId,
        tenantScope: input.tenantId,
        outcome: input.rescheduleEligible ? "eligible" : "ineligible",
      });
      return record;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async escalateIncident(input, currentStatus) {
    assertOnline();
    if (!input.reasonNote.trim()) {
      throw new CareerWorkflowError("VALIDATION_ERROR", "A reason is required to escalate.");
    }
    if (currentStatus && !canTransitionOutcome(currentStatus, "escalated")) {
      throw new CareerWorkflowError(
        "INVALID_TRANSITION",
        WORKFLOW_ERROR_MESSAGES.INVALID_TRANSITION,
      );
    }
    try {
      const record = await apiClient.post<CancellationRecord>(
        `${BASE}/${encodeURIComponent(input.interviewId)}/escalate`,
        {
          tenantId: input.tenantId,
          actorId: input.actorId,
          actorRole: input.actorRole,
          escalationLevel: input.escalationLevel,
          reasonCode: input.reasonCode,
          reason: input.reasonNote.trim(),
          timestamp: input.timestamp ?? new Date().toISOString(),
          version: input.expectedVersion,
        },
        { idempotencyKey: input.idempotencyKey, expectedVersion: input.expectedVersion },
      );
      emitCareerAnalytics({
        event: "career_interview_incident_escalated",
        opaqueId: input.interviewId,
        tenantScope: input.tenantId,
        category: input.escalationLevel,
        outcome: "escalated",
      });
      return record;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },

  async sendFairCandidateNotice(input) {
    assertOnline();
    if (!input.reason.trim()) {
      throw new CareerWorkflowError(
        "VALIDATION_ERROR",
        "Provide a reason before sending the candidate notice.",
      );
    }
    try {
      const result = await apiClient.post<{
        sentAt: string;
        record: CancellationRecord;
        preview: CandidateCommunicationPreview;
      }>(
        `${BASE}/${encodeURIComponent(input.interviewId)}/send-notice`,
        {
          tenantId: input.tenantId,
          actorId: input.actorId,
          actorRole: input.actorRole,
          templateId: input.templateId,
          reason: input.reason.trim(),
          timestamp: input.timestamp ?? new Date().toISOString(),
          version: input.expectedVersion,
        },
        { idempotencyKey: input.idempotencyKey, expectedVersion: input.expectedVersion },
      );
      emitCareerAnalytics({
        event: "career_interview_fair_notice_sent",
        opaqueId: input.interviewId,
        tenantScope: input.tenantId,
        category: input.templateId,
        outcome: "sent",
      });
      return result;
    } catch (error) {
      throw normalizeWorkflowError(error);
    }
  },
};
