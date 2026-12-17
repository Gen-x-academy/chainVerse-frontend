# Career Offer Records (CAREER-089 to CAREER-092)

Helpers live in `lib/career/offer-records.ts`.

| Issue | Capability | Helper |
|---|---|---|
| CAREER-089 | Offer withdrawal and rescission | `withdrawOffer` |
| CAREER-090 | Contract signing integration | `signContract` |
| CAREER-091 | Export candidate offer records | `exportOffersCsv` |
| CAREER-092 | Internship stipend schedules | `stipendSchedule` |

## Rules

- An offer can only be withdrawn before it is signed, and a reason is required.
- A contract can be signed once; a second attempt returns `ALREADY_SIGNED`.
- CSV export quotes every field so names with commas or quotes stay intact.
- Stipend schedules use integer cents; the final payment absorbs any remainder
  so the schedule always sums to the total.

## Privacy

Exports contain candidate names, so they should only be offered to authorized
employer or admin roles and never sent to analytics.
