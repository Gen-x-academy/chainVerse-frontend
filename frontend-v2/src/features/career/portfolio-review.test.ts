import { describe, expect, it } from "vitest";
import {
  canAccessPortfolioReviewItem,
  canReadPortfolioReview,
  cancelPortfolioReviewRequest,
  createPortfolioReviewRequest,
  portfolioReviewStatus,
  resolvePortfolioReviewRequest,
  submitPortfolioReviewFeedback,
  type CreatePortfolioReviewInput,
  type PortfolioReviewActor,
  type PortfolioReviewFeedbackInput,
} from "./portfolio-review";

const now = new Date("2026-12-18T12:00:00.000Z");
const candidate: PortfolioReviewActor = { id: "candidate-1", role: "candidate" };
const reviewer: PortfolioReviewActor = {
  id: "coach-1",
  role: "career-coach",
  approved: true,
};

const requestInput: CreatePortfolioReviewInput = {
  id: "review-1",
  candidateId: candidate.id,
  reviewer: { id: reviewer.id, role: "career-coach", approved: true },
  requestedItemIds: ["project-1", "project-2"],
  prompt: "Please review the clarity and impact of these projects.",
  deadline: "2026-12-25T12:00:00.000Z",
};

const feedback: PortfolioReviewFeedbackInput = {
  overallComment: "Strong work; focus the opening summaries.",
  items: ["project-1", "project-2"].map((itemId) => ({
    itemId,
    criteria: {
      clarity: { rating: 4 as const, comment: "Clear explanation." },
      impact: { rating: 3 as const, comment: "Add measurable outcomes." },
      presentation: { rating: 5 as const, comment: "Easy to follow." },
    },
  })),
};

function makeRequest() {
  const result = createPortfolioReviewRequest(requestInput, now);
  if (!result.ok) throw new Error(result.message);
  return result.value;
}

describe("portfolio review requests (CAREER-070)", () => {
  it("requires an approved coach or mentor, a distinct scope, and a future deadline", () => {
    expect(
      createPortfolioReviewRequest(
        { ...requestInput, reviewer: { ...requestInput.reviewer, approved: false } },
        now,
      ),
    ).toMatchObject({ ok: false, error: "REVIEWER_NOT_APPROVED" });
    expect(
      createPortfolioReviewRequest(
        { ...requestInput, requestedItemIds: ["project-1", "project-1"] },
        now,
      ),
    ).toMatchObject({ ok: false, error: "INVALID_SCOPE" });
    expect(
      createPortfolioReviewRequest(
        { ...requestInput, deadline: now.toISOString() },
        now,
      ),
    ).toMatchObject({ ok: false, error: "INVALID_DEADLINE" });
  });

  it("limits reviewer visibility to assigned, approved reviewers and scoped items", () => {
    const request = makeRequest();
    expect(canReadPortfolioReview(request, reviewer, now)).toBe(true);
    expect(canAccessPortfolioReviewItem(request, reviewer, "project-1", now)).toBe(true);
    expect(canAccessPortfolioReviewItem(request, reviewer, "private-item", now)).toBe(false);
    expect(
      canReadPortfolioReview(request, { ...reviewer, id: "coach-2" }, now),
    ).toBe(false);
    expect(
      canReadPortfolioReview(request, { ...reviewer, approved: false }, now),
    ).toBe(false);
  });

  it("requires complete structured comments for each scoped item before submission", () => {
    const request = makeRequest();
    expect(
      submitPortfolioReviewFeedback(
        request,
        { ...reviewer, id: "coach-2" },
        feedback,
        now,
      ),
    ).toMatchObject({ ok: false, error: "FORBIDDEN" });
    expect(
      submitPortfolioReviewFeedback(
        request,
        reviewer,
        { ...feedback, items: feedback.items.slice(0, 1) },
        now,
      ),
    ).toMatchObject({ ok: false, error: "INVALID_FEEDBACK" });
    const submitted = submitPortfolioReviewFeedback(request, reviewer, feedback, now);
    expect(submitted).toMatchObject({
      ok: true,
      value: { status: "submitted", version: 2 },
    });
  });

  it("closes reviewer access at the deadline and expires open requests", () => {
    const request = makeRequest();
    const afterDeadline = new Date("2026-12-26T12:00:00.000Z");
    expect(portfolioReviewStatus(request, afterDeadline)).toBe("expired");
    expect(canReadPortfolioReview(request, reviewer, afterDeadline)).toBe(false);
    expect(
      submitPortfolioReviewFeedback(request, reviewer, feedback, afterDeadline),
    ).toMatchObject({ ok: false, error: "DEADLINE_PASSED" });
    expect(cancelPortfolioReviewRequest(request, candidate, afterDeadline)).toMatchObject({
      ok: false,
      error: "INVALID_STATUS",
    });
  });

  it("lets only the candidate resolve submitted feedback or cancel an open request", () => {
    const request = makeRequest();
    const submitted = submitPortfolioReviewFeedback(request, reviewer, feedback, now);
    if (!submitted.ok) throw new Error(submitted.message);
    expect(
      resolvePortfolioReviewRequest(submitted.value, reviewer, "", now),
    ).toMatchObject({ ok: false, error: "FORBIDDEN" });
    expect(
      resolvePortfolioReviewRequest(submitted.value, candidate, "Reviewed.", now),
    ).toMatchObject({
      ok: true,
      value: { status: "resolved", version: 3, resolution: { note: "Reviewed." } },
    });
    expect(cancelPortfolioReviewRequest(request, candidate, now)).toMatchObject({
      ok: true,
      value: { status: "cancelled", version: 2 },
    });
  });
});
