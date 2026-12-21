# CAREER-133 — Record Referee Consent and Attestations

Frontend implementation for GitHub issue #1761 in `frontend-v2`.

- Directory: `src/features/career/references/attestations/`
- Route: `/career/reference-attestations` (`app/(main)/career/reference-attestations/page.tsx`)
- Shared primitives: `src/features/career/shared/career-guards.ts`, `CareerUiPrimitives.tsx`, `api.ts`

## API & Backend Handoffs

- `GET /career/me` returns `{ id, tenantId, roles }`.
- `GET /career/reference-requests?tenantId&refereeId` lists assigned requests.
- `GET /career/reference-attestations?tenantId&issuerId` lists issued attestations.
- `POST /career/reference-attestations` records acceptance with `Idempotency-Key` and `If-Match` (request version).
- `POST /career/reference-attestations/{requestId}/decline` records decline.
- `POST /career/reference-attestations/{id}/revoke` revokes an accepted attestation.

Backend and contract repositories must verify the issuer is the assigned verified referee, bind issuer, subject reference, claim set, purpose, request version, issue time, expiry, reuse policy, and revocation, and deduplicate retries.

## Lifecycle States

`accepted` → `revoked` | `expired`; `declined` is terminal for the request version.

- The accepted attestation binds the exact request version and all signed fields.
- Signed intents are domain-separated with `chainverse.career.reference_attestation.v1`.
- Only the assigned verified referee may accept, decline, or revoke.
- Reuse and expiry policy are chosen by the referee and cannot exceed the request expiry.

## Stable Errors

`STALE_VERSION`, `INVALID_TRANSITION`, `CONFLICT`, `FORBIDDEN`, `OFFLINE`, `VALIDATION_ERROR`.

## Privacy & Retention Boundaries

- Referee narratives/notes, candidate identity evidence, contact details, dispute evidence, and private payment information never enter public logs, analytics, events, or ledgers.
- The private relationship narrative is not included in signed intent fields or analytics payloads.
- `emitCareerAnalytics()` allows only `event`, `opaqueId`, `tenantScope`, `category`, `outcome`, and numeric `count`.
- Retain signed attestations per career retention policy; revoke access on request and purge narratives on retention expiry.

## Accessibility & Responsiveness

- Semantic landmarks, fieldsets, labeled selects, `aria-invalid`/`aria-describedby` on errors.
- Dialogs use `AccessibleDialog` (`aria-modal="true"`, Escape to close, focus restoration).
- Status updates use `aria-live="polite"`; errors use `role="alert"`.
- Responsive layouts at mobile, tablet, and desktop breakpoints.

## Integrations, Migrations, Rollout & Rollback

- Reuses existing Career session/query, workflow error, consent preview, shared state, and analytics primitives. No database migrations are introduced here.
- Deploy behind the existing career feature flag; validate exact-version signing and conflict recovery in staging, then roll out to referees.
- Roll back by disabling the feature flag or reverting the PR; signed attestations remain intact.

## Corresponding CAREER-133 Work

- Backend: attestation persistence, signature verification over canonical fields, revocation, expiry, idempotency, authorization.
- Credentials/contracts: bind attestation reference to credential/export primitives without exposing private narrative.
- Notifications: consent outcome notifications with safe payloads.
