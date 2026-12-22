# CAREER-132 — Create Professional Reference Requests

Frontend implementation for GitHub issue #1760 in `frontend-v2`.

- Directory: `src/features/career/references/requests/`
- Route: `/career/reference-requests` (`app/(main)/career/reference-requests/page.tsx`)
- Shared primitives: `src/features/career/shared/career-guards.ts`, `CareerUiPrimitives.tsx`, `api.ts`

## API & Backend Handoffs

- `GET /career/me` returns `{ id, tenantId, roles }`.
- `GET /career/reference-requests?tenantId` lists requests.
- `POST /career/reference-requests` creates a request with `Idempotency-Key`.
- `POST /career/reference-requests/{id}/revoke` revokes with `Idempotency-Key` and `If-Match` (expected version).

Backend and contract repositories must enforce the same deny-by-default rules: only candidate roles (`student`, `alumni`) who own the request can create or revoke, strict tenant isolation applies, duplicates are rejected, and attestations/events/notifications are deduplicated by idempotency key.

## Lifecycle States

`pending_consent` → `consented` | `declined` | `expired` | `revoked` | `blocked`.

- Expired, duplicate, self-referee, blocked, or unauthorized requests cannot proceed.
- Only the owning candidate can initiate or revoke a request.
- Consent preview shows the exact disclosure purpose, claims, visibility, expiry, and reminders before the referee answers.

## Stable Errors

`STALE_VERSION`, `INVALID_TRANSITION`, `CONFLICT`, `FORBIDDEN`, `OFFLINE`, `VALIDATION_ERROR`.

## Privacy & Retention Boundaries

- Never emitted to analytics, logs, events, or ledgers: referee narratives, candidate identity evidence, contact details, dispute evidence, private payment information.
- `emitCareerAnalytics()` allows only `event`, `opaqueId`, `tenantScope`, `category`, `outcome`, and numeric `count`.
- Contact details stay in the authorized form/request record only and are omitted from analytics and telemetry.

## Accessibility & Responsiveness

- Semantic landmarks, fieldsets, labeled controls, `aria-invalid`/`aria-describedby` on field errors.
- Status updates use `role="status"` / `aria-live="polite"`; form errors use `role="alert"`.
- Responsive layouts at mobile, tablet, and desktop breakpoints; keyboard-accessible native controls.

## Integrations, Migrations, Rollout & Rollback

- Reuses existing Career session/query, workflow error, consent preview, shared state, and analytics primitives. No database migrations are introduced here.
- Deploy behind the existing career feature flag; validate API contracts in staging, then roll out to internal candidates.
- Roll back by disabling the feature flag or reverting the PR. No destructive migration is required.

## Corresponding CAREER-132 Work

- Backend: request persistence, duplicate detection, reminder scheduler, revocation, tenant/role authorization, idempotency.
- Contracts/events: safe event payloads with opaque IDs only.
- Notifications: channel delivery without leaking contact details into logs.
