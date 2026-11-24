# Model bake-off, round 1

From `apps/web`, the offline dry run makes zero HTTP requests:

```powershell
node --require ../../handoffs/logs/import-polish-typescript-loader.cjs --require ./scripts/bakeoff/shim.cjs scripts/model-bakeoff.ts --offline
```

When `tsx` is installed locally, the equivalent command is:

```powershell
npx tsx --require ./scripts/bakeoff/shim.cjs scripts/model-bakeoff.ts --offline
```

The dedicated shim does not load `.env` files. It substitutes selected database, stored-key, usage/budget and application-environment factories; invoking those substituted factories throws. It is not a general import, filesystem or network security sandbox. Do not use the import shim, which loads `.env` files.

For a real run, the owner supplies `OPENROUTER_API_KEY` in the process environment and approves that invocation's ceiling. For example, this is an owner-run command, **not authorization to execute it**:

```powershell
node --require ../../handoffs/logs/import-polish-typescript-loader.cjs --require ./scripts/bakeoff/shim.cjs scripts/model-bakeoff.ts --confirm-spend --max-usd 10 --seed owner-round-1
```

Every paid run first checks the free catalog. Both spend flags are required before generation. The whole known plan must fit the local ceiling, and each physical request reserves funds again. Missing/excess billing and transport uncertainty stop subsequent calls. Provider-reported identities are checked for consistency across events and model headers. Routers may report an underlying model different from their endpoint id; endpoint-only echoes remain UNRESOLVED. These reports do not independently establish provider identity or System One fitness.

The initial snapshot has 13 writer ids, nine structured ids reused for judge/bookkeeper, experimental Jev for judge, and seven artists. Snapshot prices came from the Manager's 2026-11-22 research report. Quality, speed, policy and image maxima remain unverified. The Manager refreshes the snapshot from the live catalog. The dry run's known upper bound is **$8.611782** with the Round 2 fixtures; it excludes unbounded Jev and seven artists disabled by default. Online catalog prices can change that amount or disqualify candidates.

Flags: `--candidates <json>`, `--fixtures <directory>`, `--out <new-run-directory>`, `--seed <text>`, `--mode writer,judge,bookkeeper,artist`, `--offline`, `--include-artists`, `--confirm-spend`, `--max-usd <positive-number>`. An existing output directory is refused. Without both valid spend flags the command prints estimates only; it never generates or creates a run directory.

Candidates are editable JSON entries with `id`, `mode`, and optional `note` and `bound`. Unknown/dynamic token prices require an explicit conservative bound, for example:

```json
{
  "id": "typesafe/jev-router",
  "mode": "judge",
  "note": "Experimental: endpoint identity and suitability remain unverified",
  "bound": {
    "inputPerMillion": 1,
    "outputPerMillion": 2,
    "source": "Replace with the owner's documented conservative bound for this run"
  }
}
```

Those example rates are not measured Jev prices. Artists stay skipped unless `--include-artists` is also present. An artist needs `artistLimits` with `promptTokens` (at most 32768), `completionTokens` (at most 8000), `imageOutputTokens`, and `images: 1`, plus an owner `bound.maxCostPerAttemptUsd`. Its reservation sums prompt and completion token charges, image-output token charges multiplied by image count, and the request fee, using the greatest listed snapshot/live/owner rate for each dimension. An unpriced or unsupported dimension skips the candidate. The owner maximum must cover that sum. Optional owner `bound.imageOutputPerMillion` and `bound.requestUsd` raise those rates. This is a LOCAL RESERVATION: provider-side enforcement of an image dollar cap is UNVERIFIED. It cannot prevent or undo provider overbilling. The current matrix sends three text-only prompts; reference comparison remains deferred.

Fixtures are self-declared original teen-rated Brinebridge fiction. There are 25 cases across six production contracts. Rubrics declare structured decision facts and literal canonical text forms. No campaign data is read. No model-quality conclusion follows from mocked tests.

`contracts.ts` registers name, role, group, production schema, real prompt builder, known fixtures and scorer. To add an approved contract, add its registry entry and fixture rows; the runner does not dispatch on contract names. No merged lock/digest schema is introduced. Prompt-equivalence tests preserve the two production inline extractions, including GM-note stripping and chapter truncation. Other prompt builders/schemas were exported without changing behavior.

Outputs live in `out/<timestamp>/`. Reading copies strip configured ids and listed provider/family names. Files are finalized in letter order, independent of generation order, with equal atime/mtime where supported. Node does not set birthtime here; this is not a metadata-free archive. Residual identity detections are quarantined under organizer for review before distribution. The organizer key, manifest, raw responses and identity metadata must stay separate from readers. One attempt-outcome object feeds JSONL, metrics and report, including actual endpoint, reported underlying identity, billing uncertainty, timeout/incomplete cause and transport attempts. Exact injected key strings are scrubbed from TEXT artifacts; binary image bytes are not scrubbed. The error-body/cause tests use synthetic credentials and intercepted stderr, not a real-provider or whole-system secrecy proof. No defaults are promoted.

Run acceptance tests with the normal web command:

```powershell
npm test -- --configLoader native --pool threads
npm run typecheck
```

`src/lib/ai/model-bakeoff.test.ts` includes the script's acceptance suite in the existing Vitest configuration. Tests inject fetch and trap database boundaries. Neither dependencies nor the Vitest configuration are changed. The app build is intentionally excluded by this dispatch.




Round 4 scoring separates two results. **Decision agreement** compares only declared structured fields (labels, rule ids/flags, enum values, booleans, numbers and entity ids). Optional validator attribution is outside its rule-id/flag decision rubric. **Text credit** requires normalized whole-item equality to a listed literal canonical form; lists must equal a listed canonical set. Unicode punctuation, whitespace and case normalization remain. No affirmative regular expression, substring or partial-match credit is used. Listed forbidden facts/patterns may mark text wrong; other unmatched text needs review, including unfamiliar correct wording.

A case is fully agreed only when its decision check agrees and every text field is credited. Decision mismatch or forbidden text is wrong; other unmatched text needs review. Text-only summaries have a vacuous decision check and are excluded from the decision-rate denominator. `organizer/scoring-summary.json` and the per-model report show decision agreement rate and numerator/denominator, fully agreed, text-review and wrong counts against the printed case denominator. Parse failures count in wrong and are also shown as no answer; unrun cases are excluded.

**Text quality is judged by a person** from each model?s `organizer/text-review-<model-hash>.json`. The file contains case id, repeat/role, expected canonical forms, the answer and its split score. Review entries include unmatched text even if that case also has a wrong structured decision. Keep organizer files away from blind readers. Until human grading, needs-review text has no agreement credit; it is not automatically judged wrong. This deliberately avoids general semantic-evaluation claims.
