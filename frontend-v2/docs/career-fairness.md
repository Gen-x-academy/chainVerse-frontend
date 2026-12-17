# Career Fairness and Candidate Rights (CAREER-109 to CAREER-112)

Helpers live in `lib/career/fairness.ts`.

| Issue | Capability | Helper |
|---|---|---|
| CAREER-109 | Anti-discrimination safeguards | `PROTECTED_ATTRIBUTES`, `stripProtected` |
| CAREER-110 | Candidate remedy and appeals flow | `APPEAL_WINDOW_DAYS`, `canAppeal` |
| CAREER-111 | Career consent ledger | `currentConsent` |
| CAREER-112 | Career data export | `buildDataExport` |

## Rules

- Protected attributes are removed from a profile before it reaches any
  ranking or screening view.
- Candidates can appeal a decision within 30 days.
- Consent is append-only: each grant or withdrawal is a new entry, and the
  most recent entry for a purpose is the current state.
- Candidates can download their career data as a JSON file.

## Privacy

Exports are generated in the browser for the signed-in candidate only and are
never uploaded or logged.
