import type { CareerScreenConfig, FormValues } from "../shared/CareerScreen";
import {
  INTERVIEW_RECOMMENDATIONS,
  interviewErrorMessage,
  validateInterviewFeedback,
  type InterviewFeedbackInput,
  type InterviewKit,
  type InterviewRecommendation,
  type InterviewRubricScore,
} from "@/lib/career/interviews";

export function parseScores(raw: string): InterviewRubricScore[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [criterionId = "", score = "", ...evidence] = line.split("|").map((part) => part.trim());
      return { criterionId, score: Number(score), evidence: evidence.join(" | ") };
    });
}

export function feedbackValidationKit(scores: readonly InterviewRubricScore[]): InterviewKit {
  return {
    id: "submitted-kit",
    tenantId: "submitted-tenant",
    jobRole: "Submitted role",
    version: 1,
    applicationVersion: 1,
    questions: [
      {
        id: "question-1",
        prompt: "Interview question",
        competencyId: "competency-1",
        expectedMinutes: 30,
        guidance: "Guidance",
        rubric: scores.map((score) => ({ id: score.criterionId, label: score.criterionId, weight: 1 })),
      },
    ],
    competencies: [{ id: "competency-1", name: "Competency" }],
    prohibitedTopics: ["Protected attributes"],
    assignedInterviewerIds: ["interviewer"],
  };
}

export function feedbackInputFromValues(values: FormValues): InterviewFeedbackInput {
  const scores = parseScores(String(values.scores ?? ""));
  return {
    interviewId: String(values.interviewId ?? ""),
    interviewerId: "interviewer",
    tenantId: "submitted-tenant",
    applicationId: String(values.applicationId ?? ""),
    applicationVersion: Number(values.applicationVersion ?? 0),
    kitId: "submitted-kit",
    kitVersion: 1,
    scores,
    confidence: Number(values.confidence ?? 0),
    recommendation: String(values.recommendation ?? "") as InterviewRecommendation,
    conflictDeclared: values.conflictOfInterest === true,
    conflictReason: String(values.conflictReason ?? ""),
    notes: String(values.evidenceNotes ?? ""),
  };
}

export const config: CareerScreenConfig = {
  resource: "interview-feedback",
  title: "Interviewer feedback",
  description: "Submit independent rubric scores, evidence-based notes, confidence and recommendations linked to an immutable application version.",
  viewRoles: ["interviewer", "hiring-manager", "administrator"],
  createRoles: ["interviewer"],
  createLabel: "Submit feedback",
  fields: [
    { name: "interviewId", label: "Interview id", type: "text", required: true },
    { name: "applicationId", label: "Application id", type: "text", required: true },
    { name: "applicationVersion", label: "Application version", type: "number", required: true },
    { name: "scores", label: "Scores (one per line: criterionId|score 1-5|evidence)", type: "textarea", required: true },
    { name: "evidenceNotes", label: "Evidence-based notes", type: "textarea", required: true },
    { name: "confidence", label: "Confidence (1-5)", type: "number", required: true },
    { name: "recommendation", label: "Recommendation", type: "select", options: INTERVIEW_RECOMMENDATIONS, required: true },
    { name: "conflictOfInterest", label: "I declare a conflict of interest", type: "checkbox" },
    { name: "conflictReason", label: "Conflict reason", type: "textarea" },
  ],
  validate: (values) => {
    const input = feedbackInputFromValues(values);
    const problems: string[] = [];
    if (!Number.isInteger(input.applicationVersion) || input.applicationVersion < 1) {
      problems.push("Application version must be a positive whole number.");
    }
    if (input.conflictDeclared) {
      if (!input.conflictReason?.trim()) problems.push("Give a reason for the conflict declaration.");
      return problems;
    }
    if (parseScores(String(values.scores ?? "")).length === 0) problems.push("Add at least one rubric score.");
    if (!String(values.evidenceNotes ?? "").trim()) problems.push("Evidence-based notes are required.");
    const problem = validateInterviewFeedback(
      { ...input, conflictDeclared: false },
      feedbackValidationKit(input.scores),
    );
    return problem && !problems.includes(interviewErrorMessage(problem))
      ? [...problems, interviewErrorMessage(problem)]
      : problems;
  },
  summary: (record) => [
    `Interview ${String(record.interviewId ?? "")} feedback`,
    `Application v${String(record.applicationVersion ?? "")} (immutable link)`,
    `Recommendation: ${String(record.recommendation ?? "")}`,
    `Confidence: ${String(record.confidence ?? "")}/5`,
    record.conflictOfInterest ? `Conflict declared: ${String(record.conflictReason ?? "")}` : "No conflict declared",
  ],
  emptyText: "No interviewer feedback has been submitted yet.",
};
