import { describe, expect, it } from "vitest";
import {
  ACCOMMODATION_RETENTION_DAYS,
  accommodationExpired,
  applyAccommodationAction,
  applyRescheduleDecision,
  cancelRescheduleRequest,
  checkFeedbackCurrent,
  checkKitCurrent,
  confirmReschedule,
  confirmedAdjustmentsForInterviewer,
  createAccommodationRequest,
  createRescheduleRequest,
  feedbackAnalytics,
  feedbackMatchesApplication,
  kitForInterviewer,
  kitTotalMinutes,
  redactAccommodation,
  submitInterviewFeedback,
  validateInterviewFeedback,
  validateInterviewKit,
  validateRescheduleNotice,
  versionInterviewKit,
  type InterviewActor,
  type InterviewFeedbackInput,
  type InterviewKit,
  type InterviewSlot,
} from "./interviews";

const kit: InterviewKit = {
  id: "kit-1",
  tenantId: "t1",
  jobRole: "Frontend Engineer",
  version: 2,
  applicationVersion: 3,
  questions: [
    {
      id: "q1",
      prompt: "Walk through a complex UI you built.",
      competencyId: "c1",
      expectedMinutes: 20,
      guidance: "Probe trade-offs and accessibility.",
      rubric: [
        { id: "r1", label: "Technical depth", weight: 0.6 },
        { id: "r2", label: "Communication", weight: 0.4 },
      ],
    },
    {
      id: "q2",
      prompt: "How do you test a design system?",
      competencyId: "c2",
      expectedMinutes: 10,
      guidance: "Ask for concrete examples.",
      rubric: [{ id: "r3", label: "Testing", weight: 1 }],
    },
  ],
  competencies: [
    { id: "c1", name: "Frontend craft" },
    { id: "c2", name: "Quality" },
  ],
  prohibitedTopics: ["Age", "Marital status", "Health"],
  assignedInterviewerIds: ["i1", "i2"],
};

const validFeedback: InterviewFeedbackInput = {
  interviewId: "int-1",
  interviewerId: "i1",
  tenantId: "t1",
  applicationId: "app-1",
  applicationVersion: 3,
  kitId: "kit-1",
  kitVersion: 2,
  scores: [
    { criterionId: "r1", score: 4, evidence: "Explained rendering trade-offs." },
    { criterionId: "r2", score: 5, evidence: "Clear structured answers." },
    { criterionId: "r3", score: 4, evidence: "Described Playwright coverage." },
  ],
  confidence: 4,
  recommendation: "hire",
  conflictDeclared: false,
  notes: "private notes",
};

const coordinator: InterviewActor = { id: "coord-1", tenantId: "t1", roles: ["recruiter"] };
const candidate: InterviewActor = { id: "cand-1", tenantId: "t1", roles: ["student"] };

describe("CAREER-077 interview kits", () => {
  it("validates versioned kits with rubrics, timing, guidance and prohibited topics", () => {
    expect(validateInterviewKit(kit)).toBeNull();
    expect(kitTotalMinutes(kit)).toBe(30);
    expect(validateInterviewKit({ ...kit, prohibitedTopics: [] })).toBe("PROHIBITED_TOPICS_REQUIRED");
    expect(validateInterviewKit({ ...kit, questions: [{ ...kit.questions[0], competencyId: "missing" }] })).toBe(
      "INVALID_QUESTION",
    );
    expect(
      validateInterviewKit({
        ...kit,
        questions: [{ ...kit.questions[0], rubric: [{ id: "r1", label: "Depth", weight: 0 }] }],
      }),
    ).toBe("INVALID_RUBRIC");
  });

  it("assigns kits only to interviewers and rejects stale versions", () => {
    expect(kitForInterviewer(kit, "i1")).toMatchObject({ ok: true });
    expect(kitForInterviewer(kit, "outsider")).toMatchObject({ ok: false, code: "KIT_NOT_ASSIGNED" });
    expect(checkKitCurrent(kit, 3)).toBeNull();
    expect(checkKitCurrent(kit, 4)).toBe("STALE_KIT");
  });

  it("publishes new versions without mutating the previous version", () => {
    const next = versionInterviewKit(kit, { jobRole: "Senior Frontend Engineer" });
    expect(next.version).toBe(3);
    expect(kit.version).toBe(2);
    expect(kit.jobRole).toBe("Frontend Engineer");
    expect(next.questions).not.toBe(kit.questions);
  });
});

describe("CAREER-078 interviewer feedback", () => {
  it("validates rubric coverage, scale, evidence, confidence and application linkage", () => {
    expect(validateInterviewFeedback(validFeedback, kit)).toBeNull();
    expect(validateInterviewFeedback({ ...validFeedback, scores: validFeedback.scores.slice(1) }, kit)).toBe(
      "RUBRIC_INCOMPLETE",
    );
    expect(
      validateInterviewFeedback(
        { ...validFeedback, scores: [{ ...validFeedback.scores[0], score: 6 }, ...validFeedback.scores.slice(1)] },
        kit,
      ),
    ).toBe("SCORE_OUT_OF_RANGE");
    expect(
      validateInterviewFeedback(
        { ...validFeedback, scores: [{ ...validFeedback.scores[0], evidence: " " }, ...validFeedback.scores.slice(1)] },
        kit,
      ),
    ).toBe("EVIDENCE_REQUIRED");
    expect(validateInterviewFeedback({ ...validFeedback, confidence: 0 }, kit)).toBe("CONFIDENCE_REQUIRED");
    expect(validateInterviewFeedback({ ...validFeedback, applicationVersion: 4 }, kit)).toBe(
      "APPLICATION_VERSION_MISMATCH",
    );
    expect(validateInterviewFeedback({ ...validFeedback, kitVersion: 1 }, kit)).toBe("STALE_KIT");
    expect(validateInterviewFeedback({ ...validFeedback, interviewerId: "outsider" }, kit)).toBe("KIT_NOT_ASSIGNED");
  });

  it("captures conflicts as a reasoned recusal", () => {
    expect(validateInterviewFeedback({ ...validFeedback, conflictDeclared: true, scores: [] }, kit)).toBe(
      "REASON_REQUIRED",
    );
    const recusal = submitInterviewFeedback(
      { ...validFeedback, conflictDeclared: true, conflictReason: "Former teammate", scores: [] },
      kit,
      { requestId: "req-conflict", now: "2026-12-18T10:00:00Z" },
    );
    expect(recusal.ok && recusal.value.state).toBe("conflict-recused");
  });

  it("replays retries and never overwrites immutable feedback", () => {
    const first = submitInterviewFeedback(validFeedback, kit, {
      requestId: "req-1",
      now: "2026-12-18T10:00:00Z",
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.value.immutableKey).toBe("app-1@3:kit-1@2");
    expect(feedbackMatchesApplication(first.value, "app-1", 3)).toBe(true);
    expect(checkFeedbackCurrent(first.value, 4)).toBe("STALE_APPLICATION_VERSION");

    const retry = submitInterviewFeedback(validFeedback, kit, {
      requestId: "req-1",
      existing: first.value,
    });
    expect(retry).toMatchObject({ ok: true, replayed: true });

    const second = submitInterviewFeedback(validFeedback, kit, {
      requestId: "req-2",
      existing: first.value,
    });
    expect(second).toMatchObject({ ok: false, code: "FEEDBACK_LOCKED" });

    const stale = submitInterviewFeedback(validFeedback, kit, {
      requestId: "req-3",
      currentApplicationVersion: 4,
    });
    expect(stale).toMatchObject({ ok: false, code: "STALE_APPLICATION_VERSION" });
  });

  it("keeps private notes and evidence out of analytics", () => {
    const submitted = submitInterviewFeedback(validFeedback, kit, { requestId: "req-1" });
    if (!submitted.ok) throw new Error("expected ok");
    const analytics = feedbackAnalytics(submitted.value);
    expect(analytics).toEqual({
      interviewId: "int-1",
      recommendation: "hire",
      confidence: 4,
      conflictDeclared: false,
      state: "submitted",
    });
    expect("notes" in analytics).toBe(false);
    expect("scores" in analytics).toBe(false);
  });
});

describe("CAREER-079 interview accommodations", () => {
  const created = createAccommodationRequest({
    id: "acc-1",
    tenantId: "t1",
    interviewId: "int-1",
    candidateId: "cand-1",
    requestedAdjustments: ["Extra time", "Written questions"],
    privateNote: "Private medical note",
    medicalDetails: "Diagnosis details",
    createdAt: "2026-12-18T09:00:00Z",
  });
  if (!created.ok) throw new Error("expected accommodation");
  const record = created.value;

  it("validates requests and requires non-empty adjustments", () => {
    expect(validateInterviewKit(kit)).toBeNull();
    expect(
      createAccommodationRequest({
        id: "acc-2",
        tenantId: "t1",
        interviewId: "int-1",
        candidateId: "cand-1",
        requestedAdjustments: [" "],
        createdAt: "2026-12-18T09:00:00Z",
      }),
    ).toMatchObject({ ok: false, code: "INVALID_ACCOMMODATION" });
  });

  it("coordinates, confirms and records actor, reason, time and version", () => {
    const begun = applyAccommodationAction(record, "begin-coordination", {
      requestId: "req-1",
      actor: coordinator,
      expectedVersion: 1,
      reason: "Assigned to coordinator",
      now: "2026-12-18T10:00:00Z",
    });
    if (!begun.ok) throw new Error("expected begun");
    expect(begun.value).toMatchObject({ status: "coordinating", version: 2, coordinatorId: "coord-1" });
    expect(begun.value.history?.[0]).toMatchObject({
      actorId: "coord-1",
      action: "begin-coordination",
      reason: "Assigned to coordinator",
      at: "2026-12-18T10:00:00Z",
      version: 2,
    });

    const confirmed = applyAccommodationAction(begun.value, "confirm", {
      requestId: "req-2",
      actor: coordinator,
      expectedVersion: 2,
      reason: "Adjustments approved",
      now: "2026-12-18T11:00:00Z",
      adjustments: ["Extra time", "Written questions", "Quiet room"],
    });
    if (!confirmed.ok) throw new Error("expected confirmed");
    expect(confirmed.value.status).toBe("confirmed");
    expect(confirmed.value.confirmedAdjustments).toEqual(["Extra time", "Written questions", "Quiet room"]);
    expect(confirmed.value.deletionDueAt).toBe(
      new Date(Date.parse("2026-12-18T11:00:00Z") + ACCOMMODATION_RETENTION_DAYS * 86_400_000).toISOString(),
    );
    expect(confirmedAdjustmentsForInterviewer(confirmed.value)).toEqual([
      "Extra time",
      "Written questions",
      "Quiet room",
    ]);
  });

  it("denies unauthorized actors and rejects stale or invalid transitions", () => {
    expect(
      applyAccommodationAction(record, "confirm", {
        requestId: "req-x",
        actor: candidate,
        expectedVersion: 1,
        reason: "Trying to confirm",
        now: "2026-12-18T10:00:00Z",
      }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(
      applyAccommodationAction(record, "confirm", {
        requestId: "req-x",
        actor: coordinator,
        expectedVersion: 1,
        reason: "Not coordinating yet",
        now: "2026-12-18T10:00:00Z",
      }),
    ).toMatchObject({ ok: false, code: "INVALID_TRANSITION" });
    expect(
      applyAccommodationAction(record, "withdraw", {
        requestId: "req-x",
        actor: candidate,
        expectedVersion: 2,
        reason: "Stale",
        now: "2026-12-18T10:00:00Z",
      }),
    ).toMatchObject({ ok: false, code: "STALE_VERSION" });
    expect(
      applyAccommodationAction(record, "withdraw", {
        requestId: "req-x",
        actor: { ...candidate, tenantId: "t2" },
        expectedVersion: 1,
        reason: "Other tenant",
        now: "2026-12-18T10:00:00Z",
      }),
    ).toMatchObject({ ok: false, code: "WRONG_TENANT" });
    expect(
      applyAccommodationAction(record, "withdraw", {
        requestId: "req-x",
        actor: candidate,
        expectedVersion: 1,
        reason: " ",
        now: "2026-12-18T10:00:00Z",
      }),
    ).toMatchObject({ ok: false, code: "REASON_REQUIRED" });
  });

  it("replays retries and limits interviewer visibility to confirmed adjustments", () => {
    const first = applyAccommodationAction(record, "withdraw", {
      requestId: "req-w",
      actor: candidate,
      expectedVersion: 1,
      reason: "No longer needed",
      now: "2026-12-18T10:00:00Z",
    });
    if (!first.ok) throw new Error("expected withdraw");
    const retry = applyAccommodationAction(first.value, "withdraw", {
      requestId: "req-w",
      actor: candidate,
      expectedVersion: 1,
      reason: "No longer needed",
      now: "2026-12-18T10:00:00Z",
    });
    expect(retry).toMatchObject({ ok: true, replayed: true });
    expect(confirmedAdjustmentsForInterviewer(record)).toEqual([]);
    expect(confirmedAdjustmentsForInterviewer(first.value)).toEqual([]);
  });

  it("redacts private fields and enforces the deletion policy", () => {
    const redacted = redactAccommodation(record);
    expect(redacted).toEqual({
      id: "acc-1",
      tenantId: "t1",
      interviewId: "int-1",
      status: "requested",
      version: 1,
      deletionDueAt: null,
    });
    expect("privateNote" in redacted).toBe(false);
    expect("medicalDetails" in redacted).toBe(false);

    const deleted = applyAccommodationAction(record, "delete", {
      requestId: "req-d",
      actor: { id: "admin-1", tenantId: "t1", roles: ["administrator"] },
      expectedVersion: 1,
      reason: "Candidate asked",
      now: "2026-12-18T10:00:00Z",
    });
    if (!deleted.ok) throw new Error("expected delete");
    expect(deleted.value.status).toBe("deleted");
    expect(deleted.value.privateNote).toBeUndefined();
    expect(deleted.value.medicalDetails).toBeUndefined();
  });

  it("detects when sensitive details are past retention", () => {
    const begun = applyAccommodationAction(record, "begin-coordination", {
      requestId: "req-b",
      actor: coordinator,
      expectedVersion: 1,
      reason: "Coordinate",
      now: "2026-12-18T10:00:00Z",
    });
    if (!begun.ok) throw new Error("expected begun");
    const declined = applyAccommodationAction(begun.value, "decline", {
      requestId: "req-dec",
      actor: coordinator,
      expectedVersion: 2,
      reason: "Not available",
      now: "2026-12-18T12:00:00Z",
    });
    if (!declined.ok) throw new Error("expected declined");
    expect(accommodationExpired(declined.value, "2026-12-19T00:00:00Z")).toBe(false);
    expect(accommodationExpired(declined.value, "2027-02-01T00:00:00Z")).toBe(true);
  });
});

describe("CAREER-080 interview rescheduling", () => {
  const now = "2026-12-18T09:00:00Z";
  const originalSlot: InterviewSlot = {
    startsAt: "2026-12-22T10:00:00Z",
    endsAt: "2026-12-22T11:00:00Z",
    participantIds: ["cand-1", "i1"],
  };
  const proposedSlot: InterviewSlot = {
    startsAt: "2026-12-23T10:00:00Z",
    endsAt: "2026-12-23T11:00:00Z",
    participantIds: ["cand-1", "i1"],
  };
  const policy = { minNoticeHours: 24 };
  const input = {
    id: "res-1",
    tenantId: "t1",
    interviewId: "int-1",
    applicationVersion: 3,
    requestedBy: "cand-1",
    reason: "Medical appointment",
    originalSlot,
    proposedSlot,
    participantIds: ["cand-1", "i1"],
  };

  it("enforces notice policy and validates slots", () => {
    expect(validateRescheduleNotice(policy, "2026-12-18T10:00:00Z", "2026-12-19T10:00:00Z", now)).toBe(
      "NOTICE_PERIOD_INSUFFICIENT",
    );
    expect(validateRescheduleNotice(policy, "2026-12-22T10:00:00Z", "2026-12-18T08:00:00Z", now)).toBe(
      "INVALID_RESCHEDULE",
    );
    expect(
      createRescheduleRequest({ ...input, reason: " " }, policy, { now }),
    ).toMatchObject({ ok: false, code: "REASON_REQUIRED" });
  });

  it("rejects conflicting slots and duplicates", () => {
    const busy: InterviewSlot = {
      startsAt: "2026-12-23T10:30:00Z",
      endsAt: "2026-12-23T11:30:00Z",
      participantIds: ["i1"],
    };
    expect(createRescheduleRequest(input, policy, { now, existingSlots: [busy] })).toMatchObject({
      ok: false,
      code: "SLOT_CONFLICT",
    });
    const created = createRescheduleRequest(input, policy, { now });
    if (!created.ok) throw new Error("expected created");
    expect(created.value).toMatchObject({
      status: "pending_approval",
      version: 1,
      approvals: { "cand-1": "pending", i1: "pending" },
    });
  });

  it("collects every participant approval and rejects unauthorized decisions", () => {
    const created = createRescheduleRequest(input, policy, { now });
    if (!created.ok) throw new Error("expected created");

    expect(
      applyRescheduleDecision(created.value, {
        requestId: "dec-x",
        participantId: "outsider",
        decision: "approved",
        expectedVersion: 1,
        now,
      }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });

    const first = applyRescheduleDecision(created.value, {
      requestId: "dec-1",
      participantId: "cand-1",
      decision: "approved",
      expectedVersion: 1,
      now: "2026-12-18T09:05:00Z",
    });
    if (!first.ok) throw new Error("expected first approval");
    expect(first.value.status).toBe("pending_approval");
    expect(first.value.version).toBe(2);

    const retry = applyRescheduleDecision(first.value, {
      requestId: "dec-1",
      participantId: "cand-1",
      decision: "approved",
      expectedVersion: 1,
      now: "2026-12-18T09:05:00Z",
    });
    expect(retry).toMatchObject({ ok: true, replayed: true });

    const second = applyRescheduleDecision(first.value, {
      requestId: "dec-2",
      participantId: "i1",
      decision: "approved",
      expectedVersion: 2,
      now: "2026-12-18T09:10:00Z",
    });
    if (!second.ok) throw new Error("expected second approval");
    expect(second.value.status).toBe("approved");

    expect(
      applyRescheduleDecision(created.value, {
        requestId: "dec-3",
        participantId: "i1",
        decision: "rejected",
        expectedVersion: 1,
        now: "2026-12-18T09:10:00Z",
      }),
    ).toMatchObject({ ok: false, code: "REASON_REQUIRED" });

    const rejected = applyRescheduleDecision(created.value, {
      requestId: "dec-4",
      participantId: "i1",
      decision: "rejected",
      expectedVersion: 1,
      reason: "Not available",
      now: "2026-12-18T09:10:00Z",
    });
    if (!rejected.ok) throw new Error("expected rejected");
    expect(rejected.value.status).toBe("rejected");
  });

  it("confirms only approved conflict-free requests and dedupes retry notifications", () => {
    const created = createRescheduleRequest(input, policy, { now });
    if (!created.ok) throw new Error("expected created");
    const approved = applyRescheduleDecision(created.value, {
      requestId: "dec-1",
      participantId: "cand-1",
      decision: "approved",
      expectedVersion: 1,
      now: "2026-12-18T09:05:00Z",
    });
    if (!approved.ok) throw new Error("expected approved1");
    const fullyApproved = applyRescheduleDecision(approved.value, {
      requestId: "dec-2",
      participantId: "i1",
      decision: "approved",
      expectedVersion: 2,
      now: "2026-12-18T09:10:00Z",
    });
    if (!fullyApproved.ok) throw new Error("expected approved2");

    expect(
      confirmReschedule(created.value, {
        requestId: "conf-x",
        actor: coordinator,
        expectedVersion: 1,
        now: "2026-12-18T09:15:00Z",
        accessVersion: 5,
      }),
    ).toMatchObject({ ok: false, code: "APPROVAL_PENDING" });

    const busy: InterviewSlot = {
      startsAt: "2026-12-23T10:30:00Z",
      endsAt: "2026-12-23T11:30:00Z",
      participantIds: ["i1"],
    };
    expect(
      confirmReschedule(fullyApproved.value, {
        requestId: "conf-x",
        actor: coordinator,
        expectedVersion: 3,
        now: "2026-12-18T09:15:00Z",
        accessVersion: 5,
        existingSlots: [busy],
      }),
    ).toMatchObject({ ok: false, code: "SLOT_CONFLICT" });

    const confirmed = confirmReschedule(fullyApproved.value, {
      requestId: "conf-1",
      actor: coordinator,
      expectedVersion: 3,
      now: "2026-12-18T09:15:00Z",
      accessVersion: 5,
    });
    if (!confirmed.ok) throw new Error("expected confirmed");
    expect(confirmed.value.request.status).toBe("completed");
    expect(confirmed.value.request.version).toBe(4);
    expect(confirmed.value.accessVersion).toBe(6);
    expect(confirmed.value.calendarEventId).toBe("int-1:calendar");
    expect(confirmed.value.notifications.map((n) => n.dedupeKey)).toEqual([
      "res-1:2026-12-23T10:00:00Z:4:cand-1",
      "res-1:2026-12-23T10:00:00Z:4:i1",
    ]);

    const retry = confirmReschedule(confirmed.value.request, {
      requestId: "conf-1",
      actor: coordinator,
      expectedVersion: 3,
      now: "2026-12-18T09:15:00Z",
      accessVersion: 5,
    });
    expect(retry).toMatchObject({ ok: true, replayed: true });
    if (!retry.ok) return;
    expect(retry.value.notifications.map((n) => n.dedupeKey)).toEqual(
      confirmed.value.notifications.map((n) => n.dedupeKey),
    );
  });

  it("cancels only active requests with a reason and records history", () => {
    const created = createRescheduleRequest(input, policy, { now });
    if (!created.ok) throw new Error("expected created");
    expect(
      cancelRescheduleRequest(created.value, {
        requestId: "cancel-x",
        actor: { id: "outsider", tenantId: "t1", roles: ["student"] },
        expectedVersion: 1,
        reason: "Nope",
        now,
      }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });
    const cancelled = cancelRescheduleRequest(created.value, {
      requestId: "cancel-1",
      actor: { ...candidate, id: "cand-1" },
      expectedVersion: 1,
      reason: "Resolved directly",
      now: "2026-12-18T09:20:00Z",
    });
    if (!cancelled.ok) throw new Error("expected cancel");
    expect(cancelled.value).toMatchObject({ status: "cancelled", version: 2 });
    expect(cancelled.value.history?.[0]).toMatchObject({
      actorId: "cand-1",
      action: "cancel-reschedule",
      reason: "Resolved directly",
      version: 2,
    });
  });
});
