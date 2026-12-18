import type { CareerRecord } from "../shared/workflow";

export const RESUME_TEMPLATES = ["classic", "modern", "compact"] as const;
export type ResumeTemplate = (typeof RESUME_TEMPLATES)[number];

export const RESUME_EXPORT_FORMATS = ["pdf", "docx", "txt"] as const;
export type ResumeExportFormat = (typeof RESUME_EXPORT_FORMATS)[number];

export interface ResumeProfileSource {
  id: string;
  kind: "profile" | "experience" | "education" | "skill" | "credential" | "project";
  label: string;
  verifiedAt: string;
  content: string;
}

export interface ResumeProfileSources {
  items: ResumeProfileSource[];
}

export interface ResumePreview {
  name: string;
  headline: string;
  summary: string;
  experience: readonly { title: string; organization: string; period: string; details: string }[];
  education: readonly { degree: string; institution: string; period: string }[];
  skills: readonly string[];
  credentials: readonly string[];
}

export interface ResumeRecord extends CareerRecord {
  targetRole: string;
  template: ResumeTemplate;
  sourceIds: string[];
  preview: ResumePreview;
  createdAt: string;
  updatedAt: string;
}

export interface ResumePage {
  items: ResumeRecord[];
  nextCursor?: string | null;
}

export interface ResumeGenerationRequest {
  targetRole: string;
  template: ResumeTemplate;
  sourceIds: string[];
}

export type ResumeVersionRequest = ResumeGenerationRequest;

export interface ResumeExportRequest {
  format: ResumeExportFormat;
}

export interface ResumeExport {
  downloadUrl: string;
  fileName: string;
  format: ResumeExportFormat;
}
