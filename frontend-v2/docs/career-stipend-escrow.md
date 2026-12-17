# Career Stipend Escrow (CAREER-093 to CAREER-096)

Helpers live in `lib/career/stipend-escrow.ts`.

| Issue | Capability | Helper |
|---|---|---|
| CAREER-093 | Create stipend escrow funding intent | `createEscrowIntent` |
| CAREER-094 | Confirm stipend escrow funding | `confirmFunding` |
| CAREER-095 | Release scheduled stipend payments | `releasePayment` |
| CAREER-096 | Employer-sponsored hiring bounties | `payBounty` |

## Lifecycle

`intent` -> `funded` -> `released` (once the full funded amount is paid out).

## Rules

- Amounts are integer cents; zero or fractional amounts are rejected.
- Funding is confirmed only when the received amount covers the intent.
- Releases can never exceed the funded balance (`INSUFFICIENT_BALANCE`).
- A bounty is paid once, and only after the hire is confirmed.

## Privacy

Escrow balances are private financial data and must not appear in public
events or logs.
