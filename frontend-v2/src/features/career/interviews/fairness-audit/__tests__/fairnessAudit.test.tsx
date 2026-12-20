import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FairnessAuditView } from "../FairnessAuditView";
import { sanitizeFairnessReport } from "../api/fairnessAudit";
import {
  FIXTURE_ADMIN_AUDITOR,
  FIXTURE_CANDIDATE_DENIED,
  FIXTURE_FAIRNESS_REPORT,
  FIXTURE_HIRING_MANAGER_AUDITOR,
} from "../fixtures";

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("CAREER-082 FairnessAuditView", () => {
  it("denies access to unauthorized roles", () => {
    renderWithQuery(<FairnessAuditView actorOverride={FIXTURE_CANDIDATE_DENIED} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/does not have access/i);
  });

  it("renders accessible tables and suppresses small cohorts without exposing raw values", () => {
    const { container } = renderWithQuery(
      <FairnessAuditView
        actorOverride={FIXTURE_ADMIN_AUDITOR}
        initialReport={FIXTURE_FAIRNESS_REPORT}
      />,
    );

    expect(screen.getByText("Stage timing metrics")).toBeInTheDocument();
    expect(screen.getByText("Scoring variance by competency")).toBeInTheDocument();
    expect(screen.getByText("Outcome distribution")).toBeInTheDocument();

    const suppressedLabels = screen.getAllByText(/Suppressed \(cohort below threshold\)/i);
    expect(suppressedLabels.length).toBeGreaterThan(0);

    // Raw value for Legal small cohort variance (0.95) and advanceRate (67%) must never appear in DOM.
    expect(container.textContent).not.toContain("0.95");
    expect(container.textContent).not.toContain("67%");
  });

  it("restricts dimension filter options per role", () => {
    renderWithQuery(
      <FairnessAuditView
        actorOverride={FIXTURE_HIRING_MANAGER_AUDITOR}
        initialReport={FIXTURE_FAIRNESS_REPORT}
      />,
    );

    const select = screen.getByLabelText(/authorized dimension/i) as HTMLSelectElement;
    const optionValues = Array.from(select.options).map((o) => o.value);
    expect(optionValues).toEqual(["interview_stage", "panel_format"]);
    expect(optionValues).not.toContain("region");
    expect(optionValues).not.toContain("gender");
  });

  it("re-suppresses any cell below threshold defensively", () => {
    const leaky = {
      ...FIXTURE_FAIRNESS_REPORT,
      stageTimings: [
        {
          id: "leak-1",
          cohortLabel: "Tiny Cohort",
          stage: "Final",
          medianHours: { suppressed: false as const, cohortSize: 2, value: 99 },
          p90Hours: { suppressed: false as const, cohortSize: 2, value: 150 },
        },
      ],
    };
    const sanitized = sanitizeFairnessReport(leaky, 5);
    expect(sanitized.stageTimings[0].medianHours.suppressed).toBe(true);
    expect(sanitized.stageTimings[0].p90Hours.suppressed).toBe(true);
  });
});
