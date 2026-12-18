// Interview track helpers (CAREER-077..080).

export type InterviewErrorCode =
  | "FORBIDDEN"
  | "WRONG_TENANT"
  | "STALE_VERSION"
  | "INVALID_TRANSITION"
  | "REASON_REQUIRED"
  | "INVALID_KIT"
  | "INVALID_QUESTION"
  | "INVALID_RUBRIC"
  | "PROHIBITED_TOPICS_REQUIRED"
  | "KIT_NOT_ASSIGNED"
  | "STALE_KIT"
  | "APPLICATION_VERSION_MISMATCH"
  | "STALE_APPLICATION_VERSION"
  | "RUBRIC_INCOMPLETE"
  | "SCORE_OUT_OF_RANGE"
  | "EVIDENCE_REQUIRED"
  | "CONFIDENCE_REQUIRED"
  | "RECOMMENDATION_REQUIRED"
  | "FEEDBACK_LOCKED"
  | "INVALID_ACCOMMODATION"
  | "INVALID_RESCHEDULE"
  | "NOTICE_PERIOD_INSUFFICIENT"
  | "SLOT_CONFLICT"
  | "APPROVAL_PENDING"
  | "APPROVAL_REJECTED";

export type InterviewResult<T> =
  | { ok: true; value: T; replayed: boolean }
  | { ok: false; code: InterviewErrorCode; message: string };

function ok<T>(value: T, replayed = false): InterviewResult<T> {
  return { ok: true, value, replayed };
}

function fail<T = never>(code: InterviewErrorCode, message = INTERVIEW_ERROR_MESSAGES[code]): InterviewResult<T> {
  return { ok: false, code, message };
}

export const INTERVIEW_ERROR_MESSAGES: Readonly<Record<InterviewErrorCode, string>> = {
  FORBIDDEN: "Your role does not allow this action.",
  WRONG_TENANT: "This record belongs to another organization.",
  STALE_VERSION: "The record changed. Reload it and try again.",
  INVALID_TRANSITION: "That action is not allowed from the current state.",
  REASON_REQUIRED: "Give a reason for this change.",
  INVALID_KIT: "The interview kit is incomplete.",
  INVALID_QUESTION: "Every question needs a prompt, a competency and a positive time allocation.",
  INVALID_RUBRIC: "Every question needs weighted rubric criteria.",
  PROHIBITED_TOPICS_REQUIRED: "Add prohibited-topic reminders to the kit.",
  KIT_NOT_ASSIGNED: "This kit is not assigned to you.",
  STALE_KIT: "The interview kit version is no longer current.",
  APPLICATION_VERSION_MISMATCH: "The feedback does not match the application version linked to the kit.",
  STALE_APPLICATION_VERSION: "The application changed. Reload the latest version before continuing.",
  RUBRIC_INCOMPLETE: "Score every rubric criterion exactly once.",
  SCORE_OUT_OF_RANGE: "Rubric scores must be whole numbers from 1 to 5.",
  EVIDENCE_REQUIRED: "Every score needs evidence-based notes.",
  CONFIDENCE_REQUIRED: "Confidence must be a whole number from 1 to 5.",
  RECOMMENDATION_REQUIRED: "Choose a recommendation.",
  FEEDBACK_LOCKED: "Feedback is immutable once submitted.",
  INVALID_ACCOMMODATION: "Provide at least one requested adjustment.",
  INVALID_RESCHEDULE: "The proposed interview slot is invalid.",
  NOTICE_PERIOD_INSUFFICIENT: "The reschedule does not meet the minimum notice period.",
  SLOT_CONFLICT: "The proposed slot conflicts with another interview.",
  APPROVAL_PENDING: "Every participant must approve before the reschedule is confirmed.",
  APPROVAL_REJECTED: "A participant rejected this reschedule.",
};

export function interviewErrorMessage(code: string | null | undefined): string {
  if (!code) return "";
  return INTERVIEW_ERROR_MESSAGES[code as InterviewErrorCode] ?? "Something went wrong. Please try again.";
}

export interface InterviewActor {
  id: string;
  tenantId: string;
  roles: readonly string[];
}

function hasAnyRole(actor: InterviewActor | null | undefined, roles: readonly string[]): boolean {
  return !!actor && roles.some((role) => actor.roles.includes(role));
}

const INTERVIEW_COORDINATOR_ROLES = ["recruiter", "hiring-manager", "administrator"] as const;

// ---------------------------------------------------------------------------
// CAREER-077: structured, versioned interview kits
// ---------------------------------------------------------------------------

export interface InterviewKitCriterion {
  id: string;
  label: string;
  weight: number;
  descriptors?: Readonly<Record<string, string>>;
}

export interface InterviewKitQuestion {
  id: string;
  prompt: string;
  competencyId: string;
  expectedMinutes: number;
  guidance: string;
  rubric: readonly InterviewKitCriterion[];
}

export interface InterviewCompetency {
  id: string;
  name: string;
  description?: string;
}

export interface InterviewKit {
  id: string;
  tenantId: string;
  jobRole: string;
  version: number;
  applicationVersion: number;
  questions: readonly InterviewKitQuestion[];
  competencies: readonly InterviewCompetency[];
  prohibitedTopics: readonly string[];
  assignedInterviewerIds: readonly string[];
}

/** Validates a kit before it is published or assigned to interviewers. */
export function validateInterviewKit(kit: InterviewKit): InterviewErrorCode | null {
  if (!kit.id.trim() || !kit.tenantId.trim() || !kit.jobRole.trim()) return "INVALID_KIT";
  if (!Number.isInteger(kit.version) || kit.version < 1) return "INVALID_KIT";
  if (!Number.isInteger(kit.applicationVersion) || kit.applicationVersion < 1) return "INVALID_KIT";
  if (kit.competencies.length === 0) return "INVALID_KIT";
  if (kit.questions.length === 0) return "INVALID_KIT";
  if (kit.prohibitedTopics.length === 0 || kit.prohibitedTopics.some((topic) => !topic.trim())) {
    return "PROHIBITED_TOPICS_REQUIRED";
  }

  const competencyIds = new Set<string>();
  for (const competency of kit.competencies) {
    if (!competency.id.trim() || !competency.name.trim() || competencyIds.has(competency.id)) return "INVALID_KIT";
    competencyIds.add(competency.id);
  }

  const questionIds = new Set<string>();
  const criterionIds = new Set<string>();
  for (const question of kit.questions) {
    if (
      !question.id.trim() ||
      !question.prompt.trim() ||
      !question.guidance.trim() ||
      !competencyIds.has(question.competencyId) ||
      !Number.isInteger(question.expectedMinutes) ||
      question.expectedMinutes <= 0 ||
      questionIds.has(question.id)
    ) {
      return "INVALID_QUESTION";
    }
    questionIds.add(question.id);

    if (question.rubric.length === 0) return "INVALID_RUBRIC";
    let totalWeight = 0;
    for (const criterion of question.rubric) {
      if (!criterion.id.trim() || !criterion.label.trim() || !(criterion.weight > 0) || criterionIds.has(criterion.id)) {
        return "INVALID_RUBRIC";
      }
      criterionIds.add(criterion.id);
      totalWeight += criterion.weight;
    }
    if (!(totalWeight > 0)) return "INVALID_RUBRIC";
  }
  return null;
}

export function kitTotalMinutes(kit: InterviewKit): number {
  return kit.questions.reduce((total, question) => total + question.expectedMinutes, 0);
}

/** Interviewers only receive kits explicitly assigned to them. */
export function kitForInterviewer(kit: InterviewKit, interviewerId: string): InterviewResult<InterviewKit> {
  const problem = validateInterviewKit(kit);
  if (problem) return fail(problem);
  if (!kit.assignedInterviewerIds.includes(interviewerId)) return fail("KIT_NOT_ASSIGNED");
  return ok(kit);
}

/** A kit is pinned to the application version it was prepared for. */
export function checkKitCurrent(kit: InterviewKit, applicationVersion: number): InterviewErrorCode | null {
  return kit.applicationVersion === applicationVersion ? null : "STALE_KIT";
}

/** Publishing a new kit version never mutates the previous version. */
export function versionInterviewKit(
  kit: InterviewKit,
  update: Partial<Pick<InterviewKit, "jobRole" | "applicationVersion" | "questions" | "competencies" | "prohibitedTopics" | "assignedInterviewerIds">>,
): InterviewKit {
  return {
    ...kit,
    ...update,
    version: kit.version + 1,
    questions: (update.questions ?? kit.questions).map((question) => ({
      ...question,
      rubric: question.rubric.map((criterion) => ({
        ...criterion,
        descriptors: criterion.descriptors ? { ...criterion.descriptors } : undefined,
      })),
    })),
    competencies: (update.competencies ?? kit.competencies).map((competency) => ({ ...competency })),
    prohibitedTopics: [...(update.prohibitedTopics ?? kit.prohibitedTopics)],
    assignedInterviewerIds: [...(update.assignedInterviewerIds ?? kit.assignedInterviewerIds)],
  };
}

// ---------------------------------------------------------------------------
// CAREER-078: independent interviewer feedback
// ---------------------------------------------------------------------------

export const INTERVIEW_RECOMMENDATIONS = ["strong-hire", "hire", "hold", "no-hire"] as const;
export type InterviewRecommendation = (typeof INTERVIEW_RECOMMENDATIONS)[number];

export interface InterviewRubricScore {
  criterionId: string;
  score: number;
  evidence: string;
}

export interface InterviewFeedbackInput {
  interviewId: string;
  interviewerId: string;
  tenantId: string;
  applicationId: string;
  applicationVersion: number;
  kitId: string;
  kitVersion: number;
  scores: readonly InterviewRubricScore[];
  confidence: number;
  recommendation: InterviewRecommendation;
  conflictDeclared: boolean;
  conflictReason?: string;
  notes?: string;
}

export interface InterviewFeedbackRecord extends InterviewFeedbackInput {
  id: string;
  state: "submitted" | "conflict-recused";
  immutableKey: string;
  requestId: string;
  submittedAt: string;
}

function kitCriteria(kit: InterviewKit): Map<string, InterviewKitCriterion> {
  const criteria = new Map<string, InterviewKitCriterion>();
  for (const question of kit.questions) {
    for (const criterion of question.rubric) criteria.set(criterion.id, criterion);
  }
  return criteria;
}

/** Validates scores, evidence, confidence, recommendation and conflict declarations. */
export function validateInterviewFeedback(input: InterviewFeedbackInput, kit: InterviewKit): InterviewErrorCode | null {
  if (input.tenantId !== kit.tenantId) return "WRONG_TENANT";
  if (!kit.assignedInterviewerIds.includes(input.interviewerId)) return "KIT_NOT_ASSIGNED";
  if (input.kitId !== kit.id || input.kitVersion !== kit.version) return "STALE_KIT";
  if (input.applicationVersion !== kit.applicationVersion) return "APPLICATION_VERSION_MISMATCH";

  if (input.conflictDeclared) {
    return input.conflictReason?.trim() ? null : "REASON_REQUIRED";
  }

  const criteria = kitCriteria(kit);
  if (input.scores.length !== criteria.size) return "RUBRIC_INCOMPLETE";
  const seen = new Set<string>();
  for (const score of input.scores) {
    if (!criteria.has(score.criterionId) || seen.has(score.criterionId)) return "RUBRIC_INCOMPLETE";
    seen.add(score.criterionId);
    if (!Number.isInteger(score.score) || score.score < 1 || score.score > 5) return "SCORE_OUT_OF_RANGE";
    if (!score.evidence.trim()) return "EVIDENCE_REQUIRED";
  }
  if (!Number.isInteger(input.confidence) || input.confidence < 1 || input.confidence > 5) return "CONFIDENCE_REQUIRED";
  if (!INTERVIEW_RECOMMENDATIONS.includes(input.recommendation)) return "RECOMMENDATION_REQUIRED";
  return null;
}

export interface SubmitFeedbackCommand {
  requestId: string;
  now?: string;
  existing?: InterviewFeedbackRecord | null;
  currentApplicationVersion?: number;
}

/**
 * Records feedback once per interviewer/interview. Retrying the same request id
 * replays the original record; a different request cannot overwrite it.
 */
export function submitInterviewFeedback(
  input: InterviewFeedbackInput,
  kit: InterviewKit,
  command: SubmitFeedbackCommand,
): InterviewResult<InterviewFeedbackRecord> {
  const problem = validateInterviewFeedback(input, kit);
  if (problem) return fail(problem);
  if (command.currentApplicationVersion !== undefined && input.applicationVersion !== command.currentApplicationVersion) {
    return fail("STALE_APPLICATION_VERSION");
  }
  if (command.existing) {
    if (command.existing.requestId === command.requestId) return ok(command.existing, true);
    return fail("FEEDBACK_LOCKED");
  }
  const now = command.now ?? new Date().toISOString();
  return ok({
    ...input,
    id: `${input.interviewId}:${input.interviewerId}`,
    state: input.conflictDeclared ? "conflict-recused" : "submitted",
    immutableKey: `${input.applicationId}@${input.applicationVersion}:${input.kitId}@${input.kitVersion}`,
    requestId: command.requestId,
    submittedAt: now,
  });
}

/** Feedback stays linked to the immutable application version it was written for. */
export function feedbackMatchesApplication(
  record: InterviewFeedbackRecord,
  applicationId: string,
  applicationVersion: number,
): boolean {
  return record.applicationId === applicationId && record.applicationVersion === applicationVersion;
}

export function checkFeedbackCurrent(
  record: InterviewFeedbackRecord,
  currentApplicationVersion: number,
): InterviewErrorCode | null {
  return record.applicationVersion === currentApplicationVersion ? null : "STALE_APPLICATION_VERSION";
}

/** Privacy-safe analytics projection: no notes, evidence, candidate ids or reviewer ids. */
export function feedbackAnalytics(record: InterviewFeedbackRecord) {
  return {
    interviewId: record.interviewId,
    recommendation: record.recommendation,
    confidence: record.confidence,
    conflictDeclared: record.conflictDeclared,
    state: record.state,
  };
}

// ---------------------------------------------------------------------------
// CAREER-079: private interview accommodations
// ---------------------------------------------------------------------------

export const ACCOMMODATION_RETENTION_DAYS = 30;

export type AccommodationStatus =
  | "requested"
  | "coordinating"
  | "confirmed"
  | "declined"
  | "withdrawn"
  | "deleted";

export type AccommodationAction = "begin-coordination" | "confirm" | "decline" | "withdraw" | "delete";

export interface AccommodationHistoryEntry {
  requestId: string;
  actorId: string;
  action: AccommodationAction;
  reason: string;
  at: string;
  version: number;
}

export interface InterviewAccommodation {
  id: string;
  tenantId: string;
  interviewId: string;
  candidateId: string;
  requestedAdjustments: readonly string[];
  confirmedAdjustments?: readonly string[];
  privateNote?: string;
  medicalDetails?: string;
  coordinatorId?: string;
  status: AccommodationStatus;
  version: number;
  createdAt: string;
  updatedAt?: string;
  deletionDueAt?: string;
  history?: readonly AccommodationHistoryEntry[];
}

const ACCOMMODATION_TRANSITIONS: Readonly<Record<AccommodationStatus, readonly AccommodationAction[]>> = {
  requested: ["begin-coordination", "decline", "withdraw", "delete"],
  coordinating: ["confirm", "decline", "withdraw", "delete"],
  confirmed: ["delete"],
  declined: ["delete"],
  withdrawn: ["delete"],
  deleted: [],
};

function isAccommodationCoordinator(actor: InterviewActor, record: InterviewAccommodation): boolean {
  if (actor.tenantId !== record.tenantId) return false;
  return record.coordinatorId === actor.id || hasAnyRole(actor, INTERVIEW_COORDINATOR_ROLES);
}

function canPerformAccommodationAction(
  record: InterviewAccommodation,
  action: AccommodationAction,
  actor: InterviewActor,
): boolean {
  if (actor.tenantId !== record.tenantId) return false;
  if (action === "withdraw") return actor.id === record.candidateId;
  if (action === "delete") return actor.id === record.candidateId || isAccommodationCoordinator(actor, record);
  return isAccommodationCoordinator(actor, record);
}

export function createAccommodationRequest(input: {
  id: string;
  tenantId: string;
  interviewId: string;
  candidateId: string;
  requestedAdjustments: readonly string[];
  privateNote?: string;
  medicalDetails?: string;
  createdAt: string;
}): InterviewResult<InterviewAccommodation> {
  const adjustments = input.requestedAdjustments.map((item) => item.trim()).filter(Boolean);
  if (!input.id.trim() || !input.tenantId.trim() || !input.interviewId.trim() || !input.candidateId.trim() || adjustments.length === 0) {
    return fail("INVALID_ACCOMMODATION");
  }
  return ok({
    id: input.id,
    tenantId: input.tenantId,
    interviewId: input.interviewId,
    candidateId: input.candidateId,
    requestedAdjustments: adjustments,
    privateNote: input.privateNote?.trim() || undefined,
    medicalDetails: input.medicalDetails?.trim() || undefined,
    status: "requested",
    version: 1,
    createdAt: input.createdAt,
    history: [],
  });
}

export interface AccommodationCommand {
  requestId: string;
  actor: InterviewActor;
  expectedVersion: number;
  reason?: string;
  now: string;
  adjustments?: readonly string[];
}

export function applyAccommodationAction(
  record: InterviewAccommodation,
  action: AccommodationAction,
  command: AccommodationCommand,
): InterviewResult<InterviewAccommodation> {
  if (record.tenantId !== command.actor.tenantId) return fail("WRONG_TENANT");
  const history = record.history ?? [];
  if (history.some((entry) => entry.requestId === command.requestId)) return ok(record, true);
  if (command.expectedVersion !== record.version) return fail("STALE_VERSION");
  if (!canPerformAccommodationAction(record, action, command.actor)) return fail("FORBIDDEN");
  if (!ACCOMMODATION_TRANSITIONS[record.status].includes(action)) return fail("INVALID_TRANSITION");
  if (!command.reason?.trim()) return fail("REASON_REQUIRED");

  const version = record.version + 1;
  const next: InterviewAccommodation = {
    ...record,
    version,
    updatedAt: command.now,
    history: [
      ...history,
      {
        requestId: command.requestId,
        actorId: command.actor.id,
        action,
        reason: command.reason.trim(),
        at: command.now,
        version,
      },
    ],
  };

  if (action === "begin-coordination") {
    next.status = "coordinating";
    next.coordinatorId = command.actor.id;
  } else if (action === "confirm") {
    const adjustments = (command.adjustments ?? record.requestedAdjustments).map((item) => item.trim()).filter(Boolean);
    if (adjustments.length === 0) return fail("INVALID_ACCOMMODATION");
    next.status = "confirmed";
    next.confirmedAdjustments = adjustments;
    next.deletionDueAt = new Date(Date.parse(command.now) + ACCOMMODATION_RETENTION_DAYS * 86_400_000).toISOString();
  } else if (action === "decline") {
    next.status = "declined";
    next.deletionDueAt = new Date(Date.parse(command.now) + ACCOMMODATION_RETENTION_DAYS * 86_400_000).toISOString();
  } else if (action === "withdraw") {
    next.status = "withdrawn";
    next.deletionDueAt = new Date(Date.parse(command.now) + ACCOMMODATION_RETENTION_DAYS * 86_400_000).toISOString();
  } else {
    next.status = "deleted";
    next.privateNote = undefined;
    next.medicalDetails = undefined;
  }
  return ok(next);
}

/** Use before logging, analytics or returning a record to an unauthorized viewer. */
export function redactAccommodation(record: InterviewAccommodation) {
  return {
    id: record.id,
    tenantId: record.tenantId,
    interviewId: record.interviewId,
    status: record.status,
    version: record.version,
    deletionDueAt: record.deletionDueAt ?? null,
  };
}

/** Interviewers only see the confirmed adjustments, never medical details or private notes. */
export function confirmedAdjustmentsForInterviewer(record: InterviewAccommodation): readonly string[] {
  return record.status === "confirmed" ? (record.confirmedAdjustments ?? []) : [];
}

export function accommodationDeletionDue(record: InterviewAccommodation): string | null {
  if (record.deletionDueAt) return record.deletionDueAt;
  if (record.status === "confirmed" || record.status === "declined" || record.status === "withdrawn") {
    const base = record.updatedAt ?? record.createdAt;
    return new Date(Date.parse(base) + ACCOMMODATION_RETENTION_DAYS * 86_400_000).toISOString();
  }
  return null;
}

export function accommodationExpired(record: InterviewAccommodation, now: string | number = Date.now()): boolean {
  const due = accommodationDeletionDue(record);
  if (!due) return false;
  const nowMs = typeof now === "number" ? now : Date.parse(now);
  return nowMs >= Date.parse(due);
}

// ---------------------------------------------------------------------------
// CAREER-080: interview rescheduling
// ---------------------------------------------------------------------------

export interface ReschedulePolicy {
  minNoticeHours: number;
}

export interface InterviewSlot {
  startsAt: string;
  endsAt: string;
  participantIds: readonly string[];
}

export type RescheduleStatus = "pending_approval" | "approved" | "rejected" | "completed" | "cancelled";
export type RescheduleDecision = "pending" | "approved" | "rejected";

export interface RescheduleHistoryEntry {
  requestId: string;
  actorId: string;
  action: string;
  reason: string;
  at: string;
  version: number;
}

export interface InterviewRescheduleRequest {
  id: string;
  tenantId: string;
  interviewId: string;
  applicationVersion: number;
  requestedBy: string;
  reason: string;
  originalSlot: InterviewSlot;
  proposedSlot: InterviewSlot;
  participantIds: readonly string[];
  approvals: Readonly<Record<string, RescheduleDecision>>;
  status: RescheduleStatus;
  version: number;
  createdAt: string;
  updatedAt?: string;
  notificationKey?: string;
  calendarEventId?: string;
  history?: readonly RescheduleHistoryEntry[];
}

function isValidSlot(slot: InterviewSlot): boolean {
  const start = Date.parse(slot.startsAt);
  const end = Date.parse(slot.endsAt);
  return Number.isFinite(start) && Number.isFinite(end) && end > start;
}

function slotsOverlap(a: Pick<InterviewSlot, "startsAt" | "endsAt">, b: Pick<InterviewSlot, "startsAt" | "endsAt">): boolean {
  return Date.parse(a.startsAt) < Date.parse(b.endsAt) && Date.parse(b.startsAt) < Date.parse(a.endsAt);
}

export function validateRescheduleNotice(
  policy: ReschedulePolicy,
  originalStartsAt: string,
  proposedStartsAt: string,
  now: string | number,
): InterviewErrorCode | null {
  const nowMs = typeof now === "number" ? now : Date.parse(now);
  const original = Date.parse(originalStartsAt);
  const proposed = Date.parse(proposedStartsAt);
  if (!Number.isFinite(nowMs) || !Number.isFinite(original) || !Number.isFinite(proposed)) return "INVALID_RESCHEDULE";
  if (proposed <= nowMs) return "INVALID_RESCHEDULE";
  if (original - nowMs < policy.minNoticeHours * 3_600_000) return "NOTICE_PERIOD_INSUFFICIENT";
  return null;
}

export function hasSlotConflict(
  proposed: Pick<InterviewSlot, "startsAt" | "endsAt">,
  participantIds: readonly string[],
  existingSlots: readonly InterviewSlot[],
): boolean {
  return existingSlots.some((slot) => {
    const sharesParticipant = slot.participantIds.some((id) => participantIds.includes(id));
    return sharesParticipant && slotsOverlap(proposed, slot);
  });
}

export interface CreateRescheduleInput {
  id: string;
  tenantId: string;
  interviewId: string;
  applicationVersion: number;
  requestedBy: string;
  reason: string;
  originalSlot: InterviewSlot;
  proposedSlot: InterviewSlot;
  participantIds: readonly string[];
  calendarEventId?: string;
}

export function createRescheduleRequest(
  input: CreateRescheduleInput,
  policy: ReschedulePolicy,
  context: { now?: string | number; existingSlots?: readonly InterviewSlot[] } = {},
): InterviewResult<InterviewRescheduleRequest> {
  const nowMs = context.now ?? Date.now();
  const now = typeof nowMs === "number" ? new Date(nowMs).toISOString() : nowMs;
  if (!input.id.trim() || !input.tenantId.trim() || !input.interviewId.trim() || !input.requestedBy.trim()) {
    return fail("INVALID_RESCHEDULE");
  }
  if (!input.reason.trim()) return fail("REASON_REQUIRED");
  if (!isValidSlot(input.originalSlot) || !isValidSlot(input.proposedSlot)) return fail("INVALID_RESCHEDULE");
  if (input.proposedSlot.startsAt === input.originalSlot.startsAt && input.proposedSlot.endsAt === input.originalSlot.endsAt) {
    return fail("INVALID_RESCHEDULE");
  }
  const participants = [...new Set(input.participantIds)];
  if (participants.length === 0) return fail("INVALID_RESCHEDULE");

  const noticeProblem = validateRescheduleNotice(policy, input.originalSlot.startsAt, input.proposedSlot.startsAt, nowMs);
  if (noticeProblem) return fail(noticeProblem);
  if (hasSlotConflict(input.proposedSlot, participants, context.existingSlots ?? [])) return fail("SLOT_CONFLICT");

  return ok({
    id: input.id,
    tenantId: input.tenantId,
    interviewId: input.interviewId,
    applicationVersion: input.applicationVersion,
    requestedBy: input.requestedBy,
    reason: input.reason.trim(),
    originalSlot: { ...input.originalSlot, participantIds: [...input.originalSlot.participantIds] },
    proposedSlot: { ...input.proposedSlot, participantIds: [...input.proposedSlot.participantIds] },
    participantIds: participants,
    approvals: Object.fromEntries(participants.map((id) => [id, "pending" as const])),
    status: "pending_approval",
    version: 1,
    createdAt: now,
    calendarEventId: input.calendarEventId,
    history: [],
  });
}

export interface RescheduleDecisionCommand {
  requestId: string;
  participantId: string;
  decision: "approved" | "rejected";
  expectedVersion: number;
  now: string;
  reason?: string;
}

export function applyRescheduleDecision(
  request: InterviewRescheduleRequest,
  command: RescheduleDecisionCommand,
): InterviewResult<InterviewRescheduleRequest> {
  const history = request.history ?? [];
  if (history.some((entry) => entry.requestId === command.requestId)) return ok(request, true);
  if (!request.participantIds.includes(command.participantId)) return fail("FORBIDDEN");
  if (command.expectedVersion !== request.version) return fail("STALE_VERSION");
  if (request.status !== "pending_approval") return fail("INVALID_TRANSITION");
  if (command.decision === "rejected" && !command.reason?.trim()) return fail("REASON_REQUIRED");

  const approvals: Record<string, RescheduleDecision> = { ...request.approvals, [command.participantId]: command.decision };
  const status: RescheduleStatus =
    command.decision === "rejected"
      ? "rejected"
      : request.participantIds.every((id) => approvals[id] === "approved")
        ? "approved"
        : "pending_approval";
  const version = request.version + 1;
  return ok({
    ...request,
    approvals,
    status,
    version,
    updatedAt: command.now,
    history: [
      ...history,
      {
        requestId: command.requestId,
        actorId: command.participantId,
        action: command.decision === "approved" ? "approve-reschedule" : "reject-reschedule",
        reason: command.reason?.trim() ?? "",
        at: command.now,
        version,
      },
    ],
  });
}

export interface ConfirmRescheduleCommand {
  requestId: string;
  actor: InterviewActor;
  expectedVersion: number;
  now: string;
  accessVersion: number;
  existingSlots?: readonly InterviewSlot[];
}

export interface RescheduleNotification {
  participantId: string;
  dedupeKey: string;
  startsAt: string;
  endsAt: string;
}

export interface RescheduleOutcome {
  request: InterviewRescheduleRequest;
  interviewId: string;
  startsAt: string;
  endsAt: string;
  accessVersion: number;
  rotatedAt: string;
  calendarEventId: string;
  notifications: readonly RescheduleNotification[];
}

export function confirmReschedule(
  request: InterviewRescheduleRequest,
  command: ConfirmRescheduleCommand,
): InterviewResult<RescheduleOutcome> {
  if (request.tenantId !== command.actor.tenantId) return fail("WRONG_TENANT");
  if (!hasAnyRole(command.actor, INTERVIEW_COORDINATOR_ROLES)) return fail("FORBIDDEN");
  const history = request.history ?? [];

  const buildOutcome = (completed: InterviewRescheduleRequest, replayed: boolean): InterviewResult<RescheduleOutcome> => {
    const notificationKey = completed.notificationKey ?? `${completed.id}:${completed.proposedSlot.startsAt}`;
    return ok(
      {
        request: completed,
        interviewId: completed.interviewId,
        startsAt: completed.proposedSlot.startsAt,
        endsAt: completed.proposedSlot.endsAt,
        accessVersion: command.accessVersion + 1,
        rotatedAt: completed.updatedAt ?? command.now,
        calendarEventId: completed.calendarEventId ?? `${completed.interviewId}:calendar`,
        notifications: completed.participantIds.map((participantId) => ({
          participantId,
          dedupeKey: `${notificationKey}:${participantId}`,
          startsAt: completed.proposedSlot.startsAt,
          endsAt: completed.proposedSlot.endsAt,
        })),
      },
      replayed,
    );
  };

  if (history.some((entry) => entry.requestId === command.requestId)) return buildOutcome(request, true);
  if (command.expectedVersion !== request.version) return fail("STALE_VERSION");
  if (request.status === "pending_approval") return fail("APPROVAL_PENDING");
  if (request.status === "rejected") return fail("APPROVAL_REJECTED");
  if (request.status !== "approved") return fail("INVALID_TRANSITION");

  const conflict = hasSlotConflict(request.proposedSlot, request.participantIds, command.existingSlots ?? []);
  if (conflict) return fail("SLOT_CONFLICT");

  const version = request.version + 1;
  const notificationKey = `${request.id}:${request.proposedSlot.startsAt}:${version}`;
  const completed: InterviewRescheduleRequest = {
    ...request,
    status: "completed",
    version,
    updatedAt: command.now,
    notificationKey,
    calendarEventId: request.calendarEventId ?? `${request.interviewId}:calendar`,
    history: [
      ...history,
      {
        requestId: command.requestId,
        actorId: command.actor.id,
        action: "confirm-reschedule",
        reason: request.reason,
        at: command.now,
        version,
      },
    ],
  };
  return buildOutcome(completed, false);
}

export function cancelRescheduleRequest(
  request: InterviewRescheduleRequest,
  command: { requestId: string; actor: InterviewActor; expectedVersion: number; reason: string; now: string },
): InterviewResult<InterviewRescheduleRequest> {
  if (request.tenantId !== command.actor.tenantId) return fail("WRONG_TENANT");
  const history = request.history ?? [];
  if (history.some((entry) => entry.requestId === command.requestId)) return ok(request, true);
  if (command.expectedVersion !== request.version) return fail("STALE_VERSION");
  const allowedActor =
    command.actor.id === request.requestedBy || hasAnyRole(command.actor, INTERVIEW_COORDINATOR_ROLES);
  if (!allowedActor) return fail("FORBIDDEN");
  if (request.status !== "pending_approval" && request.status !== "approved") return fail("INVALID_TRANSITION");
  if (!command.reason.trim()) return fail("REASON_REQUIRED");

  const version = request.version + 1;
  return ok({
    ...request,
    status: "cancelled",
    version,
    updatedAt: command.now,
    history: [
      ...history,
      {
        requestId: command.requestId,
        actorId: command.actor.id,
        action: "cancel-reschedule",
        reason: command.reason.trim(),
        at: command.now,
        version,
      },
    ],
  });
}
