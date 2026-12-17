# Career Operations and Rollout (CAREER-117 to CAREER-120)

Helpers live in `lib/career/employer-ops.ts`.

| Issue | Capability | Where |
|---|---|---|
| CAREER-117 | Employer hiring dashboard | `employerDashboard` |
| CAREER-118 | Career service-level objectives | `CAREER_SLOS`, `meetsSlo` |
| CAREER-119 | Career load and concurrency tests | `runConcurrent` |
| CAREER-120 | Rollout and migration plan | this document |

## SLOs

| Flow | Target |
|---|---|
| Application submit | p95 <= 800 ms |
| Dashboard load | p95 <= 1500 ms |
| Availability | 99.5% |

## Rollout plan

1. Ship career pages behind a feature flag, off by default.
2. Enable for internal staff, then 10% of candidates and employers.
3. Run `runConcurrent` load checks against staging and confirm `meetsSlo`.
4. Increase to 50%, then 100%, watching error rates at each step.

## Migration and rollback

- No existing data is migrated; career data starts empty.
- Rollback is turning the flag off; existing flows are unaffected.
