# Career Disputes and Trust (CAREER-105 to CAREER-108)

Helpers live in `lib/career/disputes.ts`.

| Issue | Capability | Helper |
|---|---|---|
| CAREER-105 | Resolve career marketplace disputes | `transitionDispute` |
| CAREER-106 | Bidirectional career blocking | `isBlocked` |
| CAREER-107 | Detect fraudulent career activity | `fraudFlags` |
| CAREER-108 | Define career evidence retention | `EVIDENCE_RETENTION_DAYS`, `evidenceExpired` |

## Dispute lifecycle

`open` -> `under_review` | `rejected`; `under_review` -> `resolved` | `rejected`.
Closed disputes cannot be reopened through this flow.

## Evidence retention

| Dispute outcome | Retention |
|---|---|
| Open | Kept until closed |
| Resolved | 365 days after closing |
| Rejected | 90 days after closing |

## Notes

- A block by either party hides each from the other.
- Fraud flags only queue an account for review; they never ban automatically.
