export const PORTFOLIO_REVIEW_CRITERIA = [
  "clarity",
  "impact",
  "presentation",
] as const;

export type PortfolioReviewCriterion =
  (typeof PORTFOLIO_REVIEW_CRITERIA)[number];
export type PortfolioReviewerRole = "career-coach" | "mentor";
export type PortfolioReviewStatus =
  | "open"
  | "submitted"
  | "resolved"
  | "expired"
  | "cancelled";

export interface PortfolioReviewer {
  id: string;
  role: PortfolioReviewerRole;
  /** Must come from the trusted, server-verified reviewer directory. */
  approved: boolean;
}

export interface PortfolioReviewActor {
  id: string;
  role: "candidate" | PortfolioReviewerRole;
  /** Required for coach and mentor access; sourced from trusted reviewer data. */
  approved?: boolean;
}

export interface PortfolioReviewCriterionFeedback {
  rating: 1 | 2 | 3 | 4 | 5;
  comment: string;
}

export interface PortfolioReviewItemFeedback {
  itemId: string;
  criteria: Record<PortfolioReviewCriterion, PortfolioReviewCriterionFeedback>;
}

export interface PortfolioReviewFeedback {
  items: PortfolioReviewItemFeedback[];
  overallComment: string;
  submittedAt: string;
}

export interface PortfolioReviewResolution {
  note?: string;
  resolvedAt: string;
}

export interface PortfolioReviewRequest {
  id: string;
  candidateId: string;
  reviewerId: string;
  reviewerRole: PortfolioReviewerRole;
  requestedItemIds: string[];
  prompt: string;
  deadline: string;
  createdAt: string;
  status: PortfolioReviewStatus;
  version: number;
  feedback?: PortfolioReviewFeedback;
  resolution?: PortfolioReviewResolution;
}

export interface CreatePortfolioReviewInput {
  id: string;
  candidateId: string;
  reviewer: PortfolioReviewer;
  requestedItemIds: string[];
  prompt: string;
  deadline: string;
}

export type PortfolioReviewError =
  | "INVALID_REQUEST"
  | "REVIEWER_NOT_APPROVED"
  | "INVALID_SCOPE"
  | "INVALID_DEADLINE"
  | "FORBIDDEN"
  | "DEADLINE_PASSED"
  | "INVALID_STATUS"
  | "INVALID_FEEDBACK";

export type PortfolioReviewResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: PortfolioReviewError; message: string };

const fail = <T>(
  error: PortfolioReviewError,
  message: string,
): PortfolioReviewResult<T> => ({ ok: false, error, message });

const isValidTimestamp = (value: string): boolean =>
  Number.isFinite(Date.parse(value));

const nonEmpty = (value: string): string => value.trim();

/** Creates a request only for a trusted, approved coach or mentor. */
export function createPortfolioReviewRequest(
  input: CreatePortfolioReviewInput,
  now: Date,
): PortfolioReviewResult<PortfolioReviewRequest> {
  const id = nonEmpty(input.id);
  const candidateId = nonEmpty(input.candidateId);
  const reviewerId = nonEmpty(input.reviewer.id);
  const prompt = nonEmpty(input.prompt);
  const requestedItemIds = input.requestedItemIds.map(nonEmpty);

  if (!id || !candidateId || !reviewerId || !prompt) {
    return fail("INVALID_REQUEST", "Request, candidate, reviewer, and prompt are required.");
  }
  if (candidateId === reviewerId) {
    return fail("INVALID_REQUEST", "A candidate cannot review their own portfolio.");
  }
  if (!input.reviewer.approved) {
    return fail("REVIEWER_NOT_APPROVED", "Only approved coaches or mentors can be assigned.");
  }
  if (
    requestedItemIds.length === 0 ||
    requestedItemIds.some((itemId) => !itemId) ||
    new Set(requestedItemIds).size !== requestedItemIds.length
  ) {
    return fail("INVALID_SCOPE", "Choose one or more distinct portfolio items to share.");
  }
  const deadline = Date.parse(input.deadline);
  if (!Number.isFinite(deadline) || deadline <= now.getTime()) {
    return fail("INVALID_DEADLINE", "The deadline must be a valid future date.");
  }

  return {
    ok: true,
    value: {
      id,
      candidateId,
      reviewerId,
      reviewerRole: input.reviewer.role,
      requestedItemIds,
      prompt,
      deadline: new Date(deadline).toISOString(),
      createdAt: now.toISOString(),
      status: "open",
      version: 1,
    },
  };
}

/** An open request is expired at its deadline; submitted feedback remains resolvable. */
export function portfolioReviewStatus(
  request: PortfolioReviewRequest,
  now: Date,
): PortfolioReviewStatus {
  return request.status === "open" && Date.parse(request.deadline) <= now.getTime()
    ? "expired"
    : request.status;
}

/** Candidates own their requests; assigned approved reviewers see only active requests. */
export function canReadPortfolioReview(
  request: PortfolioReviewRequest,
  actor: PortfolioReviewActor,
  now: Date,
): boolean {
  if (actor.id === request.candidateId && actor.role === "candidate") return true;
  return (
    actor.id === request.reviewerId &&
    actor.role === request.reviewerRole &&
    actor.approved === true &&
    Date.parse(request.deadline) > now.getTime() &&
    (request.status === "open" || request.status === "submitted")
  );
}

/** Reviewers can access only requested items, before the deadline, while assigned. */
export function canAccessPortfolioReviewItem(
  request: PortfolioReviewRequest,
  actor: PortfolioReviewActor,
  itemId: string,
  now: Date,
): boolean {
  if (actor.id === request.candidateId && actor.role === "candidate") {
    return request.requestedItemIds.includes(itemId);
  }
  return (
    canReadPortfolioReview(request, actor, now) &&
    actor.id === request.reviewerId &&
    actor.role === request.reviewerRole &&
    request.requestedItemIds.includes(itemId)
  );
}

export type PortfolioReviewFeedbackInput = Omit<
  PortfolioReviewFeedback,
  "submittedAt"
>;

function isValidFeedback(
  feedback: PortfolioReviewFeedbackInput,
  requestedItemIds: readonly string[],
): boolean {
  if (!nonEmpty(feedback.overallComment) || !Array.isArray(feedback.items)) {
    return false;
  }
  if (
    feedback.items.length !== requestedItemIds.length ||
    new Set(feedback.items.map((item) => item.itemId)).size !== feedback.items.length ||
    !requestedItemIds.every((itemId) =>
      feedback.items.some((item) => item.itemId === itemId),
    )
  ) {
    return false;
  }

  return feedback.items.every((item) =>
    PORTFOLIO_REVIEW_CRITERIA.every((criterion) => {
      const entry = item.criteria?.[criterion];
      return (
        entry !== undefined &&
        Number.isInteger(entry.rating) &&
        entry.rating >= 1 &&
        entry.rating <= 5 &&
        nonEmpty(entry.comment) !== ""
      );
    }),
  );
}

/** Submits one complete, item-scoped rubric from the assigned approved reviewer. */
export function submitPortfolioReviewFeedback(
  request: PortfolioReviewRequest,
  actor: PortfolioReviewActor,
  feedback: PortfolioReviewFeedbackInput,
  now: Date,
): PortfolioReviewResult<PortfolioReviewRequest> {
  if (
    actor.id !== request.reviewerId ||
    actor.role !== request.reviewerRole ||
    actor.approved !== true
  ) {
    return fail("FORBIDDEN", "Only the assigned approved reviewer can submit feedback.");
  }
  if (request.status !== "open") {
    return fail("INVALID_STATUS", "Feedback can only be submitted to an open request.");
  }
  if (Date.parse(request.deadline) <= now.getTime()) {
    return fail("DEADLINE_PASSED", "The review deadline has passed.");
  }
  if (!isValidFeedback(feedback, request.requestedItemIds)) {
    return fail(
      "INVALID_FEEDBACK",
      "Provide a comment and all three ratings for every requested portfolio item.",
    );
  }

  return {
    ok: true,
    value: {
      ...request,
      status: "submitted",
      version: request.version + 1,
      feedback: {
        items: feedback.items.map((item) => ({
          itemId: item.itemId,
          criteria: {
            clarity: { ...item.criteria.clarity, comment: nonEmpty(item.criteria.clarity.comment) },
            impact: { ...item.criteria.impact, comment: nonEmpty(item.criteria.impact.comment) },
            presentation: {
              ...item.criteria.presentation,
              comment: nonEmpty(item.criteria.presentation.comment),
            },
          },
        })),
        overallComment: nonEmpty(feedback.overallComment),
        submittedAt: now.toISOString(),
      },
    },
  };
}

/** Only the candidate who requested feedback may resolve it. */
export function resolvePortfolioReviewRequest(
  request: PortfolioReviewRequest,
  actor: PortfolioReviewActor,
  note: string,
  now: Date,
): PortfolioReviewResult<PortfolioReviewRequest> {
  if (actor.id !== request.candidateId || actor.role !== "candidate") {
    return fail("FORBIDDEN", "Only the requesting candidate can resolve this review.");
  }
  if (request.status !== "submitted" || !request.feedback) {
    return fail("INVALID_STATUS", "Only a submitted review can be resolved.");
  }

  const resolutionNote = nonEmpty(note);
  return {
    ok: true,
    value: {
      ...request,
      status: "resolved",
      version: request.version + 1,
      resolution: {
        ...(resolutionNote ? { note: resolutionNote } : {}),
        resolvedAt: now.toISOString(),
      },
    },
  };
}

/** Candidates may cancel an open request; submitted feedback cannot be withdrawn. */
export function cancelPortfolioReviewRequest(
  request: PortfolioReviewRequest,
  actor: PortfolioReviewActor,
  now: Date,
): PortfolioReviewResult<PortfolioReviewRequest> {
  if (actor.id !== request.candidateId || actor.role !== "candidate") {
    return fail("FORBIDDEN", "Only the requesting candidate can cancel this review.");
  }
  if (portfolioReviewStatus(request, now) !== "open") {
    return fail("INVALID_STATUS", "Only an open request can be cancelled.");
  }
  return {
    ok: true,
    value: { ...request, status: "cancelled", version: request.version + 1 },
  };
}
