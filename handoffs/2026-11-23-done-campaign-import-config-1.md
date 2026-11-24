# Done note: campaign import configuration, job 1

**By:** Codex, Builder lane (GPT-6)  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-builder-campaign-import-config-1.md`

## Result
Partly done: isolated CLI safety helpers and configured chapter-boundary parsing are implemented and tested; the shared preflight, configuration, importer integration and script safety are unfinished, so this job is not ready for job 2 or import.

## What was done
- Added a side-effect-free argument parser and URL locality validator (`apps/web/src/lib/import/campaign-cli.ts`) with tests for each preset, invalid Claude model/effort, supplied story, flag errors and locality (`campaign-cli.test.ts`). Root cause addressed: existing scripts accept unchecked positional arguments and do not guard remote Supabase URLs. **These helpers are not wired into either script**, so they provide no protection to actual invocations yet.
- Added opt-in configured chapter boundary validation and empty-transcript support (`apps/web/src/lib/import/chapter-parser.ts`; tests in `campaign-empty-transcript.test.ts`). Root cause addressed: legacy parser treats a pre-session transcript with zero chapters as an error and recognizes chapter-shaped headings inside fenced examples. Existing default behavior is unchanged. This is only a parser seam; no preflight or dry-run/write path invokes it yet.
- No task checkbox is marked complete: even 1.3 requires dry/write integration and evidence of zero writes, which is absent.

## Interface map and script usage
- `campaign-cli.ts:4` `CampaignCliOptions`; `:15` `parseCampaignCli(args, mode)`; `:47` `assertSupabaseLocality(rawUrl, allowRemote)`. These are standalone helpers, not the settled preflight interface. No config path resolution or createStory options are wired.
- `chapter-parser.ts:349` `ChapterParserOptions` and `:354` `parseChapterTranscript(transcript, options?)`: pass `{ allowEmptyTranscript: boolean }` for the configured parser. With no options it uses legacy behavior.
- `CampaignImportConfig`, `SourcePartition`, `PreparedCampaignImport`, `preflightCampaign`, configured audience seam, diagnostics/counts and supplied-versus-created flag do not exist yet. Job 2 has no safe integration point until job 1 is finished and reviewed. No fail-closed configured seam was added; **current scripts still ignore implicit configuration and must not be used for configured imports**.
- Existing script usage remains `npx tsx scripts/run-import.ts <owner-user-id> [campaign-folder] [existing-story-id]` and `npx tsx --require ./scripts/server-only-shim.cjs scripts/dry-run-import.ts <campaign-folder>`; new flags are parsed only by the unused helper and are not available in the scripts.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| New focused tests | pass | 2 files, 18 tests; output below. |
| All import tests | pass | 16 files, 179 tests; output below. Existing import tests passed unedited. |
| Full suite | fail, exit 1 | 25 failures: 4 in `src/app/stories/new/[draftId]/actions.test.ts` and 21 in `src/lib/ai/claude-bridge.test.ts`; excerpt below. |
| `npm run typecheck` | pass, exit 0 | Output below. |
| `openspec validate campaign-import-config` | pass, exit 0 | Output below. |
| Acceptance, tasks 1.1–1.6 | incomplete | No config/schema, source validation, shared preflight/digests, target checks, script integration/defaults, universe options or actual write accounting. No evidence for configured dry-run exit or no database changes. |
| Import, DB, models, build, network, git | skipped | Forbidden by handoff. |

Focused output:
```text
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  2 passed (2)
      Tests  18 passed (18)
   Start at  00:56:18
   Duration  242ms (transform 53ms, setup 0ms, import 145ms, tests 12ms, environment 0ms)
```

Import output:
```text
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  16 passed (16)
      Tests  179 passed (179)
   Start at  00:56:28
   Duration  1.59s (transform 1.81s, setup 0ms, import 4.27s, tests 1.45s, environment 2ms)
```

Typecheck output:
```text
> web@0.1.0 typecheck
> tsc --noEmit
```

OpenSpec output:
```text
Change 'campaign-import-config' is valid
```

## Failed or skipped
The first attempt to write the new transcript test used a path relative to the wrong working directory and failed with `Could not find a part of the path ...\apps\web\apps\web\src\lib\import\campaign-empty-transcript.test.ts`; the file was then created at the intended path and its tests passed. The suite failure and unfinished requirements above are not attributed to passing checks. The repeated target check is not transactional; stronger concurrency protection would require the excluded migration. The done-note template's suggested log append was skipped because this handoff limits writes to the named job files, task checkboxes and this done note.

## Questions for the owner
None; the Manager must arrange completion and independent review before any import.

## Review
**Reviewer:** Pending a different agent/model. No self-approval.

## Next
Manager: resume job 1 with the outstanding configuration/preflight, target safety, script integration, default handling and accounting; preserve legacy fixture behavior, review the parser/helper changes, then dispatch job 2 only after job 1 is complete and independently reviewed. Do not execute the scripts on a configured campaign in the current state.

Full suite final output (exit 1; excerpt: the test runner also printed individual failure stacks for all 25 failures, omitted here):
```text
> web@0.1.0 test
> vitest run --configLoader native --pool threads

 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 ❯ src/app/stories/new/[draftId]/actions.test.ts (4 tests | 4 failed) 36ms
   × switches subscription {} to local and retries 27ms
   × switches subscription { model: 'opus', effort: 'high' } to local and retries 4ms
   × switches subscription {} to free OpenRouter and retries 2ms
   × switches subscription { model: 'opus', effort: 'high' } to free OpenRouter and retries 1ms
 ❯ src/lib/ai/claude-bridge.test.ts (28 tests | 21 failed) 80189ms

 FAIL  src/lib/ai/claude-bridge.test.ts > Round 4 lifetime regressions > recovers dead instances without touching a live instance
AssertionError: expected [ 'dead', 'live' ] to not include 'dead'

 FAIL  src/lib/ai/claude-bridge.test.ts > Round 4 lifetime regressions > refuses a linked prompts directory
AssertionError: expected [Function] to throw an error

 FAIL  src/lib/ai/claude-bridge.test.ts > Round 4 lifetime regressions > registers SIGHUP and only shuts down once
AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times

 FAIL  src/lib/ai/claude-bridge.test.ts > Round 4 lifetime regressions > never tree-kills a child after exit
TypeError: lifecycle.track is not a function

 FAIL  src/lib/ai/claude-bridge.test.ts > Round 4 lifetime regressions > does not end a successful response again when prompt unlink fails
AssertionError: expected +0 to be 1 // Object.is equality

 FAIL  src/app/stories/new/[draftId]/actions.test.ts > switches subscription {} to local and retries
 FAIL  src/app/stories/new/[draftId]/actions.test.ts > switches subscription { model: 'opus', effort: 'high' } to local and retries
AssertionError: expected { pitch: 'A story', …(11) } to not have property "subscriptionChoice"

 FAIL  src/app/stories/new/[draftId]/actions.test.ts > switches subscription {} to free OpenRouter and retries
 FAIL  src/app/stories/new/[draftId]/actions.test.ts > switches subscription { model: 'opus', effort: 'high' } to free OpenRouter and retries
AssertionError: expected { pitch: 'A story', …(11) } to not have property "subscriptionChoice"

 Test Files  2 failed | 176 passed (178)
      Tests  25 failed | 2244 passed (2269)
   Start at  00:56:27
   Duration  80.71s (transform 20.95s, setup 0ms, import 59.73s, tests 101.68s, environment 29ms)
```
The remaining 16 bridge failures reported `Error: Test timed out in 5000ms.` The exact complete runner output was not saved; this is a deviation from the handoff's request to paste it in full. No inference is made about the cause of the bridge failures.


## Round 2

**Result: partly done.** Added the version-1 configuration parser/loader, source selection and a preliminary read-only preflight, plus configured universe options and severity overrides. This is **not** complete configured import support, and no tasks were checked off. Do not run the current scripts against a configured campaign: the scripts and write path still bypass the new preflight.

**Files and interface map:**
- `apps/web/src/lib/import/campaign-import-config.ts:25`: `campaignImportConfigSchema`; `:59` `CampaignImportConfig`; `:62` `loadCampaignImportConfig`; `:75` `loadExtraPublicRules`; `:85` `matchesCampaignSelector`. Explicit configuration read errors do not fall back. Registry and resolution settings, source selectors, source IDs, duplicate IDs/paths and the gated ladder cause tags are checked; external realpaths are restricted to the campaign parent. Invalid severity IDs are checked during preflight.
- `apps/web/src/lib/import/campaign-plan-types.ts:6`: `SourcePartition`; `:10`: `PreparedCampaignImport`.
- `apps/web/src/lib/import/campaign-preflight.ts:14`: `composeConfiguredAudience` is the exact body reserved for job 2 and currently throws `configured_audience_not_ready`; `:49`: `preflightCampaign(folder, options)` loads selected sources and configuration, hashes them, validates chapters and returns a preliminary plan. **The plan's `contents`, `extraRules` and `chapters` are sensitive raw inputs, not audience-approved public payloads.** `audienceReady` is false in configured mode, but callers are not yet forced to call the stub; future script/write integration must enforce the boundary and never print or persist raw plan contents.
- `apps/web/src/lib/import/universe-builder.ts:37`: `configuredUniverseOptions`; `:42`: `applyCampaignRuleSeverityOverrides`, preserving the existing rule ID builder.
- `apps/web/src/lib/import/campaign-folder.ts`: legacy folder reader now derives rule files from already-read Markdown, while retaining the required rules-directory check. `campaign-preflight-config.test.ts` compares the real legacy folder inputs and covers configured parsing, exclusions, extra rule loading, empty/malformed transcript, missing extra file, unknown severity and fail-closed audience stub. Existing import tests were not edited.

**Incomplete / deviations:** This preliminary plan does not contain all requested parsed sheets/entities, sink payload validation, per-table intended counts, supplied-versus-created target flag, or a deeply immutable structure. Configured chapters and severity IDs are derived before the future audience partition; they must not be treated as safe public results, and job 2 must partition before constructing any public sink. Source hashes for Markdown are over decoded UTF-8 strings rather than the exact original bytes; this can differ for invalid UTF-8. External sources and selected symlink/realpath and all malformed settings need additional adversarial tests. Unmatched selector diagnostics are missing. `campaign-folder.ts` configured selection is implemented inside preflight rather than in the folder module. No checkboxes were ticked: 1.1's full validation coverage and 1.2's complete contract and script wiring are not demonstrated. Round 3 must complete integration and checks; job 2 must replace the audience seam only after Manager review. The no-migration target race remains unresolved. No owner decision is requested.

**Checks:**

`npm test -- --configLoader native --pool threads src/lib/import` (exit 0):
```text
> web@0.1.0 test
> vitest run --configLoader native --pool threads src/lib/import

 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  17 passed (17)
      Tests  183 passed (183)
   Start at  01:03:56
   Duration  6.63s (transform 1.57s, setup 0ms, import 3.40s, tests 7.23s, environment 2ms)
```

`npm run typecheck` (exit 0):
```text
> web@0.1.0 typecheck
> tsc --noEmit
```

`openspec validate campaign-import-config` (exit 0):
```text
Change 'campaign-import-config' is valid
```

Full suite, run once (exit 1; totals as requested; run preceded the final stricter nested schema check):
```text
 Test Files  1 failed | 178 passed (179)
      Tests  1 failed | 2280 passed (2281)
   Start at  01:03:13
   Duration  10.01s (transform 11.87s, setup 0ms, import 37.73s, tests 24.68s, environment 23ms)
```
The failure was `src/lib/ai/claude-bridge.test.ts > Round 3 review regressions > settles and cleans up even if a child never closes`: `Error: Condition not reached` at `claude-bridge.test.ts:58:9`, called from `:278:74`. The bridge is outside this handoff and was not edited.

An initial test-file write used a path relative to the wrong working directory and failed with `Could not find a part of the path ...\apps\web\apps\web\src\lib\import\campaign-preflight-config.test.ts`; the file was then written to its intended location. The first import test run after adding it failed because the real-fixture comparison timed out after 5000 ms; increasing that test's timeout to 30000 ms produced the passing result above. Import scripts, database, model, network, build and git steps were skipped as instructed. OpenSpec status still reports 0 of 19 implementation tasks complete; its artifact `isComplete` refers only to planning artifacts. Independent review remains pending.

## Round 3

**Result: partly done.** Script preflight, locality and unused-target checks are wired; configured writes refuse before story creation while the audience stub stands. Configured universe creation is not wired because its public/private sink inputs do not yet exist; job 1 is not complete, and no task checkbox was ticked. The current audience builder's failing privacy canaries are a hard reason not to release the configured path.

**Wiring and usage:**
- `apps/web/scripts/dry-run-import.ts:10` calls `parseCampaignCli` and `preflightCampaign`; configured mode formats paths/counts only and exits 2 pending audience integration; legacy uses the existing report. `apps/web/src/lib/import/dry-run-report.ts` contains `formatConfiguredPreflight`.
- `apps/web/scripts/run-import.ts:20` checks the actual `clientEnv.NEXT_PUBLIC_SUPABASE_URL`, then preflights and calls `assertCampaignWriteReady` before creating a story or making a model call. `campaign-cli.ts:60` intentionally refuses every configured write, independent of `audienceReady`.
- `apps/web/src/lib/import/campaign-importer.ts:73` checks membership ownership and `stories.owner_id`, current and prior pin, `current_turn`, chapters, entities and turns; the importer repeats it immediately before first-pin RPC. A pinned-target message includes `first_universe_pin_refused` to preserve existing tests while explaining the condition. Separate reads are not a transactional lock; single-writer staging is still required.
- `campaign-cli.ts:64` builds created-story title, format and model-preset input; `run-import.ts` applies configured combat/regen settings only to a created story. The configured branch cannot execute while the safety gate stands. Supplied story IDs reject model flags in the argument parser. The legacy importer still sets campaign chapter format; preserving all supplied-target settings in configured mode remains to be integrated.
- `campaign-importer.ts:113` and its progress callback report phase and known universe IDs. `campaign-cli.ts:74` formats successful write counts, using `unknown` for unavailable private-version and usage counts; script failure output includes known IDs and labels partial counts unknown. No script-level mocked tests prove the complete orchestration or failure report yet.
- `campaign-preflight.ts:21` is the reserved `composeConfiguredAudience` stub. The wiring job must connect its resulting partition to preflight and must remove the configured refusal in `campaign-cli.ts:60` only after sink integration and privacy tests pass. `campaign-importer.ts:254` is the existing `createUniverse` call that still uses legacy inputs; `:300` is the legacy entity-block parsing site that needs the configured parser/partition. Neither configured universe options nor stable-ID overrides reach `createUniverse` yet; tests cannot honestly claim that acceptance check.
- `campaign-preflight.ts` now freezes plan objects/arrays (typed byte buffers are necessarily excluded), and records unmatched selectors. Tests cover traversal/absolute path rejection for in-folder selector/entity paths, absolute external paths and external realpath escape. Markdown digests remain hashes of decoded strings, as noted in round 2. No configured source partition or complete sink manifest was added.

Usage (from `apps/web`):
```text
npx tsx --require ./scripts/server-only-shim.cjs scripts/dry-run-import.ts [campaign-folder] [--config <path>]
npx tsx --require ./scripts/server-only-shim.cjs scripts/run-import.ts <owner-user-id> [campaign-folder] [existing-story-id] [--config <path>] [--allow-remote] [--model-preset local|hosted|claude] [--claude-model <name>] [--claude-effort <level>]
```

**Acceptance and remaining work:** Items 1–3 are wired, with isolated guard tests and unchanged legacy importer tests; script orchestration is not mocked end-to-end. Item 4 has a tested pure input helper and unreachable configured settings calls, but no integration proof. Item 5 is **not done**; job 2's actual public/private payload composition is required to pass options safely, so no placeholder that creates a universe from raw content was introduced. Item 6 has a tested count formatter and phase callbacks but no end-to-end failure accounting test or confirmed partial counts. Item 7 has frozen arrays and selector diagnostics plus basic path tests; complete adversarial source validation/digest coverage remains outstanding. The readonly plan has sensitive raw inputs and must not be used as public output. No owner question is necessary; Manager should arrange completion, independent review and resolution of the privacy canaries before any import.

**Checks:**

Focused final tests (exit 0):
```text
> web@0.1.0 test
> vitest run --configLoader native --pool threads src/lib/import/campaign-cli.test.ts src/lib/import/campaign-target-eligibility.test.ts src/lib/import/campaign-preflight-config.test.ts src/lib/import/campaign-importer.test.ts

 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  4 passed (4)
      Tests  58 passed (58)
   Start at  01:12:59
   Duration  7.22s (transform 441ms, setup 0ms, import 979ms, tests 6.91s, environment 1ms)
```

All import tests (exit 1; no existing tests edited):
```text
> web@0.1.0 test
> vitest run --configLoader native --pool threads src/lib/import

 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 ❯ src/lib/import/campaign-audience.test.ts (21 tests | 6 failed) 29ms
     × inline tail 5ms
     × fenced marker 1ms
     × inline code marker 0ms
     × nested quote 1ms
     × table without leading pipes 1ms
     × whole heading piece 2ms

 Test Files  1 failed | 18 passed (19)
      Tests  6 failed | 217 passed (223)
   Start at  01:12:07
   Duration  10.18s (transform 2.52s, setup 0ms, import 5.56s, tests 10.71s, environment 3ms)
```
The runner also printed the six individual failure stacks: inline tail, fenced marker and inline code marker contained their private canaries in public output; nested quote and table cases lost public neighbour text; whole heading piece returned three private pieces where the test expected one. These tests/files belong to the concurrent audience builder and were not edited. Full stacks are omitted here; this falls short of the handoff's request to paste all output.

Full suite (one run, exit 1; before final report-helper extraction):
```text
> web@0.1.0 test
> vitest run --configLoader native --pool threads

 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 ❯ src/lib/import/campaign-audience.test.ts (21 tests | 6 failed) 28ms
     × inline tail 6ms
     × fenced marker 1ms
     × inline code marker 1ms
     × nested quote 1ms
     × table without leading pipes 1ms
     × whole heading piece 2ms

 Test Files  1 failed | 181 passed (182)
      Tests  6 failed | 2316 passed (2322)
   Start at  01:12:07
   Duration  10.42s (transform 15.06s, setup 0ms, import 42.80s, tests 25.52s, environment 20ms)
```
The same six individual stacks were printed and omitted as above.

Latest typecheck (exit 1; concurrent bridge work, not edited here):
```text
> web@0.1.0 typecheck
> tsc --noEmit

src/lib/ai/claude-bridge.test.ts(276,80): error TS2304: Cannot find name 'until'.
src/lib/ai/claude-bridge.test.ts(284,11): error TS2304: Cannot find name 'eventually'.
src/lib/ai/claude-bridge.test.ts(296,84): error TS2304: Cannot find name 'eventually'.
src/lib/ai/claude-bridge.test.ts(302,11): error TS2304: Cannot find name 'eventually'.
src/lib/ai/claude-bridge.test.ts(308,11): error TS2304: Cannot find name 'eventually'.
src/lib/ai/claude-bridge.test.ts(316,11): error TS2304: Cannot find name 'eventually'.
src/lib/ai/claude-bridge.test.ts(324,28): error TS2304: Cannot find name 'eventually'.
src/lib/ai/claude-bridge.test.ts(331,85): error TS2304: Cannot find name 'eventually'.
src/lib/ai/claude-bridge.test.ts(341,11): error TS2304: Cannot find name 'eventually'.
src/lib/ai/claude-bridge.test.ts(364,13): error TS2304: Cannot find name 'eventually'.
src/lib/ai/claude-bridge.test.ts(371,84): error TS2304: Cannot find name 'eventually'.
```
An earlier typecheck passed before the concurrent bridge change. Earlier in this round, an initial import run reported three concurrent heading-parser failures and two importer message expectations; the importer message was fixed, and the focused importer tests passed unedited afterward. The first typecheck identified two `exactOptionalPropertyTypes` errors in the new scripts; both were fixed before the subsequent passing typecheck.

`openspec validate campaign-import-config` (exit 0):
```text
Change 'campaign-import-config' is valid
```

No import script, database, model, network, build or git step was run. Independent review remains pending.
