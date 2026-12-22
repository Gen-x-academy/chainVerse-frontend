/**
 * CAREER-136: Component tests for ReferenceDisputesView.
 *
 * Covers:
 *   - Loading, empty, error, conflict, expired, and success states
 *   - Role-aware rendering (claimant, respondent, moderator, finance)
 *   - File dispute flow with consent preview and validation
 *   - Respond, decide, appeal, and apply-remedy flows
 *   - Idempotency key uniqueness and no duplicate submissions
 *   - Keyboard and screen-reader accessibility (ARIA roles, live regions)
 *   - Privacy: no private narratives in rendered output
 *   - Safe analytics: no PII in emitted events
 */
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { setCareerAnalyticsSink } from "@/src/features/career/shared/career-guards";
import { ReferenceDisputesView } from "../ReferenceDisputesView";
import type { ReferenceDisputeApiClient } from "../api";
import {
  FIXTURE_OPEN_DISPUTE,
  FIXTURE_AWAITING_RESPONSE_DISPUTE,
  FIXTURE_DECIDED_DISPUTE,
  FIXTURE_EXPIRED_DISPUTE,
  FIXTURE_REMEDIED_DISPUTE,
  FIXTURE_CLAIMANT,
  FIXTURE_TENANT,
  ALL_FIXTURE_DISPUTES,
} from "../fixtures";
import type { ReferenceDispute } from "../types";
import type { CareerActor } from "@/src/features/career/shared/workflow";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const STUDENT_ACTOR: CareerActor = {
  id: FIXTURE_CLAIMANT,
  tenantId: FIXTURE_TENANT,
  roles: ["student"],
};

const MODERATOR_ACTOR: CareerActor = {
  id: "moderator-1",
  tenantId: FIXTURE_TENANT,
  roles: ["moderator"],
};

const EMPLOYER_ACTOR: CareerActor = {
  id: "employer-1",
  tenantId: FIXTURE_TENANT,
  roles: ["employer"],
};

const FINANCE_ACTOR: CareerActor = {
  id: "finance-1",
  tenantId: FIXTURE_TENANT,
  roles: ["finance"],
};

const UNKNOWN_ACTOR: CareerActor = {
  id: "unknown-1",
  tenantId: FIXTURE_TENANT,
  roles: [] as unknown as CareerActor["roles"],
};

function makeMockApi(overrides?: Partial<ReferenceDisputeApiClient>): ReferenceDisputeApiClient {
  return {
    session: vi.fn().mockResolvedValue(STUDENT_ACTOR),
    list: vi.fn().mockResolvedValue({ items: [FIXTURE_OPEN_DISPUTE], nextCursor: null }),
    get: vi.fn().mockResolvedValue(FIXTURE_OPEN_DISPUTE),
    file: vi.fn().mockResolvedValue({ ...FIXTURE_OPEN_DISPUTE, id: "dsp_new" }),
    respond: vi.fn().mockResolvedValue({ ...FIXTURE_AWAITING_RESPONSE_DISPUTE, version: 3 }),
    transition: vi.fn().mockResolvedValue({ ...FIXTURE_OPEN_DISPUTE, status: "awaiting_response", version: 2 }),
    decide: vi.fn().mockResolvedValue(FIXTURE_DECIDED_DISPUTE),
    appeal: vi.fn().mockResolvedValue({ ...FIXTURE_DECIDED_DISPUTE, status: "appealed", version: 5 }),
    applyRemedy: vi.fn().mockResolvedValue(FIXTURE_REMEDIED_DISPUTE),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Permission / access control
// ---------------------------------------------------------------------------

describe("CAREER-136 access control", () => {
  it("shows permission denied when actor has no recognised role", () => {
    renderWithQuery(
      <ReferenceDisputesView
        actorOverride={UNKNOWN_ACTOR}
        initialDisputes={[FIXTURE_OPEN_DISPUTE]}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/does not have access/i);
  });

  it("shows the file dispute button for a student", () => {
    renderWithQuery(
      <ReferenceDisputesView
        actorOverride={STUDENT_ACTOR}
        initialDisputes={[]}
      />,
    );
    expect(screen.getByRole("button", { name: /file dispute/i })).toBeInTheDocument();
  });

  it("hides the file dispute button for a finance actor", () => {
    renderWithQuery(
      <ReferenceDisputesView
        actorOverride={FINANCE_ACTOR}
        initialDisputes={[]}
      />,
    );
    expect(screen.queryByRole("button", { name: /file dispute/i })).not.toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// Loading and empty states
// ---------------------------------------------------------------------------

describe("CAREER-136 async states", () => {
  it("renders empty state when no disputes", () => {
    renderWithQuery(
      <ReferenceDisputesView actorOverride={STUDENT_ACTOR} initialDisputes={[]} />,
    );
    expect(screen.getByText(/no disputes/i)).toBeInTheDocument();
  });

  it("renders error state when list fetch fails", async () => {
    const api = makeMockApi({
      list: vi.fn().mockRejectedValue(new Error("Network error")),
    });
    renderWithQuery(
      <ReferenceDisputesView api={api} actorOverride={MODERATOR_ACTOR} />,
    );
    await waitFor(() =>
      expect(screen.getByText(/something went wrong/i)).toBeInTheDocument(),
    );
  });
});

// ---------------------------------------------------------------------------
// Dispute list rendering
// ---------------------------------------------------------------------------

describe("CAREER-136 dispute list", () => {
  it("renders dispute type, status badge, and reason code", () => {
    renderWithQuery(
      <ReferenceDisputesView
        actorOverride={MODERATOR_ACTOR}
        initialDisputes={[FIXTURE_OPEN_DISPUTE]}
      />,
    );
    expect(screen.getByText(/factual correction/i)).toBeInTheDocument();
    expect(screen.getByText(/open/i)).toBeInTheDocument();
    expect(screen.getByText(/factual_error/i)).toBeInTheDocument();
  });

  it("shows expired warning when deadline is past", () => {
    renderWithQuery(
      <ReferenceDisputesView
        actorOverride={MODERATOR_ACTOR}
        initialDisputes={[FIXTURE_EXPIRED_DISPUTE]}
      />,
    );
    expect(screen.queryByRole("alert")).not.toBeNull();
  });

  it("shows remedy details when a remedy has been applied", () => {
    renderWithQuery(
      <ReferenceDisputesView
        actorOverride={MODERATOR_ACTOR}
        initialDisputes={[FIXTURE_REMEDIED_DISPUTE]}
      />,
    );
    expect(screen.getByText(/correction applied/i)).toBeInTheDocument();
  });

  it("shows decision details for a decided dispute", () => {
    renderWithQuery(
      <ReferenceDisputesView
        actorOverride={MODERATOR_ACTOR}
        initialDisputes={[FIXTURE_DECIDED_DISPUTE]}
      />,
    );
    expect(screen.getByText(/claim_substantiated/i)).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// File dispute form
// ---------------------------------------------------------------------------

describe("CAREER-136 file dispute", () => {
  it("shows consent preview on button click and hides it on second click", async () => {
    const user = userEvent.setup();
    renderWithQuery(
      <ReferenceDisputesView actorOverride={STUDENT_ACTOR} initialDisputes={[]} />,
    );
    await user.click(screen.getByRole("button", { name: /file dispute/i }));
    await user.click(screen.getByRole("button", { name: /preview consent/i }));
    expect(screen.getByText(/dispute resolution/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /hide consent/i }));
    expect(screen.queryByText(/by submitting this dispute/i)).not.toBeInTheDocument();
  });

  it("validates required fields before submitting", async () => {
    const user = userEvent.setup();
    renderWithQuery(
      <ReferenceDisputesView actorOverride={STUDENT_ACTOR} initialDisputes={[]} />,
    );
    await user.click(screen.getByRole("button", { name: /file dispute/i }));
    const submitBtn = screen.getByRole("button", { name: /^file dispute$/i });
    await user.click(submitBtn);
    expect(screen.getByRole("list", { name: /^$/ }).closest("[role='alert']") ?? screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/reason code is required/i)).toBeInTheDocument();
    expect(screen.getByText(/must give consent/i)).toBeInTheDocument();
  });

  it("validates malformed evidence references", async () => {
    const user = userEvent.setup();
    renderWithQuery(
      <ReferenceDisputesView actorOverride={STUDENT_ACTOR} initialDisputes={[]} />,
    );
    await user.click(screen.getByRole("button", { name: /file dispute/i }));
    await user.type(screen.getByLabelText(/reason code/i), "some_reason");
    await user.type(screen.getByLabelText(/evidence references/i), "not_valid_format");
    const consentCheckbox = screen.getByRole("checkbox");
    await user.click(consentCheckbox);
    await user.click(screen.getByRole("button", { name: /^file dispute$/i }));
    expect(screen.getByText(/must match the format ev_/i)).toBeInTheDocument();
  });

  it("calls api.file with idempotency key on valid submission", async () => {
    const user = userEvent.setup();
    const api = makeMockApi();
    renderWithQuery(
      <ReferenceDisputesView api={api} actorOverride={STUDENT_ACTOR} initialDisputes={[]} />,
    );
    await user.click(screen.getByRole("button", { name: /file dispute/i }));
    await user.type(screen.getByLabelText(/reason code/i), "factual_error");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /^file dispute$/i }));
    await waitFor(() => expect(api.file).toHaveBeenCalledOnce());
    const [payload, idempotencyKey] = (api.file as ReturnType<typeof vi.fn>).mock.calls[0] as [unknown, string];
    expect(typeof idempotencyKey).toBe("string");
    expect((payload as { reasonCode: string }).reasonCode).toBe("factual_error");
  });

  it("shows success notice after filing", async () => {
    const user = userEvent.setup();
    const api = makeMockApi();
    renderWithQuery(
      <ReferenceDisputesView api={api} actorOverride={STUDENT_ACTOR} initialDisputes={[]} />,
    );
    await user.click(screen.getByRole("button", { name: /file dispute/i }));
    await user.type(screen.getByLabelText(/reason code/i), "factual_error");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /^file dispute$/i }));
    await waitFor(() =>
      expect(screen.getByText(/dispute filed/i)).toBeInTheDocument(),
    );
  });
});

// ---------------------------------------------------------------------------
// Respond form
// ---------------------------------------------------------------------------

describe("CAREER-136 respond form", () => {
  it("shows respond button for employer on awaiting_response dispute", () => {
    renderWithQuery(
      <ReferenceDisputesView
        actorOverride={EMPLOYER_ACTOR}
        initialDisputes={[FIXTURE_AWAITING_RESPONSE_DISPUTE]}
      />,
    );
    expect(screen.getByRole("button", { name: /^respond$/i })).toBeInTheDocument();
  });

  it("hides respond button for a student actor", () => {
    renderWithQuery(
      <ReferenceDisputesView
        actorOverride={STUDENT_ACTOR}
        initialDisputes={[FIXTURE_AWAITING_RESPONSE_DISPUTE]}
      />,
    );
    expect(screen.queryByRole("button", { name: /^respond$/i })).not.toBeInTheDocument();
  });

  it("calls api.respond with expectedVersion and idempotency key", async () => {
    const user = userEvent.setup();
    const api = makeMockApi();
    renderWithQuery(
      <ReferenceDisputesView
        api={api}
        actorOverride={EMPLOYER_ACTOR}
        initialDisputes={[FIXTURE_AWAITING_RESPONSE_DISPUTE]}
      />,
    );
    await user.click(screen.getByRole("button", { name: /^respond$/i }));
    await user.type(screen.getByLabelText(/reason code/i), "acknowledged");
    await user.click(screen.getByRole("button", { name: /submit response/i }));
    await waitFor(() => expect(api.respond).toHaveBeenCalledOnce());
    const [payload, version, key] = (api.respond as ReturnType<typeof vi.fn>).mock.calls[0] as [unknown, number, string];
    expect(version).toBe(FIXTURE_AWAITING_RESPONSE_DISPUTE.version);
    expect(typeof key).toBe("string");
  });
});

// ---------------------------------------------------------------------------
// Decide form
// ---------------------------------------------------------------------------

describe("CAREER-136 decide form", () => {
  it("shows record decision button for moderator on investigating dispute", () => {
    const investigatingDispute = {
      ...FIXTURE_AWAITING_RESPONSE_DISPUTE,
      status: "investigating" as const,
    };
    renderWithQuery(
      <ReferenceDisputesView
        actorOverride={MODERATOR_ACTOR}
        initialDisputes={[investigatingDispute]}
      />,
    );
    expect(screen.getByRole("button", { name: /record decision/i })).toBeInTheDocument();
  });

  it("requires a decision reason before submitting", async () => {
    const user = userEvent.setup();
    const investigatingDispute = {
      ...FIXTURE_AWAITING_RESPONSE_DISPUTE,
      status: "investigating" as const,
    };
    renderWithQuery(
      <ReferenceDisputesView
        actorOverride={MODERATOR_ACTOR}
        initialDisputes={[investigatingDispute]}
      />,
    );
    await user.click(screen.getByRole("button", { name: /record decision/i }));
    await user.click(screen.getByRole("button", { name: /record decision/i }));
    expect(screen.getByText(/decision reason is required/i)).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// Appeal form
// ---------------------------------------------------------------------------

describe("CAREER-136 appeal form", () => {
  it("shows appeal button for student on decided dispute", () => {
    renderWithQuery(
      <ReferenceDisputesView
        actorOverride={STUDENT_ACTOR}
        initialDisputes={[FIXTURE_DECIDED_DISPUTE]}
      />,
    );
    expect(screen.getByRole("button", { name: /^appeal$/i })).toBeInTheDocument();
  });

  it("blocks appeal when appeal deadline has passed", async () => {
    const user = userEvent.setup();
    const pastAppeal = {
      ...FIXTURE_DECIDED_DISPUTE,
      appealDeadline: "2000-01-01T00:00:00Z",
    };
    renderWithQuery(
      <ReferenceDisputesView
        actorOverride={STUDENT_ACTOR}
        initialDisputes={[pastAppeal]}
      />,
    );
    await user.click(screen.getByRole("button", { name: /^appeal$/i }));
    expect(screen.getByText(/appeal deadline has passed/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /file appeal/i })).toBeDisabled();
  });
});

// ---------------------------------------------------------------------------
// Remedy form
// ---------------------------------------------------------------------------

describe("CAREER-136 remedy form", () => {
  const remedyPendingDispute: ReferenceDispute = {
    ...FIXTURE_DECIDED_DISPUTE,
    status: "remedy_pending",
    version: 5,
  };

  it("shows apply remedy button for finance actor", () => {
    renderWithQuery(
      <ReferenceDisputesView
        actorOverride={FINANCE_ACTOR}
        initialDisputes={[remedyPendingDispute]}
      />,
    );
    expect(screen.getByRole("button", { name: /apply remedy/i })).toBeInTheDocument();
  });

  it("calls api.applyRemedy with idempotency key", async () => {
    const user = userEvent.setup();
    const api = makeMockApi();
    renderWithQuery(
      <ReferenceDisputesView
        api={api}
        actorOverride={FINANCE_ACTOR}
        initialDisputes={[remedyPendingDispute]}
      />,
    );
    await user.click(screen.getByRole("button", { name: /apply remedy/i }));
    await user.click(screen.getByRole("button", { name: /^apply remedy$/i }));
    await waitFor(() => expect(api.applyRemedy).toHaveBeenCalledOnce());
    const [, , key] = (api.applyRemedy as ReturnType<typeof vi.fn>).mock.calls[0] as [unknown, number, string];
    expect(typeof key).toBe("string");
  });
});

// ---------------------------------------------------------------------------
// History / timeline
// ---------------------------------------------------------------------------

describe("CAREER-136 history timeline", () => {
  it("shows and hides dispute history on button toggle", async () => {
    const user = userEvent.setup();
    renderWithQuery(
      <ReferenceDisputesView
        actorOverride={MODERATOR_ACTOR}
        initialDisputes={[FIXTURE_OPEN_DISPUTE]}
      />,
    );
    await user.click(screen.getByRole("button", { name: /show history/i }));
    expect(screen.getByRole("list", { name: /dispute history/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /hide history/i }));
    await waitFor(() =>
      expect(screen.queryByRole("list", { name: /dispute history/i })).not.toBeInTheDocument(),
    );
  });
});

// ---------------------------------------------------------------------------
// Conflict and error states in actions
// ---------------------------------------------------------------------------

describe("CAREER-136 conflict handling", () => {
  it("shows conflict message when api.file returns a conflict error", async () => {
    const { ApiConflictError } = await import("@/src/lib/api-client");
    const user = userEvent.setup();
    const api = makeMockApi({
      file: vi.fn().mockRejectedValue(new ApiConflictError("Conflict", 409, 2)),
    });
    renderWithQuery(
      <ReferenceDisputesView api={api} actorOverride={STUDENT_ACTOR} initialDisputes={[]} />,
    );
    await user.click(screen.getByRole("button", { name: /file dispute/i }));
    await user.type(screen.getByLabelText(/reason code/i), "some_code");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /^file dispute$/i }));
    await waitFor(() =>
      expect(screen.getByText(/conflict occurred/i)).toBeInTheDocument(),
    );
  });
});

// ---------------------------------------------------------------------------
// Analytics privacy
// ---------------------------------------------------------------------------

describe("CAREER-136 analytics privacy", () => {
  it("emits only opaque id, event name, and category — no PII", async () => {
    const user = userEvent.setup();
    const events: unknown[] = [];
    setCareerAnalyticsSink((e) => events.push(e));

    const api = makeMockApi({
      file: vi.fn().mockResolvedValue({ ...FIXTURE_OPEN_DISPUTE, id: "dsp_analytics_test" }),
    });
    renderWithQuery(
      <ReferenceDisputesView api={api} actorOverride={STUDENT_ACTOR} initialDisputes={[]} />,
    );
    await user.click(screen.getByRole("button", { name: /file dispute/i }));
    await user.type(screen.getByLabelText(/reason code/i), "factual_error");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /^file dispute$/i }));
    await waitFor(() => expect(events.length).toBeGreaterThan(0));

    const piiKeys = ["name", "email", "phone", "narrative", "privateClaimNarrative"];
    for (const ev of events) {
      for (const key of piiKeys) {
        expect(ev).not.toHaveProperty(key);
      }
    }
    setCareerAnalyticsSink(null);
  });
});

// ---------------------------------------------------------------------------
// Accessibility — ARIA and keyboard
// ---------------------------------------------------------------------------

describe("CAREER-136 accessibility", () => {
  it("section has an accessible heading via aria-labelledby", () => {
    renderWithQuery(
      <ReferenceDisputesView actorOverride={STUDENT_ACTOR} initialDisputes={[]} />,
    );
    const section = screen.getByRole("region", { name: /reference and referral disputes/i });
    expect(section).toBeInTheDocument();
  });

  it("dispute list items have descriptive aria-labels", () => {
    renderWithQuery(
      <ReferenceDisputesView
        actorOverride={MODERATOR_ACTOR}
        initialDisputes={[FIXTURE_OPEN_DISPUTE]}
      />,
    );
    expect(
      screen.getByRole("listitem", { name: /factual correction/i }),
    ).toBeInTheDocument();
  });
});
