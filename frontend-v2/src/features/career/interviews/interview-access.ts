import type { CareerRole } from "../shared/workflow";

export type InterviewStatus = "scheduled" | "in-progress" | "completed" | "cancelled";

export interface InterviewParticipant {
  userId: string;
  displayName: string;
  role: string;
  status: "current" | "removed";
}

export interface CareerInterview {
  id: string;
  tenantId: string;
  version: number;
  title: string;
  startsAt: string;
  endsAt: string;
  status: InterviewStatus;
  participants: readonly InterviewParticipant[];
}

export interface InterviewAccessGrant {
  id: string;
  interviewId: string;
  participantId: string;
  instructions: string;
  expiresAt: string;
  revokedAt?: string | null;
}

export interface IssueInterviewAccess {
  participantId: string;
  instructions: string;
  expiresAt: string;
}

export const INTERVIEW_ACCESS_ROLES: readonly CareerRole[] = [
  "employer",
  "administrator",
  "recruiter",
  "hiring-manager",
  "interviewer",
];

export const MAX_INSTRUCTION_LENGTH = 2000;

export function currentParticipants(interview: CareerInterview): InterviewParticipant[] {
  return interview.participants.filter((participant) => participant.status === "current");
}

export function isCurrentParticipant(interview: CareerInterview, userId: string): boolean {
  return interview.participants.some(
    (participant) => participant.userId === userId && participant.status === "current",
  );
}

export function hasActiveInterviewAccess(
  interview: CareerInterview,
  userId: string,
  grant: InterviewAccessGrant | null | undefined,
  now: number,
): grant is InterviewAccessGrant {
  if (!grant || interview.status === "cancelled" || interview.status === "completed") return false;
  if (!isCurrentParticipant(interview, userId) || grant.participantId !== userId) return false;
  if (grant.interviewId !== interview.id) return false;
  if (grant.revokedAt) return false;

  const expiresAt = Date.parse(grant.expiresAt);
  const endsAt = Date.parse(interview.endsAt);
  return Number.isFinite(expiresAt) && Number.isFinite(endsAt) && expiresAt > now && endsAt > now;
}

export function validateAccessRequest(
  interview: CareerInterview,
  participantId: string,
  instructions: string,
  expiresAt: string,
  now: number,
): string[] {
  const errors: string[] = [];
  const expiry = Date.parse(expiresAt);
  const interviewEnd = Date.parse(interview.endsAt);

  if (interview.status === "cancelled" || interview.status === "completed") {
    errors.push("Access cannot be issued for a cancelled or completed interview.");
  }
  if (!currentParticipants(interview).some((participant) => participant.userId === participantId)) {
    errors.push("Choose a current interview participant.");
  }
  if (!instructions.trim()) errors.push("Meeting or location instructions are required.");
  if (instructions.length > MAX_INSTRUCTION_LENGTH) {
    errors.push(`Instructions must be ${MAX_INSTRUCTION_LENGTH} characters or fewer.`);
  }
  if (!Number.isFinite(expiry) || expiry <= now) {
    errors.push("Access expiry must be in the future.");
  } else if (!Number.isFinite(interviewEnd) || expiry > interviewEnd) {
    errors.push("Access must expire no later than the interview end time.");
  }
  if (Number.isFinite(interviewEnd) && interviewEnd <= now) {
    errors.push("Access cannot be issued after the interview has ended.");
  }

  return errors;
}

export function toLocalDateTimeValue(value: string | number): string {
  const date = new Date(value);
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}
