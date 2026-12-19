# Career Interviews (CAREER-077 to CAREER-080)

Interview helpers and UI configurations live in:

- `lib/career/interviews.ts`
- `src/features/career/interviews/`
- Routes under `/career/interview-kits`, `/career/interview-feedback`,
  `/career/interview-accommodations` and `/career/interview-rescheduling`.

| Issue | Capability | Helpers / routes |
|---|---|---|
| CAREER-077 | Build structured interview kits | `validateInterviewKit`, `kitForInterviewer`, `checkKitCurrent`, `versionInterviewKit`, `/career/interview-kits` |
| CAREER-078 | Record independent interviewer feedback | `validateInterviewFeedback`, `submitInterviewFeedback`, `feedbackMatchesApplication`, `/career/interview-feedback` |
| CAREER-079 | Support interview accommodations | `createAccommodationRequest`, `applyAccommodationAction`, `redactAccommodation`, `confirmedAdjustmentsForInterviewer`, `/career/interview-accommodations` |
| CAREER-080 | Handle interview rescheduling | `createRescheduleRequest`, `applyRescheduleDecision`, `confirmReschedule`, `cancelRescheduleRequest`, `/career/interview-rescheduling` |

## Dependencies

The screens call the career API that is not part of this repository:
`GET /career/me`, `GET|POST /career/<resource>` and
`POST /career/<resource>/{id}/actions/{action}` with `If-Match` and
`Idempotency-Key`. The corresponding CAREER-077..080 work in other ChainVerse
repositories must provide:

- Backend: versioned kit storage, interviewer assignment, immutable feedback,
  accommodation coordination and reschedule/approval endpoints.
- Contracts/ledger: never publish resumes, application answers, identity
  evidence, accommodations, interview notes or feedback payloads on a public
  ledger.

## Lifecycles and invariants

- **Kits (077)** are versioned snapshots pinned to an application version.
  Publishing increments the version without mutating prior versions; only
  assigned interviewers can read a kit; stale versions return `STALE_KIT`.
- **Feedback (078)** requires every rubric criterion exactly once, scores 1-5,
  non-empty evidence per score, confidence 1-5 and a recommendation. A declared
  conflict requires a reason and recusal. The record is immutable and linked to
  its application id and version; retrying the same request id replays it while
  a different request returns `FEEDBACK_LOCKED`.
- **Accommodations (079)** can be requested by the candidate, coordinated and
  confirmed/declined by an authorized coordinator, withdrawn by the candidate
  and deleted by the candidate or an administrator. Every transition requires a
  reason and records actor, reason, time and version. Sensitive detail is
  deleted after 30 days (`ACCOMMODATION_RETENTION_DAYS`).
- **Rescheduling (080)** requires a reason, enforces the notice policy, rejects
  overlapping participant slots, requires every participant to approve, and
  rechecks conflicts before confirmation. Confirmation rotates access version,
  updates the calendar event and emits deterministic notification dedupe keys so
  retries cannot duplicate notifications.

## Privacy and authorization

Roles come from `/career/me`; UI access is denied until roles load and checks
are deny-by-default. Records from another tenant are never rendered. UI checks
are a convenience and the server remains the authority. Accommodation private
notes/medical details are never included in summaries, analytics or logs;
interviewers see only confirmed adjustments. Feedback analytics use only the
opaque interview id, recommendation, confidence, conflict flag and state.
Form values are not logged and no analytics events are emitted by these screens.

## Accessibility and responsive behavior

Screens reuse `CareerScreen`: labelled native controls, `role="status"` /
`role="alert"` announcements, keyboard-operable buttons and inputs, responsive
Tailwind layout, and explicit loading, empty, error, conflict, offline and
success states. Component tests cover these shared states; responsive layout is
provided by the shared Tailwind screen and should be spot-checked on mobile
(<375px), tablet (768px) and desktop (1280px+).

## Testing

Run:

```bash
cd frontend-v2
npx vitest run lib/career/interviews.test.ts src/features/career/interviews
npx tsc --noEmit
npm run lint
npm test
```

Tests use deterministic ids, timestamps and fixtures and cover valid/invalid
transitions, stale versions, tenant/role denial, conflict declarations, privacy
redaction, idempotent retries and retry-safe notification keys.

## Rollout and rollback

1. Ship the routes and helpers without navigation links behind the existing
   career feature flag.
2. Enable for internal interviewers and coordinators, then 10% of tenants.
3. Verify reschedule conflict rechecks and notification dedupe in staging.
4. Roll back by reverting the pull request or disabling the flag; no existing
   career data is migrated and prior kit/feedback versions remain immutable.

## Cross-repo coordination

Coordinate API contracts and role names for CAREER-077..080 with the backend and
contract repositories before enabling the flag. Client errors use stable codes
(`STALE_KIT`, `FEEDBACK_LOCKED`, `NOTICE_PERIOD_INSUFFICIENT`, `SLOT_CONFLICT`,
`APPROVAL_PENDING`, `APPROVAL_REJECTED`, `STALE_VERSION`, `WRONG_TENANT`).
