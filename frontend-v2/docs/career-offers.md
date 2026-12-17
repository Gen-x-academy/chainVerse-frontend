# Career Offers (CAREER-085 to CAREER-088)

Helpers live in `lib/career/offers.ts`.

| Issue | Capability | Helper |
|---|---|---|
| CAREER-085 | Record offer acceptance intent | `validateAcceptance` |
| CAREER-086 | Offer decline and counterproposal | `respondToOffer` |
| CAREER-087 | Conditional offer requirements | `unmetConditions` |
| CAREER-088 | Placement records | `createPlacement` |

## Lifecycle

`pending` -> `accepted` | `declined` | `countered`; `accepted` -> `placed`.
Any other transition is rejected with `INVALID_TRANSITION`.

## Rules

- Acceptance is bound to the offer id, terms version, a nonce and an expiry.
  Stale versions return `STALE_TERMS`; expired intents return `INTENT_EXPIRED`.
- A conditional offer cannot become a placement while any condition is unmet.
- Placement records are only created from accepted offers.

## Privacy

Salary and candidate identifiers must not be written to logs or analytics events.
