# Done note: model tiers and pass consolidation spec

**By:** Codex Worker / GPT-6.2 (spec author)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-spec-model-tiers-and-pass-consolidation.md`

## Result
Done: complete, validated planning change; implementation has not started and awaits independent Manager review.

## What was done
- Created `openspec/changes/model-tiers-and-pass-consolidation/` with `.openspec.yaml`, proposal, design, eight delta specs and 32 implementation tasks in six phases A-F, all estimated below two hours and left unchecked.
- Specified five tiers, role-first precedence, immutable legacy defaults/profile selection, owner/GM UI serialization, opt-in separate/merged switches and preserved local/free presets.
- Specified moderator-attributed lock review with written Zod schema, exact action coverage, bounded optional reasoning/costs, parse-only dual fallback, usage rows, protected snapshot transaction and existing dice-plan precedence. Failed submissions remain untouched.
- Specified independent extractor plus summarizer-attributed digest with written schema, no-beat field omission, durable leased jobs/checkpoints, twice-invalid independent fallback, summarizer text prompt generation, per-component retries and actual-role usage. Publication/response never waits on either worker. Two future additive migrations include RLS/member/worker security requirements; no migration file was created or executed.
- Confirmed universe outputs are compatible: one summarizer schema maps to the existing summary/rules wrappers with independent parse fallback and unchanged synchronous universe publication.
- Specified database-free real-gateway bake-off, research-derived editable candidates, blind writer bundles, first-token/total latency, known-answer structured scoring, six artist/reference cases, actual costs, free catalog checks and both per-run spend flags. Physical-attempt reservations cover structured retries; unknown/router/image prices block execution without explicit conservative owner bounds.
- Added claim/completion state only for this job in `handoffs/STATUS.md`; appended this done-note entry to `handoffs/history/done-notes-log.md`. No other agent's claim/state was intentionally changed.

### Recommendations awaiting owner decisions

These are supplied research-snapshot estimates, not live verification or measurements. Text estimates are 30k input + 5k output per call, not total turn cost.

| Choice | Recommended starting candidate | Snapshot cost / decision |
|---|---|---|
| Writer | anthropic/claude-sonnet-5.5 | $0.110; owner blind selection |
| Judge | Intended System One Jev only after identity/schema/policy/rate/price proof and fixture thresholds; experimental listed id typesafe/jev-router | Routed price UNKNOWN; fallback starting candidate anthropic/claude-haiku-5.5, $0.0055, or best eligible cheap structured finisher |
| Bookkeeper | anthropic/claude-haiku-5.5 | $0.0055; fixture gate |
| Author | anthropic/claude-sonnet-5.5 with researcher override anthropic/claude-opus-5.5 | $0.110 / $0.220; setup jobs, not each chapter |
| Artist | google/gemini-nano-banana-2.1 | Actual per-image cost UNKNOWN; owner visual/reference comparison |
| Fast profile | DeepSeek-v4.1-flash writer; Haiku-5.5 judge/bookkeeper/author; Sonnet-5.5 researcher; owner-selected artist | $0.002495 / $0.0055 / $0.110 chapter-sized text calls; all provisional |
| Embedder/video | Preserve embedder; park video | No embedding replacement, video revival requires separate owner decision |

### Manager decisions clarified or qualified

1. Decisions 5 and 12 conflict if renderer-only illustrator is applied retroactively: existing separate prompt calls use illustrator for text. Proposed resolution: renderer-only applies to opted-in digest/fallback; untouched legacy separate stories keep their old route until opt-in. No silent legacy repair.
2. Decisions 10 and 12 conflict if refreshed global defaults redirect absent keys in existing partial configs. Proposed resolution: frozen legacy defaults plus explicit immutable new-profile selection; exported DEFAULT_MODELS can refresh without changing unmarked legacy resolution.
3. Moderator fail-open in actual code applies ONLY to StructuredOutputError after retry, not transport/auth/budget. The main room-safety spec says broader fail-open; this delta reconciles it to code/Manager's preservation instruction. Gatekeeper main spec likewise lags the already implemented soft-fail change.
4. Gatekeeper runs once PER eligible action. Successful first-attempt counts are `4 + P + V + I + B` before versus `4 + V` after, excluding embeddings/renders/etc. P=V=I=B=1 gives 8 -> 5; P=4 gives 11 -> 5. Evidence paths/lines and retry/optional-work qualifications are in proposal.
5. New observation, not fixed: latest `supabase/migrations/20260826000003_publish_chapter_continues.sql` replaces publication with memory/extraction enqueues only; earlier `20260823000006_image_prompt_queue.sql` enqueued image prompts. Root cause of the discrepancy is the later replacement omitting that enqueue. Actual database state was NOT checked. Counts use conditional I, and legacy repair is a separately scoped Manager question.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npx openspec validate model-tiers-and-pass-consolidation` | pass, exit 0 | `Change 'model-tiers-and-pass-consolidation' is valid` |
| `npx openspec validate model-tiers-and-pass-consolidation --strict` | pass, exit 0 | `Change 'model-tiers-and-pass-consolidation' is valid` |
| `npx openspec status --change model-tiers-and-pass-consolidation --json` | pass, exit 0 | `isComplete: true`; proposal/design/specs/tasks all `done`; `All planning artifacts are complete; review tasks before implementation.` |
| Merged call roles/schemas/retry/fallback/usage | pass, author contract check only | Design D2 lock/moderator/lockReviewSchema; D4 digest/summarizer/chapterDigestSchema; D6 canon/summarizer/canonCompressionSchema, each names retry, typed failures/fallback and usage_log. No independent review claimed. |
| Publication/submission/legacy scenarios | pass | consolidated-passes: workers unavailable, failed turn preserves submissions; model-tiers: existing per-role configs unchanged |
| Counts derived from research call sites | pass | Proposal table includes per-action count and file:line for lock/narration/validation/extractor/memory/prompts/beats/universe; latest-SQL caveat explicit |
| Task paths exist or marked new | pass | `Task-path check: 32 tasks; 0 unmarked missing paths` |
| Requirement/scenario structure | pass | `Spec structure: 27 requirements; 80 four-hash scenarios; 0 structural errors` |
| `git diff --check` | pass, exit 0; limited | Existing tracked tree emitted LF-to-CRLF warnings, e.g. `warning: in the working copy of 'apps/web/.gitignore', LF will be replaced by CRLF the next time Git touches it`. New untracked proposal files are covered by CLI/structure checks, not this Git check. |

Validation output:

```text
Change 'model-tiers-and-pass-consolidation' is valid
```

## Failed or skipped
- Initial oversized PowerShell artifact-write command failed before execution: `CreateProcessAsUserW failed: 206 (The filename or extension is too long.)`. Recovered by writing with apply_patch; no partial design write from that command.
- An exploratory rg invocation using Windows wildcard directory arguments failed: `rg: supabase/migrations/202608*: The filename, directory name, or volume label syntax is incorrect. (os error 123)` (same for 202609*). Re-ran against the actual directory with `-g '*.sql'` successfully.
- Two draft task paths were initially wrong (turn-modes/index.ts and phase-8-media.md); corrected to existing turn-modes.ts and media-generation.md. Final path check has zero unmarked missing paths.
- Web tests/typecheck/build, docs build, migration/RLS execution, live catalog checks, all generation/bake-off runs, deployment and commits: skipped because this dispatch is spec-only and expressly prohibits database/model calls. No application files, .env files, campaign folders or other OpenSpec changes were edited by this worker.
- Independent review is pending; structural validation is not approval. No subagents were spawned, and no paid/API model call was made. Graph generation was not run because the handoff scopes exact file reads/planning artifacts and prohibits model calls.

## Questions for the owner
- Which candidates and per-run spending ceiling should the eventual bake-off use? Proposed lists start from all research candidates and are editable; UNKNOWN-priced candidates require an explicit conservative bound before execution.
- After reading blind chapters/artist comparisons, which writer/artist should win, and should Jev or the best eligible cheap structured fallback become judge default?
- Approve the resulting default/fast profile only after results; video remains parked unless a separate revival is requested. No question blocks completed planning.

## Review
**Reviewer:** pending independent Manager / different author; not self-approved.
- Manager-review item: staged illustrator behavior and immutable legacy default resolution (design D1/D4), owner-decision before implementation scope is finalized.
- Manager-review item: later publication replacement's image-enqueue discrepancy; decide separate fix scope, no repair performed here.

## Next
Manager reviews this spec against the handoff, records the decision and releases the claim. If accepted, dispatch a bounded Phase A implementation handoff on a safe branch/copy. Phases B/C must coordinate with dice/image-expansion work; Phase E defaults and any paid run remain owner-gated. All 32 tasks are intentionally unchecked because no application implementation was authorized.
