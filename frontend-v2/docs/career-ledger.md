# Career Financial Ledger (CAREER-097 to CAREER-100)

Helpers live in `lib/career/ledger.ts`.

| Issue | Capability | Helper |
|---|---|---|
| CAREER-097 | Placement refunds and reversals | `reverseEntry` |
| CAREER-098 | Reconcile career financial ledger | `reconcile` |
| CAREER-099 | Enforce career payment solvency | `canPay` |
| CAREER-100 | Payment rounding and dust | `splitWithoutDust` |

## Rules

- Ledger entries are append-only. A refund adds a reversal entry linked by
  `reversalOf`; an entry can be reversed once and never for more than its amount.
- Reconciliation compares the ledger balance with the reported balance and
  returns the difference so mismatches can be shown to finance admins.
- Payouts are refused if they would take the balance below zero.
- All amounts are integer cents. Splits distribute the remainder one cent at a
  time, so the shares always add up to the total and no dust is lost.
