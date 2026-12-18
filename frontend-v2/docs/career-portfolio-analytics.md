# Portfolio engagement analytics (CAREER-072)

The client helpers live in `src/features/career/portfolio-analytics.ts`.

## Collection

- Events are sent only when the visitor has explicitly granted analytics consent.
- Event kinds are portfolio views, item interactions, and contact conversions.
- View sources use a closed list of broad categories (`direct`, `search`,
  `social`, `referral`, `other`). Callers must not send raw referrer URLs.
- Payloads contain no visitor ID, account ID, IP address, user agent, cookie,
  fingerprint, or event-level timestamp. Item interactions use only the
  portfolio item's opaque ID.
- A view count represents consented page loads, not unique visitors. A contact
  conversion represents a contact action, not an inferred unique person.

The event endpoint is `POST /career/portfolio-analytics/events`; reports are
read from `GET /career/portfolio-analytics/{portfolioId}`. The report endpoint
must aggregate consented events before returning data.

## Reporting

Views, source categories, total item interactions, per-item interactions, and
contact conversions are reported as counts. Counts below five are suppressed;
per-item rows are omitted below that threshold. `hasSuppressedGroups` indicates
that at least one group is hidden. No visitor-level drilldown or unique-visitor
metric is provided.
