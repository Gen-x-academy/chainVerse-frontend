import type { CareerScreenConfig, FormValues } from "../shared/CareerScreen";
import { interviewErrorMessage, validateRescheduleNotice } from "@/lib/career/interviews";

const COORDINATOR_ROLES = ["recruiter", "hiring-manager", "administrator"] as const;
const PARTICIPANT_ROLES = ["recruiter", "hiring-manager", "interviewer", "student", "alumni", "administrator"] as const;

export function parseRescheduleValues(values: FormValues) {
  const participantIds = Array.isArray(values.participantIds)
    ? values.participantIds.map(String)
    : String(values.participantIds ?? "").split(",").map((part) => part.trim()).filter(Boolean);
  return {
    interviewId: String(values.interviewId ?? ""),
    reason: String(values.reason ?? ""),
    originalStart: String(values.originalStart ?? ""),
    proposedStart: String(values.proposedStart ?? ""),
    proposedEnd: String(values.proposedEnd ?? ""),
    participantIds,
    minNoticeHours: Number(values.minNoticeHours ?? 24),
  };
}

export const config: CareerScreenConfig = {
  resource: "interview-reschedules",
  title: "Interview rescheduling",
  description: "Apply notice policy, collect participant approvals, recheck conflicts, rotate access and send retry-safe calendar notifications.",
  viewRoles: PARTICIPANT_ROLES,
  createRoles: [...PARTICIPANT_ROLES],
  createLabel: "Request reschedule",
  fields: [
    { name: "interviewId", label: "Interview id", type: "text", required: true },
    { name: "reason", label: "Reason", type: "textarea", required: true },
    { name: "originalStart", label: "Original start (ISO 8601)", type: "text", required: true },
    { name: "proposedStart", label: "Proposed start (ISO 8601)", type: "text", required: true },
    { name: "proposedEnd", label: "Proposed end (ISO 8601)", type: "text", required: true },
    { name: "participantIds", label: "Participant ids (comma separated)", type: "tags", required: true },
    { name: "minNoticeHours", label: "Minimum notice (hours)", type: "number", required: true },
  ],
  validate: (values) => {
    const parsed = parseRescheduleValues(values);
    const problems: string[] = [];
    if (!parsed.reason.trim()) problems.push("Give a reason for rescheduling.");
    if (!parsed.participantIds.length) problems.push("Add at least one participant.");
    const start = Date.parse(parsed.proposedStart);
    const end = Date.parse(parsed.proposedEnd);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      problems.push(interviewErrorMessage("INVALID_RESCHEDULE"));
    }
    const notice = validateRescheduleNotice(
      { minNoticeHours: Number.isFinite(parsed.minNoticeHours) ? parsed.minNoticeHours : 24 },
      parsed.originalStart,
      parsed.proposedStart,
      Date.now(),
    );
    if (notice && !problems.includes(interviewErrorMessage(notice))) problems.push(interviewErrorMessage(notice));
    return problems;
  },
  actions: [
    {
      id: "approve",
      label: "Approve reschedule",
      from: ["pending_approval"],
      to: "approved",
      roles: PARTICIPANT_ROLES,
      requiresReason: true,
    },
    {
      id: "reject",
      label: "Reject reschedule",
      from: ["pending_approval"],
      to: "rejected",
      roles: PARTICIPANT_ROLES,
      requiresReason: true,
    },
    {
      id: "confirm",
      label: "Confirm reschedule",
      from: ["approved"],
      to: "completed",
      roles: COORDINATOR_ROLES,
      requiresReason: true,
    },
    {
      id: "cancel",
      label: "Cancel reschedule",
      from: ["pending_approval", "approved"],
      to: "cancelled",
      roles: PARTICIPANT_ROLES,
      requiresReason: true,
    },
  ],
  summary: (record) => {
    const participants = Array.isArray(record.participantIds) ? record.participantIds.join(", ") : String(record.participantIds ?? "");
    return [
      `Interview ${String(record.interviewId ?? "")} reschedule`,
      `Proposed: ${String(record.proposedStart ?? "")} to ${String(record.proposedEnd ?? "")}`,
      `Reason: ${String(record.reason ?? "")}`,
      `Participants: ${participants}`,
      record.notificationKey ? `Notifications queued once: ${String(record.notificationKey)}` : "Awaiting participant approval.",
    ];
  },
  emptyText: "No interview reschedule requests have been submitted yet.",
};
