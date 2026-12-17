# Career Privacy and Analytics (CAREER-113 to CAREER-116)

Helpers live in `lib/career/privacy-analytics.ts`.

| Issue | Capability | Helper |
|---|---|---|
| CAREER-113 | Career erasure workflow | `advanceErasure` |
| CAREER-114 | Protect career secrets and sensitive fields | `maskSensitive` |
| CAREER-115 | Career program analytics | `programFunnel` |
| CAREER-116 | Candidate career dashboard | `candidateDashboard` |

## Erasure lifecycle

`requested` -> `verified` (identity confirmed) -> `erased`. Erased records
cannot be advanced again.

## Rules

- Sensitive fields (SSN, tax id, bank account, passwords, keys, tokens) are
  masked to their last four characters before display or logging.
- Program analytics use aggregate counts only, never individual records.
- Funnel rates are percentages rounded to one decimal place; a zero
  denominator returns 0 rather than `NaN`.
