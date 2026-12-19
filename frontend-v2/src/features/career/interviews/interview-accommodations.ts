import type { CareerScreenConfig, FormValues } from "../shared/CareerScreen";
import { createAccommodationRequest, interviewErrorMessage } from "@/lib/career/interviews";

const COORDINATOR_ROLES = ["recruiter", "hiring-manager", "administrator"] as const;
const CANDIDATE_ROLES = ["student", "alumni"] as const;

export const config: CareerScreenConfig = {
  resource: "interview-accommodations",
  title: "Interview accommodations",
  description: "Collect private candidate requests, coordinate confirmed adjustments and delete sensitive details on a fixed retention schedule.",
  viewRoles: [...CANDIDATE_ROLES, ...COORDINATOR_ROLES],
  createRoles: [...CANDIDATE_ROLES],
  createLabel: "Request accommodation",
  fields: [
    { name: "interviewId", label: "Interview id", type: "text", required: true },
    { name: "requestedAdjustments", label: "Requested adjustments (comma separated)", type: "tags", required: true },
    { name: "privateNote", label: "Private note (never shared or logged)", type: "textarea" },
  ],
  validate: (values, actor) => {
    const result = createAccommodationRequest({
      id: "draft-request",
      tenantId: actor.tenantId,
      interviewId: String(values.interviewId ?? ""),
      candidateId: actor.id,
      requestedAdjustments: Array.isArray(values.requestedAdjustments)
        ? values.requestedAdjustments
        : String(values.requestedAdjustments ?? "").split(","),
      privateNote: String(values.privateNote ?? ""),
      createdAt: new Date(0).toISOString(),
    });
    return result.ok ? [] : [interviewErrorMessage(result.code)];
  },
  actions: [
    {
      id: "begin-coordination",
      label: "Begin coordination",
      from: ["requested"],
      to: "coordinating",
      roles: COORDINATOR_ROLES,
      requiresReason: true,
    },
    {
      id: "confirm",
      label: "Confirm adjustments",
      from: ["coordinating"],
      to: "confirmed",
      roles: COORDINATOR_ROLES,
      requiresReason: true,
    },
    {
      id: "decline",
      label: "Decline request",
      from: ["requested", "coordinating"],
      to: "declined",
      roles: COORDINATOR_ROLES,
      requiresReason: true,
    },
    {
      id: "withdraw",
      label: "Withdraw request",
      from: ["requested", "coordinating"],
      to: "withdrawn",
      roles: CANDIDATE_ROLES,
      requiresReason: true,
      guard: (record, actor) =>
        record.candidateId === undefined || record.candidateId === actor.id
          ? null
          : "Only the candidate can withdraw this request.",
    },
    {
      id: "delete",
      label: "Delete details",
      from: ["confirmed", "declined", "withdrawn"],
      to: "deleted",
      roles: [...CANDIDATE_ROLES, "administrator"],
      requiresReason: true,
    },
  ],
  summary: (record) => {
    const adjustments = Array.isArray(record.confirmedAdjustments)
      ? record.confirmedAdjustments.join(", ")
      : Array.isArray(record.requestedAdjustments)
        ? record.requestedAdjustments.join(", ")
        : "";
    const lines = [
      `Interview ${String(record.interviewId ?? "")} accommodation`,
      `Adjustments: ${adjustments}`,
      record.state === "confirmed"
        ? "Confirmed adjustments are shared with the assigned interviewer."
        : "Request details remain private to the candidate and authorized coordinator.",
    ];
    if (record.deletionDueAt) lines.push(`Sensitive details deleted after: ${String(record.deletionDueAt)}`);
    return lines;
  },
  emptyText: "No accommodation requests have been submitted yet.",
};
