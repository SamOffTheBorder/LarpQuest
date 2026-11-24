# Model bake-off round 1

Actual known cost: $99.998395. Billing uncertain/route guard stopped run: true.
Artist reservations are local; provider-side enforcement of an image dollar cap is UNVERIFIED. Quarantined reading copies require organizer review. Jev is experimental. No defaults are promoted. Reference-image comparison is unsupported pending the image change.
Decision rates use applicable structured fields only. Full case agreement also requires canonical text credit. Text needs review is not a wrong decision; human review files contain ungraded answers.
TTFT is client-observed first nonempty token latency. See organizer/metrics.json for individual timings, tokens, hashes, finish/failure and routes.

| Candidate | Mode | Cases | First/eventual Zod | Decision agreement | Case outcomes | p50/p95 ms | Refusals | Degraded/timeouts | Tokens in/out | Cost |
|---|---|---:|---|---|---:|---|---:|---|---|---|
| deepseek/deepseek-v4.1-flash | judge | 2 | 1/1 of 2 | 1/1 decisions | 1 fully; 0 review; 1 wrong of 2 | 0/4 | 0 | 1/0 of 2 | 100/20 | $0.000010 |

deepseek/deepseek-v4.1-flash: reported underlying identities ["deepseek/deepseek-v4.1-flash"]; identity states ["resolved"]. These are provider claims, not independent identity verification.


deepseek/deepseek-v4.1-flash (judge): Remaining cases skipped after billing/routing/budget uncertainty.


## Structured scoring per model

Decision denominators include parsed cases with structured decision facts; text-only cases have no decision denominator. Case denominators include attempted cases across roles/repeats. No-answer cases count in wrong and are also shown explicitly; unrun cases are excluded. Text review is not a wrong decision.

| Model | Decision agreement | Fully agreed | Text needs review | Wrong | No answer / not run | Review file |
|---|---|---|---|---|---|---|
| deepseek/deepseek-v4.1-flash | 100.0% (1/1) | 1/1 | 0/1 | 0/1 | 0 / 1 | organizer/text-review-99183a5b3b302b0dc7924b6cb4df4b457fa03aa439376a78cbb9870a195cc885.json |