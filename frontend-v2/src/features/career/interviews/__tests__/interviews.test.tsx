import "@testing-library/jest-dom/vitest";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CareerScreen } from "../../shared/CareerScreen";
import { careerApi } from "../../shared/api";
import {
  config as kitsConfig,
  kitFromValues,
} from "../interview-kits";
import {
  config as feedbackConfig,
  feedbackInputFromValues,
  parseScores,
} from "../interview-feedback";
import { config as accommodationsConfig } from "../interview-accommodations";
import { config as reschedulingConfig, parseRescheduleValues } from "../interview-rescheduling";

function renderWithConfig(config: Parameters<typeof CareerScreen>[0]["config"]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <CareerScreen config={config} />
    </QueryClientProvider>,
  );
}

const actor = (roles: ("student" | "interviewer" | "recruiter")[]) => ({
  id: "u1",
  tenantId: "t1",
  roles,
});

beforeEach(() => vi.restoreAllMocks());
afterEach(cleanup);

describe("CAREER-077 interview kit config", () => {
  it("validates required kit fields and prohibited topics", () => {
    const valid = kitFromValues({
      jobRole: "Frontend Engineer",
      competency: "Technical depth",
      question: "Explain rendering trade-offs.",
      rubric: "r1|Depth|1",
      timingMinutes: 30,
      guidance: "Probe accessibility awareness.",
      prohibitedTopics: ["Age", "Health"],
    });
    expect(valid.questions[0].prompt).toBe("Explain rendering trade-offs.");
    expect(
      kitsConfig.validate?.(
        {
          jobRole: "Frontend Engineer",
          competency: "Technical depth",
          question: "Explain rendering trade-offs.",
          rubric: "r1|Depth|1",
          timingMinutes: 30,
          guidance: "Probe accessibility awareness.",
          prohibitedTopics: ["Age"],
        },
        actor(["recruiter"]),
      ),
    ).toEqual([]);
    const missingTopics = kitsConfig.validate?.(
      {
        jobRole: "Frontend Engineer",
        competency: "Technical depth",
        question: "Explain rendering trade-offs.",
        rubric: "r1|Depth|1",
        timingMinutes: 30,
        guidance: "Probe accessibility awareness.",
        prohibitedTopics: [],
      },
      actor(["recruiter"]),
    );
    expect(missingTopics).toContain("Add prohibited-topic reminders to the kit.");
  });

  it("hides the create form from interviewers and shows kit guidance", async () => {
    vi.spyOn(careerApi, "session").mockResolvedValue(actor(["interviewer"]));
    vi.spyOn(careerApi, "list").mockResolvedValue({
      items: [
        {
          id: "kit-1",
          tenantId: "t1",
          state: "assigned",
          version: 2,
          jobRole: "Frontend Engineer",
          question: "Explain rendering trade-offs.",
          competency: "Technical depth",
          timingMinutes: 30,
          prohibitedTopics: ["Age", "Health"],
        },
      ],
    });
    renderWithConfig(kitsConfig);
    expect(await screen.findByText("Frontend Engineer kit v2")).toBeInTheDocument();
    expect(screen.getByText("Prohibited topics: Age, Health")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create kit" })).not.toBeInTheDocument();
  });
});

describe("CAREER-078 interviewer feedback config", () => {
  it("validates scores, application version and conflict declarations", () => {
    expect(parseScores("r1|4|Clear evidence")).toEqual([
      { criterionId: "r1", score: 4, evidence: "Clear evidence" },
    ]);
    const base = {
      interviewId: "int-1",
      applicationId: "app-1",
      applicationVersion: 1,
      scores: "r1|4|Clear evidence",
      evidenceNotes: "Observed work",
      confidence: 4,
      recommendation: "hire",
      conflictOfInterest: false,
      conflictReason: "",
    };
    expect(feedbackConfig.validate?.(base, actor(["interviewer"]))).toEqual([]);
    expect(
      feedbackConfig.validate?.({ ...base, conflictOfInterest: true, conflictReason: "" }, actor(["interviewer"])),
    ).toContain("Give a reason for the conflict declaration.");
    expect(
      feedbackConfig.validate?.({ ...base, confidence: 9 }, actor(["interviewer"])),
    ).toContain("Confidence must be a whole number from 1 to 5.");
    expect(feedbackInputFromValues(base).scores[0].criterionId).toBe("r1");
  });

  it("renders feedback summaries without evidence notes or private payloads", async () => {
    vi.spyOn(careerApi, "session").mockResolvedValue(actor(["interviewer"]));
    vi.spyOn(careerApi, "list").mockResolvedValue({
      items: [
        {
          id: "fb-1",
          tenantId: "t1",
          state: "submitted",
          version: 1,
          interviewId: "int-1",
          applicationVersion: 3,
          recommendation: "hire",
          confidence: 4,
          conflictOfInterest: false,
          notes: "private interview notes",
        },
      ],
    });
    renderWithConfig(feedbackConfig);
    expect(await screen.findByText("Recommendation: hire")).toBeInTheDocument();
    expect(screen.getByText("Application v3 (immutable link)")).toBeInTheDocument();
    expect(screen.queryByText("private interview notes")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit feedback" })).toBeInTheDocument();
  });
});

describe("CAREER-079 accommodation config", () => {
  it("rejects empty adjustments and redacts private details from summaries", () => {
    const problems = accommodationsConfig.validate?.(
      { interviewId: "int-1", requestedAdjustments: [], privateNote: "secret" },
      actor(["student"]),
    );
    expect(problems).toContain("Provide at least one requested adjustment.");

    const summary = accommodationsConfig.summary({
      id: "acc-1",
      tenantId: "t1",
      state: "requested",
      version: 1,
      interviewId: "int-1",
      requestedAdjustments: ["Extra time"],
      privateNote: "private medical note",
      medicalDetails: "diagnosis",
    });
    expect(summary.join(" ")).not.toContain("private medical note");
    expect(summary.join(" ")).not.toContain("diagnosis");
    expect(summary).toContain("Adjustments: Extra time");
  });

  it("lets a candidate create a private request with accessible controls", async () => {
    vi.spyOn(careerApi, "session").mockResolvedValue(actor(["student"]));
    vi.spyOn(careerApi, "list").mockResolvedValue({ items: [] });
    renderWithConfig(accommodationsConfig);
    expect(await screen.findByText("No accommodation requests have been submitted yet.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Interview id/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Requested adjustments/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Request accommodation" })).toBeInTheDocument();
  });
});

describe("CAREER-080 rescheduling config", () => {
  it("validates reason, participants, slot ordering and notice", () => {
    const farFutureStart = new Date(Date.now() + 10 * 86_400_000).toISOString();
    const farFutureEnd = new Date(Date.now() + 10 * 86_400_000 + 3_600_000).toISOString();
    const original = new Date(Date.now() + 8 * 86_400_000).toISOString();
    const parsed = parseRescheduleValues({
      interviewId: "int-1",
      reason: "Conflict",
      originalStart: original,
      proposedStart: farFutureStart,
      proposedEnd: farFutureEnd,
      participantIds: ["cand-1", "i1"],
      minNoticeHours: 24,
    });
    expect(parsed.participantIds).toEqual(["cand-1", "i1"]);
    expect(reschedulingConfig.validate?.(
      {
        interviewId: "int-1",
        reason: "Conflict",
        originalStart: original,
        proposedStart: farFutureStart,
        proposedEnd: farFutureEnd,
        participantIds: ["cand-1"],
        minNoticeHours: 24,
      },
      actor(["student"]),
    )).toEqual([]);
    expect(
      reschedulingConfig.validate?.(
        {
          interviewId: "int-1",
          reason: "",
          originalStart: original,
          proposedStart: farFutureStart,
          proposedEnd: farFutureEnd,
          participantIds: [],
          minNoticeHours: 24,
        },
        actor(["student"]),
      ),
    ).toContain("Give a reason for rescheduling.");
  });

  it("shows retry-safe notification status and role-aware actions", async () => {
    vi.spyOn(careerApi, "session").mockResolvedValue(actor(["recruiter"]));
    vi.spyOn(careerApi, "list").mockResolvedValue({
      items: [
        {
          id: "res-1",
          tenantId: "t1",
          state: "approved",
          version: 3,
          interviewId: "int-1",
          proposedStart: "2026-12-23T10:00:00Z",
          proposedEnd: "2026-12-23T11:00:00Z",
          reason: "Medical appointment",
          participantIds: ["cand-1", "i1"],
          notificationKey: null,
        },
      ],
    });
    renderWithConfig(reschedulingConfig);
    expect(await screen.findByText("Interview int-1 reschedule")).toBeInTheDocument();
    expect(screen.getByText("Awaiting participant approval.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm reschedule" })).toBeInTheDocument();
  });
});
