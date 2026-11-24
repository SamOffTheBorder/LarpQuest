---
title: Model Bake-off
---

# Model bake-off

The bake-off compares candidate models against original, teen-rated fixtures through the real gateway without writing to the story database. It provides evidence for a later decision, not proof of production quality, safety, provider identity, or fitness for every story. No real paid run has been made. Each paid run requires the owner's decision and approval of its ceiling; a run does not change any default model without a further owner decision.

## Inputs and estimates

From `apps/web`, candidates are in `scripts/bakeoff/fixtures/candidates.json`; writer, structured and artist cases are in `scripts/bakeoff/fixtures/writers.json`, `structured.json` and `artists.json`. The Manager maintains `scripts/bakeoff/prices.snapshot.json` and refreshes prices; the organizer prepares candidate bounds and approved fixtures. Use original evaluation material, not campaign input. Contracts and scoring are registered in `scripts/bakeoff/contracts.ts`.

An unknown or dynamic token price is skipped unless the candidate has a documented conservative per-token bound. Unknown costs are excluded from the estimate, never treated as free. When a model is refused for its mapped role, the planner records it as skipped with a safe reason before any attempt. Nothing is sent or spent for that candidate; other eligible candidates continue. Artists are disabled unless explicitly included, and also need stated token and image limits and an owner per-attempt maximum covering all priced dimensions. Live token prices above an owner bound skip that candidate; a text per-attempt maximum below the computed reservation aborts planning. Unsupported or unpriced image dimensions are skipped. Image reservations are local; provider enforcement of a dollar cap is unverified. Reference-image comparison is unsupported.

## Commands

Run from `apps/web`. This offline estimate makes no HTTP requests and makes no run directory:

```powershell
node --require ../../handoffs/logs/import-polish-typescript-loader.cjs --require ./scripts/bakeoff/shim.cjs scripts/model-bakeoff.ts --offline
```

For an owner-approved paid invocation, supply `OPENROUTER_API_KEY` in the process environment. This example is not approval to spend:

```powershell
node --require ../../handoffs/logs/import-polish-typescript-loader.cjs --require ./scripts/bakeoff/shim.cjs scripts/model-bakeoff.ts --confirm-spend --max-usd 10 --seed owner-round-1
```

Both `--confirm-spend` and a finite positive `--max-usd` are required. A paid run requires a successful free live-catalog preflight, and the known plan must fit the ceiling before calls begin. Each physical attempt reserves funds again. Missing or invalid billing, a bill above the reservation, routing mismatch, or transport or incomplete-response uncertainty stops later requests; inspect the organizer usage and report artifacts for the cause. A local reservation cannot reverse a submitted charge or guarantee against provider overcharging. `--offline` cannot spend. Optional flags are `--candidates <json>`, `--fixtures <directory>`, `--out <new-run-directory>`, `--seed <text>`, `--mode writer,judge,bookkeeper,artist`, and `--include-artists`. The shim does not load environment files; it is not a general security sandbox.

## Outputs and reading

A paid run creates a new directory under `scripts/bakeoff/out/` unless `--out` specifies one. Existing directories are refused and output files are created without overwriting. `organizer/manifest.json` records the plan, settings, prices, inputs and hashes; `organizer/usage.jsonl` records physical attempts, with raw responses, checkpoints, metrics and scoring files alongside it. `report.md` summarizes results. Keep organizer material separate from blind readers.

A reader compares the lettered samples in `blind/writer-<letter>.md` before the organizer reveals `organizer/key.json`. Identity detections that cannot be resolved are quarantined in `organizer` for review. Blindness is imperfect: metadata and remaining identifying content can reveal identity. Automated checks include structured parse rates, known-answer and policy-case scoring, latency and reported billed cost. Decision fields are scored against fixtures; unmatched text requires human review in the organizer's text-review files. People judge prose and image quality and review ambiguous text; automated scores do not establish semantic quality.

The chapter digest is deferred and is not built.
