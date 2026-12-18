import { apiClient } from "@/src/lib/api-client";
import { careerApi, describeError, isConflict } from "../shared/api";
import type {
  ResumeExport,
  ResumeExportRequest,
  ResumeGenerationRequest,
  ResumePage,
  ResumeProfileSources,
  ResumeRecord,
  ResumeVersionRequest,
} from "./types";

export const resumeApi = {
  session: careerApi.session,
  profileSources: () =>
    apiClient.get<ResumeProfileSources>("/career/resume-profile-data"),
  list: () => apiClient.get<ResumePage>("/career/resumes"),
  generate: (payload: ResumeGenerationRequest, idempotencyKey: string) =>
    apiClient.post<ResumeRecord>("/career/resumes", payload, { idempotencyKey }),
  createVersion: (
    resumeId: string,
    payload: ResumeVersionRequest,
    expectedVersion: number,
    idempotencyKey: string,
  ) =>
    apiClient.post<ResumeRecord>(
      `/career/resumes/${encodeURIComponent(resumeId)}/versions`,
      payload,
      { idempotencyKey, expectedVersion },
    ),
  export: (
    resumeId: string,
    payload: ResumeExportRequest,
    expectedVersion: number,
    idempotencyKey: string,
  ) =>
    apiClient.post<ResumeExport>(
      `/career/resumes/${encodeURIComponent(resumeId)}/export`,
      payload,
      { idempotencyKey, expectedVersion },
    ),
};

export { describeError, isConflict };
