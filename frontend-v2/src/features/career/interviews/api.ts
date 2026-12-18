import { apiClient } from "@/src/lib/api-client";
import type {
  CareerInterview,
  InterviewAccessGrant,
  IssueInterviewAccess,
} from "./interview-access";

export interface InterviewPage {
  items: CareerInterview[];
}

export const interviewAccessApi = {
  list: () =>
    apiClient.get<InterviewPage>("/career/interviews", {
      cache: "no-store",
    }),

  getMyAccess: (interviewId: string) =>
    apiClient.get<InterviewAccessGrant | null>(
      `/career/interviews/${encodeURIComponent(interviewId)}/access/me`,
      { cache: "no-store" },
    ),

  issue: (
    interview: CareerInterview,
    payload: IssueInterviewAccess,
    idempotencyKey: string,
  ) =>
    apiClient.post<InterviewAccessGrant>(
      `/career/interviews/${encodeURIComponent(interview.id)}/access`,
      payload,
      { idempotencyKey, expectedVersion: interview.version },
    ),

  revoke: (
    interview: CareerInterview,
    participantId: string,
    idempotencyKey: string,
  ) =>
    apiClient.post<InterviewAccessGrant>(
      `/career/interviews/${encodeURIComponent(interview.id)}/access/revoke`,
      { participantId },
      { idempotencyKey, expectedVersion: interview.version },
    ),
};
