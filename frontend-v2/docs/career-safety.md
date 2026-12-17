# Career Marketplace Safety (CAREER-101 to CAREER-104)

Helpers live in `lib/career/safety.ts`.

| Issue | Capability | Helper |
|---|---|---|
| CAREER-101 | Career marketplace safety center | `SAFETY_CENTER_LINKS` |
| CAREER-102 | Report employer or recruiter abuse | `validateReport` |
| CAREER-103 | Triage career safeguarding cases | `triageSeverity` |
| CAREER-104 | Apply protective marketplace measures | `protectiveMeasure` |

## Triage

| Severity | Measure |
|---|---|
| low | none |
| medium | warn |
| high | limit (hide listings, pause messaging) |
| critical | suspend pending review |

Harassment and discrimination start at `high` and escalate to `critical` on a
repeat report. Scams and impersonation are always `high`.

## Privacy

Reporter identity is never shown to the reported party, and report details are
kept out of logs and analytics.
