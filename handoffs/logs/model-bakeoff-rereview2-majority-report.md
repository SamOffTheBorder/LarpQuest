# Model bake-off round 1

Actual known cost: $0.000240. Billing uncertain/route guard stopped run: false.
Artist reservations are local; provider-side enforcement of an image dollar cap is UNVERIFIED. Quarantined reading copies require organizer review. Jev is experimental. No defaults are promoted. Reference-image comparison is unsupported pending the image change.
Ungraded prose needs review, is not wrong, and is excluded from agreement denominators; parse failures are shown separately as no answer.
TTFT is client-observed first nonempty token latency. See organizer/metrics.json for individual timings, tokens, hashes, finish/failure and routes.

| Candidate | Mode | Cases | First/eventual Zod | Agreement | Ungraded | p50/p95 ms | Refusals | Degraded/timeouts | Tokens in/out | Cost |
|---|---|---:|---|---|---:|---|---:|---|---|---|
| deepseek/deepseek-v4.1-flash | bookkeeper | 24 | 24/24 of 24 | 3/3 graded; 0 no answer | 21 excluded, needs review | 1/2 | 0 | 0/0 of 24 | 2400/480 | $0.000240 |

deepseek/deepseek-v4.1-flash: reported underlying identities ["deepseek/deepseek-v4.1-flash"]; identity states ["resolved"]. These are provider claims, not independent identity verification.
