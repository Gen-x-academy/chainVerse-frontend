# Career Interviews & Offers (CAREER-081 to CAREER-084)

This document describes the frontend implementation of GitHub issues `#1691`–`#1694` in `frontend-v2`.

| Issue | Feature | Directory | Route |
|---|---|---|---|
| #1691 (CAREER-081) | Interview Cancellation & No-Shows | `src/features/career/interviews/cancellation/` | `/career/interview-cancellation` |
| #1692 (CAREER-082) | Audit Interview Fairness & Consistency | `src/features/career/interviews/fairness-audit/` | `/career/interview-fairness-audit` |
| #1693 (CAREER-083) | Create Employment Offer Drafts | `src/features/career/offers/drafts/` | `/career/offer-drafts` |
| #1694 (CAREER-084) | Version & Approve Offer Terms | `src/features/career/offers/approvals/` | `/career/offer-approvals` |

Shared concurrency, idempotency, privacy-safe analytics, and accessible UI helpers live in:
- `src/features/career/shared/career-guards.ts`
- `src/features/career/shared/CareerUiPrimitives.tsx`

## API & Backend Dependencies (Cross-Repo Handoffs)

These screens depend on tenant-scoped career endpoints (not part of this repository) that accept `Idempotency-Key` and `If-Match` (version) headers:

- `GET /career/me` — returns `{ id, tenantId, roles }` for deny-by-default UI guards.
- **CAREER-081:** `GET /career/interview-cancellations`, `GET|POST /career/interview-cancellations/{interviewId}/{cancel|no-show|reschedule-eligibility|escalate|send-notice}`.
- **CAREER-082:** `GET /career/interview-fairness-audit?tenantId&start&end&dimension&suppressionThreshold`.
- **CAREER-083:** `GET|POST /career/offer-drafts`, `GET|PATCH /career/offer-drafts/{id}`, `POST /career/offer-drafts/{id}/submit`.
- **CAREER-084:** `GET|POST /career/offer-approvals/{offerId}/versions`, `POST /career/offer-approvals/{offerId}/decisions`.

Expected stable error codes: `STALE_VERSION`, `INVALID_TRANSITION`, `CONFLICT`, `FORBIDDEN`, `OFFLINE`, `VALIDATION_ERROR`.

Backend & contract handoffs:
- Backend services must enforce optimistic concurrency (`409 Conflict` with `currentVersion`), idempotency deduplication, role allowlists, and strict `tenantId` isolation.
- Public contracts/ledgers must **never** receive raw interview notes, attendance evidence, resumes, application answers, accommodations, or financial documents.

## Privacy Boundaries

- **Never logged or emitted to analytics:** `resume`, `applicationAnswers`, `identityEvidence`, `accommodations`, `interviewNotes`, `reasonNote`, `attendanceEvidence`, `financialDocuments`, or protected attributes.
- **Analytics allowlist:** `emitCareerAnalytics()` in `career-guards.ts` permits only `event`, `opaqueId`, `tenantScope`, `category`, `outcome`, and numeric `count`.
- **Small-cohort suppression (CAREER-082):** Any cohort with `n < suppressionThreshold` (minimum 5) is redacted both on the API contract and defensively on the client via `sanitizeFairnessReport()`. Raw values are omitted from the DOM and screen-reader output shows `"Suppressed (cohort below threshold)"`.
- **Authorized dimensions only:** Fairness audit filters strictly exclude protected attributes and are restricted per role (`administrator`, `recruiter`, `hiring-manager`).

## Lifecycle & Concurrency Guarantees

- Every mutating request attaches `idempotencyKey` (UUID), `expectedVersion`, `actorId`, `reason`, and `timestamp`.
- **CAREER-081:** Explicit outcome transition graph (`ALLOWED_CANCELLATION_TRANSITIONS`), in-flight double-submit guard, and neutral non-punitive communication template preview before sending.
- **CAREER-083:** Inline validation for required fields, positive compensation, future expiry date, valid start date, and at least one authorized signer. Includes read-only summary preview and offline save guard.
- **CAREER-084:** Prior offer versions are immutable snapshots (`isImmutable: true`). `detectMaterialChange()` checks compensation, equity, start date, conditions, work mode, and authorized signers; any material change resets approvals to `reapproval_required` and records the new version.

## Accessibility & Responsiveness

- Semantic landmarks (`<main>`, `<header>`, `<section>`, `<fieldset>`, `<legend>`).
- Keyboard-accessible dialogs and slide-over drawers (`AccessibleDialog`) with `Escape` handling, `aria-modal="true"`, and focus restoration to the triggering control.
- Status updates announced via `role="status"` / `aria-live="polite"`; errors and conflicts via `role="alert"`.
- Form errors linked to inputs via `aria-invalid` and `aria-describedby`.
- Fairness audit dashboard provides accessible data tables (`<caption>`, `<th scope="col|row">`) paired with visual progress bars.
- Mobile-to-desktop responsive Tailwind layouts (`sm:`, `md:`, `lg:` breakpoints).

## Rollout & Rollback

1. Deploy behind the existing career feature flag without adding top-level navigation links.
2. Validate API contracts (`409` conflict recovery, `Idempotency-Key` replay, cohort suppression) in staging.
3. Roll out progressively to internal recruiters/coordinators, then finance/legal/executive approvers.
4. Roll back safely by disabling the feature flag or reverting the PR; no existing data migrations are introduced and prior immutable offer versions remain intact.

## Verification Commands

```bash
cd frontend-v2
npx vitest run src/features/career/interviews/cancellation src/features/career/interviews/fairness-audit src/features/career/offers/drafts src/features/career/offers/approvals
npx tsc --noEmit
npm run lint
npm run build
```
