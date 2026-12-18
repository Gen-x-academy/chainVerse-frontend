import type { CareerScreenConfig, FormValues } from "../shared/CareerScreen";
import { interviewErrorMessage, validateInterviewKit, type InterviewKit } from "@/lib/career/interviews";

function parseRubric(raw: string): InterviewKit["questions"][number]["rubric"] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const [id, label = id, weight = "1"] = line.split("|").map((part) => part.trim());
      return { id: id || `criterion-${index + 1}`, label, weight: Number(weight) };
    });
}

export function kitFromValues(values: FormValues): InterviewKit {
  const rubric = parseRubric(String(values.rubric ?? ""));
  const topics = Array.isArray(values.prohibitedTopics) ? values.prohibitedTopics : [];
  return {
    id: "draft-kit",
    tenantId: "draft-tenant",
    jobRole: String(values.jobRole ?? ""),
    version: 1,
    applicationVersion: 1,
    questions: [
      {
        id: "question-1",
        prompt: String(values.question ?? ""),
        competencyId: "competency-1",
        expectedMinutes: Number(values.timingMinutes ?? 0),
        guidance: String(values.guidance ?? ""),
        rubric,
      },
    ],
    competencies: [{ id: "competency-1", name: String(values.competency ?? "") }],
    prohibitedTopics: topics.map(String),
    assignedInterviewerIds: [],
  };
}

export const config: CareerScreenConfig = {
  resource: "interview-kits",
  title: "Interview kits",
  description: "Versioned job-related questions, competencies, rubrics, timing, guidance and prohibited-topic reminders.",
  viewRoles: ["interviewer", "recruiter", "hiring-manager", "employer", "administrator"],
  createRoles: ["recruiter", "hiring-manager", "administrator"],
  createLabel: "Create kit",
  fields: [
    { name: "jobRole", label: "Job role", type: "text", required: true },
    { name: "competency", label: "Competency", type: "text", required: true },
    { name: "question", label: "Question", type: "textarea", required: true },
    { name: "rubric", label: "Rubric (one per line: id|label|weight)", type: "textarea", required: true },
    { name: "timingMinutes", label: "Timing (minutes)", type: "number", required: true },
    { name: "guidance", label: "Interviewer guidance", type: "textarea", required: true },
    { name: "prohibitedTopics", label: "Prohibited topics (comma separated)", type: "tags", required: true },
  ],
  validate: (values) => {
    const problem = validateInterviewKit(kitFromValues(values));
    return problem ? [interviewErrorMessage(problem)] : [];
  },
  actions: [
    {
      id: "publish",
      label: "Publish",
      from: ["draft"],
      to: "published",
      roles: ["recruiter", "hiring-manager", "administrator"],
      requiresReason: true,
    },
    {
      id: "assign",
      label: "Assign to interviewers",
      from: ["published", "draft"],
      to: "assigned",
      roles: ["recruiter", "hiring-manager", "administrator"],
      requiresReason: true,
    },
  ],
  summary: (record) => {
    const topics = Array.isArray(record.prohibitedTopics) ? record.prohibitedTopics.join(", ") : String(record.prohibitedTopics ?? "");
    return [
      `${String(record.jobRole ?? "Interview")} kit v${String(record.version)}`,
      `Question: ${String(record.question ?? "")}`,
      `Competency: ${String(record.competency ?? "")}`,
      `Timing: ${String(record.timingMinutes ?? "")} minutes`,
      `Prohibited topics: ${topics}`,
    ];
  },
  emptyText: "No interview kits have been created yet.",
};
