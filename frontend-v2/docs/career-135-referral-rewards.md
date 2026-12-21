# CAREER-135 — Settle Verified Referral Rewards

Frontend implementation for GitHub issue #1763 in `frontend-v2`.

- Directory: `src/features/career/referrals/rewards/`
- Route: `/career/referral-rewards` (`app/(main)/career/referral-rewards/page.tsx`)
- Shared primitives: `src/features/career/shared/career-guards.ts`, `CareerUiPrimitives.tsx`, `api.ts`

## API & Backend Handoffs

- `GET /career/me` returns `{ id, tenantId, roles }`.
- `GET /career/referral-rewards?tenantId` lists reward obligations with funding, conditions, challenge window, and dispute state.
- `POST /career/referral-rewards/{id}/reserve` reserves capped reward value.
- `POST /career/referral-rewards/{id}/release` releases value after the challenge window closes.
- `POST /career/referral-rewards/{id}/refund` returns reserved value to the funder.

All mutating calls send `Idempotency-Key` and `If-Match` (expected version). Backend and contract repositories must enforce finance/administrator roles, tenant isolation, exactly-once settlement, solvency, deterministic rounding, funded caps, dispute freezes, and replay deduplication.

## Lifecycle States

`pending` → `reserved` → `released`, with `refunded` and `frozen` paths.

- `reserve` requires verified placement and completed retention days.
- `release` also requires the challenge window to be closed.
- Eligible disputes freeze settlement; resolved disputes remain visible in the audit trail.
- Deterministic round-half-up integer math computes fees; payout is capped by available funded value.
- The pure reducer is replay-safe by request ID and cannot release or refund twice.
- Breakdown shows asset, gross amount, fee, net, payer, recipient, funded/available/reserved/released/refunded values, and cap application.

## Stable Errors

`STALE_VERSION`, `INVALID_TRANSITION`, `CONFLICT`, `FORBIDDEN`, `OFFLINE`, `VALIDATION_ERROR`, plus `CONDITIONS_NOT_MET`, `CHALLENGE_WINDOW_OPEN`, `DISPUTE_FROZEN`, and `INSUFFICIENT_FUNDS`.

## Privacy & Retention Boundaries

- Referee narratives, candidate identity evidence, contact details, dispute evidence, and private payment information never enter public logs, analytics, events, or ledgers.
- `emitCareerAnalytics()` allows only `event`, `opaqueId`, `tenantScope`, `category` (action), `outcome` (status), and numeric `count`.
- Settlement audit metadata is retained per finance policy; private payment details stay server-side.

## Accessibility & Responsiveness

- Semantic landmarks, labeled action buttons with block reasons, `aria-invalid` where applicable.
- Confirmation dialog uses `AccessibleDialog` (`aria-modal="true"`, Escape to close, focus restoration).
- Status updates use `aria-live="polite"`; errors, conflicts, and dispute freezes use `role="alert"`.
- Responsive layouts at mobile, tablet, and desktop breakpoints.

## Integrations, Migrations, Rollout & Rollback

- Reuses existing Career session/query, workflow error, shared state, and analytics primitives. No database migrations are introduced here.
- Deploy behind the existing career feature flag; validate idempotent settlement, conflict recovery, cap enforcement, and dispute freeze in staging, then roll out to finance/administrator roles.
- Roll back by disabling the feature flag or reverting the PR; settled records and audit history remain intact.

## Corresponding CAREER-135 Work

- Backend: funded reward accounts, idempotent reserve/release/refund ledger entries, dispute freeze/unfreeze, refund rules, deterministic rounding.
- Escrow/ledger: solvent transfers capped by funded value, exactly-once settlement, replay protection.
- Disputes/notifications: freeze on eligible dispute and notify outcome with safe payloads.
