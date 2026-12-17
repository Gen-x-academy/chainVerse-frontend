// Career marketplace safety helpers (CAREER-101..104).
export type ReportCategory = "harassment" | "scam" | "discrimination" | "impersonation" | "other";
export type Severity = "low" | "medium" | "high" | "critical";

/** CAREER-101: links shown in the safety center. */
export const SAFETY_CENTER_LINKS = [
  { label: "Report an employer or recruiter", href: "/career/safety/report" },
  { label: "How we review reports", href: "/career/safety/process" },
  { label: "Avoiding job scams", href: "/career/safety/scams" },
] as const;

export interface AbuseReport {
  reporterId: string;
  subjectId: string;
  category: ReportCategory;
  details: string;
}

/** CAREER-102: validate an employer or recruiter abuse report. */
export function validateReport(report: AbuseReport): string | null {
  if (report.reporterId === report.subjectId) return "SELF_REPORT";
  if (report.details.trim().length < 10) return "DETAILS_TOO_SHORT";
  return null;
}

/** CAREER-103: triage severity for the safeguarding queue. */
export function triageSeverity(report: AbuseReport, priorReports: number): Severity {
  if (report.category === "harassment" || report.category === "discrimination") {
    return priorReports > 0 ? "critical" : "high";
  }
  if (report.category === "scam" || report.category === "impersonation") return "high";
  return priorReports > 2 ? "medium" : "low";
}

/** CAREER-104: protective measure applied for a given severity. */
export function protectiveMeasure(severity: Severity): "none" | "warn" | "limit" | "suspend" {
  const map = { low: "none", medium: "warn", high: "limit", critical: "suspend" } as const;
  return map[severity];
}
