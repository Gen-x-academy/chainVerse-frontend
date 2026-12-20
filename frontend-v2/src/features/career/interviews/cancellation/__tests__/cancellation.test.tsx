import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  CareerWorkflowError,
  setCareerAnalyticsSink,
} from "@/src/features/career/shared/career-guards";
import { CancellationView } from "../CancellationView";
import type { CancellationApiClient } from "../api/cancellation";
import {
  FIXTURE_CANCELLATION_LIST,
  FIXTURE_COORDINATOR,
  FIXTURE_SCHEDULED_INTERVIEW,
} from "../fixtures";

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function makeMockApi(overrides?: Partial<CancellationApiClient>): CancellationApiClient {
  return {
    listCancellations: vi.fn().mockResolvedValue(FIXTURE_CANCELLATION_LIST),
    getCancellation: vi.fn().mockResolvedValue(FIXTURE_SCHEDULED_INTERVIEW),
    recordCancellation: vi.fn().mockResolvedValue({
      ...FIXTURE_SCHEDULED_INTERVIEW,
      status: "cancelled_by_employer",
      version: 2,
    }),
    recordNoShow: vi.fn().mockResolvedValue({
      ...FIXTURE_SCHEDULED_INTERVIEW,
      status: "no_show_candidate",
      version: 2,
    }),
    evaluateRescheduleEligibility: vi.fn().mockResolvedValue(FIXTURE_SCHEDULED_INTERVIEW),
    escalateIncident: vi.fn().mockResolvedValue({
      ...FIXTURE_SCHEDULED_INTERVIEW,
      status: "escalated",
      version: 2,
    }),
    sendFairCandidateNotice: vi.fn().mockResolvedValue({
      sentAt: "2026-12-19T10:00:00Z",
      record: FIXTURE_SCHEDULED_INTERVIEW,
      preview: {
        interviewId: FIXTURE_SCHEDULED_INTERVIEW.interviewId,
        tenantId: FIXTURE_SCHEDULED_INTERVIEW.tenantId,
        templateId: "fair-notice-scheduled-v1",
        subject: "Update",
        body: "Neutral message",
        tone: "neutral_non_punitive",
        rescheduleLinkIncluded: true,
        generatedAt: "2026-12-19T10:00:00Z",
      },
    }),
    ...overrides,
  };
}

describe("CAREER-081 CancellationView", () => {
  it("denies access by default when actor is unauthorized", () => {
    renderWithQuery(
      <CancellationView actorOverride={{ id: "u1", tenantId: "tenant-acme", roles: ["moderator"] }} />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/not authorized/i);
  });

  it("renders cancellation records and fair candidate communication preview", async () => {
    const user = userEvent.setup();
    const api = makeMockApi();
    renderWithQuery(
      <CancellationView
        api={api}
        actorOverride={FIXTURE_COORDINATOR}
        initialRecords={FIXTURE_CANCELLATION_LIST}
      />,
    );

    expect(screen.getByText(/Interview int-081-scheduled/i)).toBeInTheDocument();
    expect(screen.getByText(/evd-private-001/i)).toBeInTheDocument();

    const previewButtons = screen.getAllByRole("button", { name: /preview fair notice/i });
    await user.click(previewButtons[0]);

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveTextContent(/neutral, non-punitive/i);

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("prevents duplicate submits and sends idempotencyKey + expectedVersion", async () => {
    const user = userEvent.setup();
    const analyticsEvents: unknown[] = [];
    setCareerAnalyticsSink((e) => analyticsEvents.push(e));
    const api = makeMockApi();

    renderWithQuery(
      <CancellationView
        api={api}
        actorOverride={FIXTURE_COORDINATOR}
        initialRecords={[FIXTURE_SCHEDULED_INTERVIEW]}
      />,
    );

    await user.click(screen.getByRole("button", { name: /record cancellation/i }));
    await user.type(screen.getByLabelText(/reason note/i), "Interviewer conflict occurred.");
    await user.click(screen.getByRole("button", { name: /confirm cancellation/i }));

    await waitFor(() => expect(api.recordCancellation).toHaveBeenCalledTimes(1));
    expect(api.recordCancellation).toHaveBeenCalledWith(
      expect.objectContaining({
        interviewId: "int-081-scheduled",
        expectedVersion: 1,
        idempotencyKey: expect.any(String),
        actorId: FIXTURE_COORDINATOR.id,
      }),
      "scheduled",
    );
    expect(JSON.stringify(analyticsEvents)).not.toContain("Interviewer conflict occurred.");
    setCareerAnalyticsSink(null);
  });

  it("surfaces stale-version conflict state with refresh prompt on 409", async () => {
    const user = userEvent.setup();
    const api = makeMockApi({
      recordCancellation: vi
        .fn()
        .mockRejectedValue(
          new CareerWorkflowError(
            "STALE_VERSION",
            "Interview was updated by another coordinator.",
            { status: 409, currentVersion: 5 },
          ),
        ),
    });

    renderWithQuery(
      <CancellationView
        api={api}
        actorOverride={FIXTURE_COORDINATOR}
        initialRecords={[FIXTURE_SCHEDULED_INTERVIEW]}
      />,
    );

    await user.click(screen.getByRole("button", { name: /record cancellation/i }));
    await user.type(screen.getByLabelText(/reason note/i), "Rescheduling needed.");
    await user.click(screen.getByRole("button", { name: /confirm cancellation/i }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/conflict detected/i),
    );
    expect(screen.getByRole("button", { name: /refresh latest version/i })).toBeInTheDocument();
  });
});
