import { describe, expect, it } from "vitest";
import {
  currentParticipants,
  hasActiveInterviewAccess,
  isCurrentParticipant,
  validateAccessRequest,
  type CareerInterview,
  type InterviewAccessGrant,
} from "../interview-access";

const interview: CareerInterview = {
  id: "interview-1",
  tenantId: "tenant-1",
  version: 3,
  title: "Frontend interview",
  startsAt: "2026-12-20T10:00:00.000Z",
  endsAt: "2026-12-20T11:00:00.000Z",
  status: "scheduled",
  participants: [
    { userId: "candidate-1", displayName: "Candidate", role: "candidate", status: "current" },
    { userId: "former-1", displayName: "Former participant", role: "interviewer", status: "removed" },
  ],
};

const grant: InterviewAccessGrant = {
  id: "access-1",
  interviewId: interview.id,
  participantId: "candidate-1",
  instructions: "Join through the private meeting room.",
  expiresAt: "2026-12-20T11:00:00.000Z",
};

describe("interview access", () => {
  it("only identifies current participants and grants their unexpired interview access", () => {
    expect(currentParticipants(interview).map(({ userId }) => userId)).toEqual(["candidate-1"]);
    expect(isCurrentParticipant(interview, "former-1")).toBe(false);
    expect(hasActiveInterviewAccess(interview, "candidate-1", grant, Date.parse("2026-12-20T10:30:00Z"))).toBe(true);
    expect(hasActiveInterviewAccess(interview, "former-1", grant, Date.parse("2026-12-20T10:30:00Z"))).toBe(false);
    expect(
      hasActiveInterviewAccess(interview, "candidate-1", { ...grant, interviewId: "another-interview" }, Date.parse("2026-12-20T10:30:00Z")),
    ).toBe(false);
  });

  it("hides access after revocation, expiry, interview completion or cancellation", () => {
    const now = Date.parse("2026-12-20T10:30:00Z");
    expect(hasActiveInterviewAccess(interview, "candidate-1", { ...grant, revokedAt: "2026-12-20T10:20:00Z" }, now)).toBe(false);
    expect(hasActiveInterviewAccess(interview, "candidate-1", { ...grant, expiresAt: "2026-12-20T10:30:00Z" }, now)).toBe(false);
    expect(hasActiveInterviewAccess({ ...interview, status: "completed" }, "candidate-1", grant, now)).toBe(false);
    expect(hasActiveInterviewAccess({ ...interview, status: "cancelled" }, "candidate-1", grant, now)).toBe(false);
  });

  it("rejects issuing access to removed participants or beyond the interview end", () => {
    const now = Date.parse("2026-12-20T09:00:00Z");
    expect(
      validateAccessRequest(interview, "former-1", "Room 8", "2026-12-20T10:45:00Z", now),
    ).toContain("Choose a current interview participant.");
    expect(
      validateAccessRequest(interview, "candidate-1", "Room 8", "2026-12-20T11:01:00Z", now),
    ).toContain("Access must expire no later than the interview end time.");
  });
});
