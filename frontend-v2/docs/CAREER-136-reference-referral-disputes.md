# CAREER-136 — Reference and Referral Disputes

Frontend implementation of the shared work item CAREER-136 (Integrity track).

---

## Overview

The reference and referral disputes feature lets candidates, employers, and
moderators raise, respond to, decide, appeal, and remedy disputes over professional
references and employer referrals. It runs inside the existing Career Launchpad
under `/career/reference-disputes`.

---

## Lifecycle states

```
open
  └─► awaiting_response  (moderator / administrator)
        └─► evidence_review  (moderator / administrator)
              └─► investigating  (moderator / administrator)
        └─► investigating
              └─► decided  (moderator / administrator)
                    └─► appealed  (student / alumni / employer)
                    │     └─► investigating  (moderator / administrator)
                    │     └─► remedy_pending  (administrator)
                    └─► remedy_pending  (moderator / administrator)
                          └─► remedied  (moderator / finance / administrator)
              └─► closed  (moderator / administrator)
        └─► closed  (moderator / administrator)
```

**Terminal states:** `remedied`, `closed`, `expired`.

An expired dispute is one whose `responseDeadline` has passed and whose status
is not yet terminal. The UI shows an amber warning and disables further actions.
The `expired` status can also be set explicitly by the server.

Historically verifiable: corrected and revoked outcomes remain in the
`history` array and are never deleted.

---

## Dispute types

| Type | Description |
|------|-------------|
| `correction` | A factual error in a reference or referral record |
| `authorship` | The reference was not authored by the stated person |
| `relationship` | The stated professional relationship is inaccurate |
| `attribution` | Credit or attribution is missing or wrong |
| `duplicate` | The record is a duplicate of an existing one |
| `fraud` | The reference or referral is fraudulent |
| `eligibility` | The candidate or referee does not meet eligibility criteria |
| `payment` | A referral payment was withheld or applied incorrectly |
| `retaliation` | The reference or referral was filed in retaliation |

---

## Role permissions

| Role | File | View | Respond | Transition | Decide | Appeal | Remedy |
|------|------|------|---------|------------|--------|--------|--------|
| student | ✓ | ✓ | | | | ✓ | |
| alumni | ✓ | ✓ | | | | ✓ | |
| employer | ✓ | ✓ | ✓ | | | ✓ | |
| recruiter | | ✓ | ✓ | | | | |
| moderator | | ✓ | | ✓ | ✓ | | ✓ |
| finance | | ✓ | | | | | ✓ |
| administrator | | ✓ | | ✓ | ✓ | | ✓ |

Authorization is **deny-by-default**. Actors with no recognised role, actors from
a different tenant, or actors with an empty role list are denied access.

---

## Privacy and retention

The following are **private** and must never enter public logs, analytics events,
or ledgers:

- `privateClaimNarrative` — the claimant's narrative describing the dispute
- `privateNote` on responses — the respondent's explanation
- `privateRationale` on decisions — the moderator's rationale
- `privateNote` on appeals — the appellant's explanation
- `identityEvidence` — any identity document references
- Contact details (email, phone, name)
- Payment information

The UI form does not include a text area for private narratives. In a production
integration these would be submitted through a server-side endpoint or a
separate secure form; they are never stored in React state.

Evidence references (`EvidenceRef`) are opaque ids (e.g. `ev_abc123`). The
content of evidence is never stored on the frontend.

The `publicDispute` pattern from the capstone Integrity module is mirrored here:
projection functions that expose dispute data strip private fields before
any external serialisation.

---

## Idempotency

Every mutating API call carries an `idempotencyKey` generated with
`newIdempotencyKey()` from `@/src/lib/api-client`. The key is stable per
user intent (filing, responding, deciding, applying a remedy). Retrying
the same operation with the same key is safe — the server deduplicates it.

The remedy key is kept in a `useRef` and only rotated after a confirmed
server success, so network retries cannot duplicate a remedy.

---

## Stable error codes

| Scenario | Message shown |
|----------|--------------|
| 403 Forbidden | "You do not have permission to do that." |
| 404 Not found | "That dispute was not found." |
| 410 Gone / expired | "This dispute has expired and can no longer be modified." |
| Conflict (409 / 412) | "A conflict occurred. Refresh and try again." |
| Offline | OfflineBanner with live-region announcement |
| Network error | "Something went wrong. Please try again." |

---

## Accessibility

- The page root is a `<section>` with `aria-labelledby` pointing to the `<h2>`.
- Each dispute card is a `<li>` with a descriptive `aria-label`.
- Loading, empty, error, conflict, and success states use the shared
  `CapstoneLoadingState`, `CapstoneEmptyState`, `CapstoneErrorState`,
  `CapstoneConflictState`, and `CapstoneSuccessState` primitives.
- Validation errors appear in a `<ul role="alert" aria-live="assertive">`.
- Status notices go through `<LiveStatusRegion>` (`aria-live="polite"`).
- All interactive controls have visible labels and
  `focus-visible:ring-2 focus-visible:ring-blue-600` focus rings.
- Dialogs use `role="dialog" aria-modal="true" aria-labelledby`.
- The consent toggle has `aria-expanded`.

---

## Analytics

Only opaque ids, event names, and non-PII enum values are emitted.
Events:

| Event | Fields |
|-------|--------|
| `reference_dispute.filed` | `opaqueId`, `category` (dispute type), `tenantScope` |
| `reference_dispute.transition` | `opaqueId`, `outcome` (from→to), `tenantScope` |
| `reference_dispute.remedied` | `opaqueId`, `tenantScope` |

The `sanitizeCareerAnalyticsEvent` helper from the shared career guards module
strips any keys that match the PII forbidden list before emission.

---

## Route

```
GET /career/reference-disputes
    ?referenceId=ref_xxx      (optional — pre-filter by reference record)
    ?referralId=rfl_xxx       (optional — pre-filter by referral record)
```

### API endpoints consumed

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/career/me` | Actor session |
| GET | `/career/reference-disputes` | Paginated dispute list |
| GET | `/career/reference-disputes/:id` | Single dispute |
| POST | `/career/reference-disputes` | File dispute |
| POST | `/career/reference-disputes/:id/responses` | Respond |
| POST | `/career/reference-disputes/:id/actions/:action` | Lifecycle transition |
| POST | `/career/reference-disputes/:id/decision` | Record decision |
| POST | `/career/reference-disputes/:id/appeal` | File appeal |
| POST | `/career/reference-disputes/:id/remedy` | Apply remedy |

---

## Tests

### Unit tests (`__tests__/types.test.ts`)

- All nine dispute types are present
- Terminal state detection
- Expiry detection (past deadline, explicit status, terminal short-circuit)
- Lifecycle transition table: role-gated, correct from/to states
- No transitions from terminal states

### Component tests (`__tests__/ReferenceDisputesView.test.tsx`)

- Loading, empty, error, conflict, and success states
- Access denial for unrecognised role
- Role-aware rendering of action buttons
- File dispute: consent preview, field validation, evidence-ref format validation
- File dispute: `api.file` called with idempotency key
- Respond, decide, appeal, remedy: API called with `expectedVersion` and key
- Appeal deadline enforcement
- History timeline toggle
- Conflict error handling
- Analytics events contain no PII
- ARIA: `region` label, list item labels

### End-to-end tests (`e2e/career-136-reference-referral-disputes.spec.ts`)

- Dispute list renders type and status
- Empty state
- Consent preview content
- Validation errors
- Evidence ref format validation
- File dispute success notice
- POST body excludes `privateClaimNarrative`
- Employer sees respond button
- Moderator transition with reason
- Moderator decision recording
- Appeal deadline guard disables button
- Finance remedy button
- Unknown role denied
- Mobile (375 × 812) viewport
- Keyboard navigation to file dispute button

---

## Rollout and rollback

The page is added under the existing `/career/*` route tree. No database
migrations are required on the frontend. The backend CAREER-136 endpoints
must be deployed before the route is exposed in production.

To roll back: remove or gate the `/career/reference-disputes` route in the
Next.js `app/(main)/career/` directory. The feature module in
`src/features/career/reference-disputes/` has no side effects on import and
will not affect other routes if the page file is removed.

---

## Corresponding work in other repositories

See shared work item CAREER-136 and the backend/contract repositories for:

- API schema definitions and OpenAPI spec
- Server-side authorization, audit log, and event emission
- Private evidence storage and access control
- Payment remedy disbursement
- Notification templates (neutral, non-punitive tone)
- Retention policy enforcement (`retentionDays` from career policy)
