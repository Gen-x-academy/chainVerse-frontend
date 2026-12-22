# CAREER-134 — Create Employer Referral Programs

Frontend implementation for GitHub issue #1762 in `frontend-v2`.

- Directory: `src/features/career/referrals/programs/`
- Route: `/career/referral-programs` (`app/(main)/career/referral-programs/page.tsx`)
- Shared primitives: `src/features/career/shared/career-guards.ts`, `CareerUiPrimitives.tsx`, `api.ts`

## API & Backend Handoffs

- `GET /career/me` returns `{ id, tenantId, roles }`.
- `GET /career/referral-programs?tenantId` lists programs and immutable versions.
- `POST /career/referral-programs` creates a draft program with `Idempotency-Key`.
- `PATCH /career/referral-programs/{id}` appends a new immutable version (`If-Match` expected version).
- `POST /career/referral-programs/{id}/publish` publishes the current version.

Backend and contract repositories must enforce employer authorization (`employer`/`administrator`), tenant isolation, immutable program and opportunity version binding, mandatory exclusions, and idempotent deduplication of events/attributions.

## Lifecycle States

`draft` → `published` → `archived`.

- Every edit appends a new immutable snapshot (`isImmutable: true`); prior versions are never edited.
- Each referral binds the immutable program version and eligible role opportunity version.
- Self-referrals, undisclosed conflicts, and duplicates (per duplicate handling rule) are rejected.
- Candidate consent is required and cannot be disabled; candidates control employer disclosure.
- Validation covers eligible roles, referrer rules, attribution window, duplicate handling, reward conditions, caps, exclusions, challenge window, and published terms.

## Stable Errors

`STALE_VERSION`, `INVALID_TRANSITION`, `CONFLICT`, `FORBIDDEN`, `OFFLINE`, `VALIDATION_ERROR`.

## Privacy & Retention Boundaries

- Referee narratives, candidate identity evidence, contact details, dispute evidence, and private payment information never enter public logs, analytics, events, or ledgers.
- `emitCareerAnalytics()` allows only `event`, `opaqueId`, `tenantScope`, `category`, `outcome`, and numeric `count`.
- Published terms and program configuration are the only public-facing artifacts; rewards expose asset/amount/fee rules only.

## Accessibility & Responsiveness

- Semantic landmarks, fieldsets, labeled controls, `aria-invalid`/`aria-describedby` on errors.
- Terms preview dialog uses `AccessibleDialog` (`aria-modal="true"`, Escape to close, focus restoration).
- Status updates use `aria-live="polite"`; errors and conflicts use `role="alert"`.
- Responsive layouts at mobile, tablet, and desktop breakpoints.

## Integrations, Migrations, Rollout & Rollback

- Reuses existing Career session/query, workflow error, shared state, and analytics primitives. No database migrations are introduced here.
- Deploy behind the existing career feature flag; validate program versioning and attribution checks in staging, then roll out to verified employers.
- Roll back by disabling the feature flag or reverting the PR; prior immutable versions remain intact.

## Corresponding CAREER-134 Work

- Backend: program persistence, immutable versioning, publish workflow, attribution evaluation, duplicate handling, conflict/self-referral rejection.
- Contracts/ledger: bind reward terms to program version without exposing candidate PII.
- Notifications: program publication and referral outcome notifications with safe payloads.
