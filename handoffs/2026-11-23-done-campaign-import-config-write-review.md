# Done: campaign-import-config write-path review (privacy review part 2)

Reviewer: Claude Opus (subagent). Author under review: Claude Sonnet builder. Date: 2026-11-23.
Part 1 (audience split) is in `2026-11-23-done-campaign-import-config-audience-review.md` and was not redone.

## Verdict

**REQUEST CHANGES** (one fix-now item). With item 1 fixed, the path is approvable for the local HunterXHunterLarp run; nothing else blocks tonight.

Fix-now list:

1. Pass an explicit `contextPolicy` to `createUniverse` in `apps/web/src/lib/import/campaign-importer-configured.ts:93-98`. Recommended: `{ ...DEFAULT_CONTEXT_POLICY, canon_compression: 'summary' }`, or `'rules_only'` for parity with legacy. Never leave it absent: absent resolves to `'full'` (see Q5b). Ideally read it from the campaign config, defaulting to `'summary'`. Add one test asserting the policy passed.

## Scope honesty

- Ran only these: `npx vitest run src/lib/import`, `npm run typecheck`, the offline dry run, and throwaway scripts in the scratchpad `review-write/` folder.
- No import run, database, model, network or build commands. No `.env*` read.
- **Deviation:** I also ran read-only `git diff` and `git show HEAD:<file>` to tell this builder's edits apart from earlier work and to check for mojibake at HEAD. Nothing was written to git.
- No private text is quoted below. Hits are cited by path and line only.

## Ranked findings

| # | Severity | Location | Finding | Mark |
|---|---|---|---|---|
| 1 | safety (leak risk) | `apps/web/src/lib/import/campaign-importer-configured.ts:93-98` | No `contextPolicy` is passed. The stored default resolves to `'full'`. For `'full'`, `turns.ts:1575-1603` / `resolveCanonBibleText` (`:1653`) gives null public canon text, because no full variant is stored, and puts verbatim private `canon_documents` (about 111k chars) into every GM prompt. That drops public canon from prompts, overflows the 24k-token context budget, and maximises the risk of secrets spilling into generated prose. Legacy passes `rules_only` (`campaign-importer.ts:262`). Changing it after import needs a new universe version and a repin. | **fix-now** |
| 2 | data loss / partial state | `campaign-importer-configured.ts:106-139`; `apps/web/scripts/run-import.ts` (createStory before importer) | No transaction or rollback. A failure after the pin (entities, chapters, supplemental sync) leaves a pinned, half-filled story; a retry is refused by `assertUnusedCampaignTarget` / the pin RPC. A failure before the pin leaves an orphan story, and a failure of the pin itself leaves an orphan universe. Offline validation passed (83 entities, 0 invalid), so the risk tonight is low. Recovery: create a fresh story and rerun. Never delete the partial one without owner approval. | later (document recovery in runbook) |
| 3 | safety (config drift) | `run-import.ts` `--story-id` branch vs `campaign-importer.ts:269` | With `--story-id`, the configured path never applies `storyDefaults.chapterFormat`, `combatPause` or `resourceRegen`. Legacy calls `setChapterFormat`. The default (create-story) path is fine: `campaign-cli.ts:72-79` plus `setCombatPause`/`setResourceRegen`. | later (tonight: do not use `--story-id`) |
| 4 | safety | `apps/web/src/lib/engine/universes.ts:175-245` | `compressCanonBible` returns a null summary or rulesOnly variant when structured output fails, and the resolver then falls back to verbatim `canon_documents`. So even with fix 1, a failed compression silently restores the `'full'` behaviour for private canon. No Ollama `num_ctx` is set anywhere in `src/lib/ai`. A 111k-char (about 28k-token) private input may be truncated by a local model's default context, giving a partial or failed summary. The CLI should warn when a variant is null. | later / owner check (inspect `universe_version_private` variants after the run) |
| 5 | test gap | `campaign-importer-configured.test.ts:122-149` (blob built about :129-137) | The canary is real (see Q2). Not covered: universe name, other `createUniverse` options and `progressionConfig` in the public blob; a "private section is the last section of the file" fixture; the `contextPolicy` argument; reporting of a partial failure after the pin; chapter format on `--story-id`. | later |
| 6 | constraint / design | `character-sheet-sections` `table_secret` (design.md:155) | Matches decision 9 and R-005 (see Q5a). Risk: metagaming by the generator, and a future true GM secret written under a sheet "Secret" heading without a GM-private marker would publish. | later |
| 7 | nit | `apps/web/src/lib/import/campaign-importer.ts:53,60` (14 occurrences in file); `apps/web/src/lib/engine/universes.ts:161` | Mojibake (double-encoded UTF-8 punctuation) in the working tree, 0 at HEAD. It is in user-facing `NotOwnerError`/`AlreadyImportedError` strings and inside the summarizer system prompt. campaign-importer.ts mtime 01:43 (near the configured file at 01:48), so likely this builder; universes.ts mtime 2026-11-22 19:59, so an earlier change. Cosmetic, not functional. | later |
| 8 | nit | `campaign-importer-configured.ts:116-132` | Imported chapters get `extraction_status` complete, but `memory_status` stays `'pending'` with no queue row and no sweeper. That is correct for "no memory work queued", but the state is misleading. | later |
| 9 | nit | `run-import.ts:418` | Missing space before `\|\|phase` in an output string. | later |
| 10 | nit | `campaign-importer-configured.ts:149`; CLI summary | `historyRows` is inferred from `entries.length`, not read back. The CLI prints `usage_log=unknown`. Neither is incorrect, but neither is verified. | later |

## Q1. Can private text reach a player-readable sink?

**No leak found.**

The real `preflightCampaign` was run offline, and every public sink was serialised from the actual plan by `review-write/sink-leak.ts`. Each sink was grepped for:

- the GM-private markers;
- the "next if nobody acts" markers;
- distinctive lines from `GM.md`, `threads/**` and `entities/npcs/original.md` (1430 lines checked).

Per-sink marker counts (real output):

```
sink             gmPrivate  nextIfNobody  chars
canon                    0             0  100952
rules                    0             0  109689
entityNames              0             0    1776
entityData               0             0   96309
chapters                 0             0   11699
archive                 12             3  298035
images                   0             0     221
universeOptions          0             0     214
storyDefaults            0             0     116
private canon JSON chars: 110976   public canon JSON chars: 100952
approvals: 16  skipped: 13  unmappedSheets: 0
lines checked: 1430  hits: 23
```

All 23 phrase hits and the archive marker counts are false positives. I checked each one by path and line:

- **Six hits on line 5** of `entities/npcs/original.md`, `threads/clocks.md` and `threads/story-threads.md`. This is the shared `[C]/[C?]/[O]/[F]` tag-legend line, which also appears in public `canon.md`.
- **Canon hits at `canon.md:244, 338, 373`.** These match only the subject of a private heading, which is a public entity name. The heading body was stripped and did not match.
- **Archive marker occurrences.** These are lines that describe the marker convention, not private content:
  - `factions.md:3, 11, 171`
  - `locations.md:3`
  - `canon.md:3, 20`
  - `README.md:29-31, 43, 66`
  - `progression.md:57`
  - `extra-rules/universal-gm-rules-v2.md:224`
- **The "last section in file" case.** `rules/nen.md` ends with a section starting at line 410, and `rules/progression.md` at line 167. Neither leaked.
- **Images** are limited to the 5 public assets.

## Q2. Does the canary assert at the real sink arguments?

**Yes.**

How the test works:

- It builds a fixture folder with secrets in every pattern: whole file, heading, label paragraph, inline tail, list item, table row, label, sheet, transcript, an excluded image and a private image.
- It runs the real `preflightCampaign` and the real configured importer. Only supabase, `createUniverse` and `createEntity` are mocked.
- It serialises the actual mock call arguments: the `createUniverse` canonBible and validationRules, `createEntity` args, `chapters` inserts, `story_import_sources` and `story_import_assets` payloads, and storage uploads.
- It asserts no secret appears there and that every secret does appear in the private bible.

A leak at any of those call sites would fail the test. The gaps are listed in finding 5.

## Q3. Order and safety

**Met.**

- **Plan guard first** (`configured.ts:69-70`).
- **All entities validated before any write** (`:74-85`).
- **Target checked before the model call.** `assertUnusedCampaignTarget` runs at `:88`, before `createUniverse` at `:93-98`.
- **Target re-checked before the pin** (`:104`), then the pin at `:106`. `pin_first_universe_for_story` (migration `20261122000006`) is atomic and refuses a story that is pinned, was pinned before, or has chapters.
- **No extraction, memory or embedding work queued.** Chapters are inserted with extraction complete, there are no `extraction_queue` or memory-queue writes, and there are no triggers on `chapters`.
- **Plans cannot cross.** `selectCampaignImporter` routes by mode, and the configured importer throws `ConfiguredPlanRequiredError` on a legacy plan. Separation tests are at `test.ts:237-253`, order tests at `test.ts:168-208`.
- **Legacy path unchanged:** cannot be attributed cleanly. The `campaign-importer.ts` working-tree diff against HEAD mixes in earlier uncommitted work (`assertUnusedCampaignTarget`, `onProgress`, canon exceptions). I found no behaviour change to legacy routing beyond those and the mojibake (finding 7).
- **Private reads stay GM-gated.**
  - `load_private_universe_for_viewer` (migration `20261122000004:96-108`) requires owner/gm membership, the same owner, `inherits_private_universe`, and the current pin.
  - The pin sets `inherits_private_universe = true`.
  - The rules page uses `holdsRole(owner, gm)`.

## Q4. Constraints 3, 6 and 8

**Met.**

- **3 (entity_history):** entities go through the `create_entity_with_history` RPC. `historyRows` is inferred, not read back (nit 10).
- **6 (role, model_config):** canon compression uses the summarizer role, resolved from `story.modelConfig` (`configured.ts:93-98`). No hardcoded model strings.
- **8 (usage_log):** `createUsageRecorder(targetStoryId, ownerId)` is passed to `createUniverse`, so calls are recorded against the story. The CLI prints `usage_log=unknown` rather than a count (nit 10).

## Q5. table_secret and contextPolicy

### (a) table_secret vs decision 9 and R-005

- **What the rules say.** Design decision 9 (`design.md:155`) maps a sheet "Secret" section to a public `table_secret` field. R-005 (`HunterXHunterLarp/rulings-log.md:44-48`) says GM-only secrets are not written anywhere in the folder, so what remains is player-known (for example, a secret the players know but the characters do not).
- **What the code does.** It matches: character sheets are parsed from the public partition, and anything under a GM-private marker is still stripped first.
- **Risks:**
  - The generator sees `table_secret` and may let characters act on it (metagaming).
  - A future genuine GM secret written under "Secret" without a marker would publish.
- **Recommendation (later):** label the field in the prompt and the UI as "players know, characters do not". Add a preflight warning when a sheet Secret section is non-empty, so the owner confirms it is player-known.

### (b) contextPolicy: the options

- **`full`** (the effective default today, because none is passed). The public canon text resolves to null, since no full public variant is stored. The private canon is the verbatim `canon_documents`, about 111k chars or 28k tokens, sent on every GM-side call.
  - Every prompt goes over budget.
  - Public canon drops out of prompts.
  - The most raw GM text is placed next to generation, which raises the chance of secrets surfacing in player-visible prose.
- **`rules_only`.** Uses the compressed rules-only variants. This matches the legacy importer (`campaign-importer.ts:262`) and is the smallest and safest option, but it strips plot threads, clocks and NPC agendas, so the GM model loses story direction.
- **`summary`.** Uses compressed summaries of both public and private canon. It keeps the gist of threads and clocks within budget and with far less verbatim secret text.

**Recommendation: `summary`, fix-now.** It is a one-line change at `configured.ts:93-98`, preferably config-driven with `summary` as the default. `rules_only` is acceptable if the owner prefers parity with legacy. Both depend on compression succeeding (finding 4): after the run, check that the private summary variant is non-null.

## Q6. What could make the import fail or leave a half-written story

- **No rollback after the pin**, and no retry into the same story (finding 2). Recovery is a fresh story.
- **Orphans.**
  - The CLI creates the story before the importer validates, so a failure before the pin leaves an orphan story.
  - A failure of the pin itself leaves an orphan universe.
  - Low risk tonight, because offline validation was clean.
- **`--story-id`** skips the story defaults (finding 3). Use the default create path.
- **Compression on a local model** may truncate or return null (finding 4). The import does not fail, but private canon silently falls back to verbatim.
- **Offline validation** (`review-write/validate.ts`, real output):

```
entities 83, invalid 0, duplicate names 0
chapters 1, numbers [1]
storyDefaults {"title":"Hunter x Hunter LARP","chapterFormat":"campaign","combatPause":"before_first_blow","resourceRegen":"none"}
```

## Command output

`npx vitest run src/lib/import` (from `apps/web`):

```
 Test Files  23 passed (23)
      Tests  262 passed (262)
   Start at  01:56:50
   Duration  5.92s (transform 2.37s, setup 0ms, import 5.28s, tests 7.27s, environment 2ms)
```

`npm run typecheck`:

```
> web@0.1.0 typecheck
> tsc --noEmit
typecheck exit 0
```

Offline dry run (exit 0), header and counts:

```
Configuration: Hunter x Hunter LARP
Counts:
  chapters: 1
  characterSheets: 4
  entities: 83 (79 reference, 4 from sheets)
  campaignRules: 49   extraRules: 13   publicCanonSources: 6
  archive: 27   publicAssets: 5   privateDocuments: 55 pieces across 9 files
```

Scratch evidence (not project files):

- `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\review-write\sink-leak.txt`
- `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\review-write\validate.txt`
- `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\review-write\dryrun.txt`

## Open questions for the owner

1. Context policy: `summary` (recommended) or `rules_only` (legacy parity)?
2. Is every sheet "Secret" section in HunterXHunterLarp player-known? R-005 says yes. Confirm before the run.
