import { apiClient } from "@/src/lib/api-client";
import type {
  PortfolioReviewFeedbackInput,
  PortfolioReviewRequest,
} from "./portfolio-review";

const REVIEW_REQUESTS_PATH = "/career/portfolio-review-requests";

export const portfolioReviewService = {
  list: () => apiClient.get<PortfolioReviewRequest[]>(REVIEW_REQUESTS_PATH),

  get: (requestId: string) =>
    apiClient.get<PortfolioReviewRequest>(
      `${REVIEW_REQUESTS_PATH}/${encodeURIComponent(requestId)}`,
    ),

  create: (
    payload: {
      candidateId: string;
      reviewerId: string;
      reviewerRole: "career-coach" | "mentor";
      requestedItemIds: string[];
      prompt: string;
      deadline: string;
    },
    idempotencyKey: string,
  ) =>
    apiClient.post<PortfolioReviewRequest>(
      REVIEW_REQUESTS_PATH,
      payload,
      { idempotencyKey },
    ),

  submitFeedback: (
    request: PortfolioReviewRequest,
    feedback: PortfolioReviewFeedbackInput,
    idempotencyKey: string,
  ) =>
    apiClient.post<PortfolioReviewRequest>(
      `${REVIEW_REQUESTS_PATH}/${encodeURIComponent(request.id)}/feedback`,
      { feedback },
      { idempotencyKey, expectedVersion: request.version },
    ),

  resolve: (
    request: PortfolioReviewRequest,
    note: string,
    idempotencyKey: string,
  ) =>
    apiClient.post<PortfolioReviewRequest>(
      `${REVIEW_REQUESTS_PATH}/${encodeURIComponent(request.id)}/resolve`,
      { note },
      { idempotencyKey, expectedVersion: request.version },
    ),

  cancel: (request: PortfolioReviewRequest, idempotencyKey: string) =>
    apiClient.post<PortfolioReviewRequest>(
      `${REVIEW_REQUESTS_PATH}/${encodeURIComponent(request.id)}/cancel`,
      {},
      { idempotencyKey, expectedVersion: request.version },
    ),
};
