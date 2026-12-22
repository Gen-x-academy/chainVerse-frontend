import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReferralRewardsView } from "../ReferralRewardsView";
import type { ReferralRewardsApiClient } from "../api/referralRewards";
import {
  FIXTURE_CONDITIONS_PENDING_REWARD,
  FIXTURE_FINANCE_135,
  FIXTURE_FROZEN_REWARD,
  FIXTURE_PENDING_REWARD,
  FIXTURE_RESERVED_REWARD,
  FIXTURE_STUDENT_135,
  FIXTURE_UNDERFUNDED_REWARD,
} from "../fixtures";
import {
  applyRewardAction,
  computeRewardBreakdown,
  getRewardActionBlockReason,
  roundHalfUpDiv,
} from "../types";

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function makeMockApi(overrides?: Partial<ReferralRewardsApiClient>): ReferralRewardsApiClient {
  return {
    listRewardObligations: vi.fn().mockResolvedValue([FIXTURE_PENDING_REWARD]),
    settleRewardAction: vi.fn().mockResolvedValue({
      ...FIXTURE_RESERVED_REWARD,
      version: 2,
    }),
    ...overrides,
  };
}

describe("CAREER-135 referral reward settlement", () => {
  it("rounds deterministically and caps payout by funded value", () => {
    expect(roundHalfUpDiv(975000, 10000)).toBe(98);
    expect(roundHalfUpDiv(100000 * 250, 10000)).toBe(2500);
    const breakdown = computeRewardBreakdown(FIXTURE_PENDING_REWARD);
    expect(breakdown.grossMinor).toBe(100000);
    expect(breakdown.feeMinor).toBe(2500);
    expect(breakdown.netMinor).toBe(97500);
    expect(breakdown.payableMinor).toBe(97500);
    expect(breakdown.capApplied).toBe(false);

    const underfunded = computeRewardBreakdown(FIXTURE_UNDERFUNDED_REWARD);
    expect(underfunded.payableMinor).toBe(50000);
    expect(underfunded.capApplied).toBe(true);
    expect(underfunded.solvent).toBe(false);
  });

  it("blocks actions during eligible disputes, unmet conditions, open challenge windows, and unauthorized roles", () => {
    expect(
      getRewardActionBlockReason(FIXTURE_FROZEN_REWARD, "release", FIXTURE_FINANCE_135, "2026-12-20T00:00:00Z"),
    ).toBe("DISPUTE_FROZEN");
    expect(
      getRewardActionBlockReason(
        FIXTURE_CONDITIONS_PENDING_REWARD,
        "reserve",
        FIXTURE_FINANCE_135,
        "2026-12-20T00:00:00Z",
      ),
    ).toBe("CONDITIONS_NOT_MET");
    expect(
      getRewardActionBlockReason(
        { ...FIXTURE_RESERVED_REWARD, challengeWindowEndsAt: "2099-01-01T00:00:00Z" },
        "release",
        FIXTURE_FINANCE_135,
        "2026-12-20T00:00:00Z",
      ),
    ).toBe("CHALLENGE_WINDOW_OPEN");
    expect(
      getRewardActionBlockReason(FIXTURE_PENDING_REWARD, "reserve", FIXTURE_STUDENT_135, "2026-12-20T00:00:00Z"),
    ).toBe("FORBIDDEN");
  });

  it("settles exactly once with replay-safe idempotency and solvency", () => {
    const now = "2026-12-20T00:00:00Z";
    const reserveResult = applyRewardAction(FIXTURE_PENDING_REWARD, "reserve", {
      requestId: "req-reserve-1",
      actor: FIXTURE_FINANCE_135,
      expectedVersion: 1,
      timestamp: now,
    });
    expect(reserveResult.ok).toBe(true);
    if (!reserveResult.ok) return;
    expect(reserveResult.record.status).toBe("reserved");
    expect(reserveResult.record.reservedMinor).toBe(97500);

    const replay = applyRewardAction(reserveResult.record, "reserve", {
      requestId: "req-reserve-1",
      actor: FIXTURE_FINANCE_135,
      expectedVersion: 2,
      timestamp: now,
    });
    expect(replay).toMatchObject({ ok: true, replayed: true });

    const releaseResult = applyRewardAction(reserveResult.record, "release", {
      requestId: "req-release-1",
      actor: FIXTURE_FINANCE_135,
      expectedVersion: 2,
      timestamp: now,
    });
    expect(releaseResult.ok).toBe(true);
    if (!releaseResult.ok) return;
    expect(releaseResult.record.status).toBe("released");
    expect(releaseResult.record.releasedMinor).toBe(97500);
    expect(releaseResult.record.reservedMinor).toBe(0);

    const secondRelease = applyRewardAction(releaseResult.record, "release", {
      requestId: "req-release-2",
      actor: FIXTURE_FINANCE_135,
      expectedVersion: 3,
      timestamp: now,
    });
    expect(secondRelease).toMatchObject({ ok: false, code: "INVALID_TRANSITION" });

    const stale = applyRewardAction(FIXTURE_RESERVED_REWARD, "release", {
      requestId: "req-release-3",
      actor: FIXTURE_FINANCE_135,
      expectedVersion: 1,
      timestamp: now,
    });
    expect(stale).toMatchObject({ ok: false, code: "STALE_VERSION" });

    const frozen = applyRewardAction(FIXTURE_FROZEN_REWARD, "release", {
      requestId: "req-release-4",
      actor: FIXTURE_FINANCE_135,
      expectedVersion: 3,
      timestamp: now,
    });
    expect(frozen).toMatchObject({ ok: false, code: "DISPUTE_FROZEN" });
  });

  it("denies unauthorized roles and renders blocked state plus release flow", async () => {
    const { unmount } = renderWithQuery(
      <ReferralRewardsView api={makeMockApi()} actorOverride={FIXTURE_STUDENT_135} />,
    );
    expect(
      screen.getByText(/Only finance or administrator roles/i),
    ).toBeInTheDocument();
    unmount();

    const api = makeMockApi({
      listRewardObligations: vi.fn().mockResolvedValue([FIXTURE_FROZEN_REWARD]),
    });
    renderWithQuery(
      <ReferralRewardsView
        api={api}
        actorOverride={FIXTURE_FINANCE_135}
        initialRecords={[FIXTURE_FROZEN_REWARD]}
        now={() => "2026-12-20T00:00:00Z"}
      />,
    );
    expect(screen.getByRole("button", { name: /release reward/i })).toBeDisabled();
    expect(
      screen.getAllByText(/Settlement is frozen while an eligible dispute is open/i).length,
    ).toBeGreaterThan(0);
  });

  it("shows the breakdown and confirms a reserve settlement", async () => {
    const user = userEvent.setup();
    const api = makeMockApi();
    renderWithQuery(
      <ReferralRewardsView
        api={api}
        actorOverride={FIXTURE_FINANCE_135}
        initialRecords={[FIXTURE_PENDING_REWARD]}
        now={() => "2026-12-20T00:00:00Z"}
      />,
    );
    await user.click(screen.getByRole("button", { name: /reserve reward/i }));
    expect(screen.getByRole("dialog")).toHaveTextContent(/Fee/i);
    expect(screen.getByRole("dialog")).toHaveTextContent(/2500/);
    await user.click(screen.getByRole("button", { name: /confirm reserve/i }));
    await waitFor(() => expect(api.settleRewardAction).toHaveBeenCalledTimes(1));
    expect(api.settleRewardAction).toHaveBeenCalledWith(
      FIXTURE_PENDING_REWARD.id,
      "tenant-acme",
      "reserve",
      expect.objectContaining({ expectedVersion: 1 }),
    );
  });
});
