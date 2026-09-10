## Context

**Prompt.** `turn-modes.ts` has one system prompt per mode (`freeformSystemPrompt`, `actionSystemPrompt`, …), each ending with `...policyAndRulingLines(story)` — a shared tail that appends content-rating, conflict-policy, and pacing lines, then (when present) the Gatekeeper-ruling lines, then `UNTRUSTED_CONTENT_PREAMBLE`. `TurnModeStoryContext` carries `contentRating`, `conflictPolicy`, `pacing?`, `gatekeeperRulings?`, `turningPointEligible?`. `buildTurnContext` in `turns.ts` reads `turn_config` as opaque jsonb via `readToneDirectives` / `readPacing` (optional-key accessors, no shape assertion), assembles `TurnContext`, and passes the mode context into `mode.systemPrompt(...)`.

**Import.** `run-import.ts` reads `OGFile.md` + `entities/characters/*.md` and calls `importCampaign(owner, storyId, { transcript, characterSheets })`. `importCampaign` calls `createUniverse(owner, { name, entitySchema, progressionModel, progressionConfig })` — it does **not** pass `canonBible` or `validationRules`, so `universe_versions.canon_bible_summary` / `.canon_bible_rules_only` / `.validation_rules` are null/empty. `createUniverse` *already accepts* `canonBible` (a free-form `Record`) and `validationRules`, and already runs `compressCanonBible` (two `summarizer` model calls) at publish when `canonBible` is given.

**Turn-time canon.** `resolveUniverseContext` → `resolveCanonBibleText(canonCompression, summary, rulesOnly)` returns the summary or rules-only JSON per `context_policy.canon_compression`, else null. `canon_compression: 'full'` currently resolves to **null** (no raw-bible column). NarutoLarp's imported version has `canon_compression` at its default.

**Choices.** `assembleContext` builds a "Player actions" section from `submissions` (`entityName` + `content`). There is no separate "the choices this round" framing, and the mode prompts do not ask for one.

Constraints: no engine branch on genre/universe/media type — the format tail keys on `chapter_format` value only; every AI call names a role and Zod-parses (no new call here — the format tail is prompt text; the import's canon compression is `createUniverse`'s existing `summarizer` calls); new persisted state gates through `story_members` (there is none — `turn_config` is an existing column).

## Goals / Non-Goals

**Goals:**
- A `campaign`-format story generates chapters shaped like `UNIVERSAL_STORY_GM_PROMPT.md`: player-choices echo, Reality Check, per-PC sections, `## STATUS` + what-moved/open-threads, `## Options`, full length.
- The structural requirements are one shared tail, appended identically to every mode, gated only on `chapter_format`.
- An imported campaign's narrator and Gatekeeper actually get the campaign's canon and house/progression rules.
- The player-choices block has real source data (character + submitted action) in the assembled context.
- Zero migration; `standard`-format stories are byte-identical to today.

**Non-Goals:**
- Fixing weak-local-model prose degeneration (model-capacity ceiling; narrator-model upgrade is separate).
- Auto-running `image_prompt_queue`.
- Changing extraction targets or the extraction pipeline.
- A general canon-bible authoring UI.
- Retroactively reformatting existing chapters.

## Decisions

### D1. `turn_config.chapter_format` — a new optional key, read like `pacing`

`'standard'` (default / absent) or `'campaign'`. `turns.ts` gets `readChapterFormat(turnConfig): 'standard' | 'campaign'` alongside `readToneDirectives` / `readPacing`. `createStory` and the story-settings form accept it (owner/GM); the import sets it to `'campaign'`. No column, no migration — `turn_config` is opaque jsonb already carrying `tone_directives`, `pacing`, and the active-mode key.

### D2. The structural block is a shared prompt tail, appended in `policyAndRulingLines`

`TurnModeStoryContext` gains:
- `chapterFormat: 'standard' | 'campaign'`
- `participants: { name: string }[]` — the characters whose submissions are in this turn (from `context.entities` filtered to submitting entity ids)
- `resourceLabel: string | null` — the universe's tracked resource for the STATUS table (e.g. `"Chakra"`), derived from the pinned universe version's entity schema: the first `resource`-type field's label on the `character` entity type, or null when there is none

At the end of `policyAndRulingLines`, before `UNTRUSTED_CONTENT_PREAMBLE`, when `chapterFormat === 'campaign'`:

```
'',
'## Required chapter structure (campaign format)',
'',
'Open the chapter with:',
'',
'**Player choices, this round:**',
'- **<name>:** "<their submitted action>"   (one line per player character this turn)',
'',
'Then a Reality Check. For each character action above, answer "Can they do',
'this?" — yes / yes, with limits / partially / no — with in-fiction reasoning.',
'Where a Gatekeeper ruling for that action is listed below, that ruling IS the',
'Reality Check answer; render it in this shape.',
'',
'Then one section per player character who acted this turn, headed:',
'  ## <ordinal>. <a short scene title> — <character name>',
'',
'End the chapter with a status block:',
'',
'## STATUS',
'',
'| PC | <resource label, or "Condition" if none> | Condition | Location | This chapter |',
'|---|---|---|---|---|',
'(one row per player character who acted this turn)',
'',
'**What moved:** <one or two sentences on what changed>',
'**Open threads:** <the unresolved situations going forward>',
'',
'Then options:',
'',
'## Options',
'',
'For each player character who acted this turn, give 2–4 numbered options for',
'what they could do next. Each option is a concrete action plus one clause on',
'what it risks or costs, grounded in that character\'s current state and the',
'open threads above. Never end with an open "what do you do?".',
'',
'Write a full chapter — roughly 1500–3000 words. Do not stop short, and do',
'not omit any of the sections above.',
```

`resourceLabel` substitutes into the STATUS header; when null the column header is `Condition` and the row has one fewer distinct column (the prompt phrasing handles both).

The existing Gatekeeper-ruling lines in `policyAndRulingLines` stay, but their lead-in is reworded to "these are the Gatekeeper's rulings; on a campaign-format chapter they are your Reality Check answers" — one string, no branch beyond the `chapterFormat` check that gates the whole block.

*Alternative considered:* a new `campaign` turn mode in the dispatch table. Rejected — the structure is orthogonal to mode (a campaign story can still run `action` vs `scene` turns), and a mode would fork six prompts. A tail keyed on one config value is the dispatch-discipline-consistent choice.

*Alternative considered:* put the structure in the user prompt (`assembleContext`). Rejected — it is an instruction to the narrator about *how to write*, which is what the system prompt is for; the user prompt is state + player content.

### D3. `assembleContext` renders a player-choices section

`AssembleContextInput.submissions` already carries `{ entityName, content }`. Add, in the turn section, before/near "Player actions":

```
## Player Choices This Turn
- <entityName or "Unassigned">: <content>
```

Pure, one more `untrustedSections` block, no new input field (the data is already in `submissions`). The `standard` format ignores it in practice (the prompt does not ask for an echo) but it is harmless context; the `campaign` prompt's player-choices instruction has this to render from.

*Alternative considered:* a distinct `playerChoices` input separate from `submissions`. Rejected — it is the same data; `submissions` already has name + content.

### D4. Import passes `canonBible` + `validationRules` to `createUniverse`

- `run-import.ts` additionally reads `rules/universe.md`, `rules/house-rules.md`, `rules/progression.md` from the campaign folder (best-effort — a missing file is skipped, not fatal) and passes them in `CampaignFolderContents.rulesFiles: Record<string, string>`.
- `campaign-importer.ts`: `buildCampaignCanonBible(rulesFiles)` → `{ universe_canon: <universe.md text>, house_rules: <house-rules.md text>, progression_rules: <progression.md text> }` (a plain `Record<string, unknown>` — exactly what `createUniverse.canonBible` takes and `compressCanonBible` stringifies). `buildCampaignValidationRules(rulesFiles)` → a `Rule[]` where each entry is `{ id: 'campaign.house.<slug>' | 'campaign.progression.<slug>', source: 'user', check: <the rule text>, severity: 'warn' }` — the house/progression rules split into checkable statements. For NarutoLarp this is an editorial mapping of the documented rules (the Reality Check rule, progression gating, awakening-only-on-near-death, stakes/permanence, consistency checks) into `check` strings, the same kind of judgment `universe-builder.ts`'s cause-tag mapping already makes — declared, not NLP-extracted.
- `importCampaign` calls `createUniverse(owner, { …, canonBible: buildCampaignCanonBible(rulesFiles), validationRules: buildCampaignValidationRules(rulesFiles) })`. `createUniverse` runs its two `summarizer` calls to produce `canon_bible_summary` / `canon_bible_rules_only`.
- `createStory` in `importCampaign`'s path (or `run-import.ts`) sets `turn_config.chapter_format = 'campaign'`.

**The "campaign-import is AI-free" tension:** the `campaign-import` spec's determinism is about the *parsers* (dry-run report, chapter/sheet/status parsing) — design D4 of that change. The universe-version publish has *always* been the one place `createUniverse` may call a model (canon compression), for every universe. Passing `canonBible` opts an imported universe into that same existing step. The spec delta makes this explicit ("the only model step is the canon-bible compression that universe-version creation already performs"). The AI-free parsers are untouched.

*Alternative considered:* store the raw rules text in a new `canon_bible_full` column and add a `canon_compression: 'full'` render path in `resolveCanonBibleText`. Rejected for now — it is a migration plus a turn-loop change to serve a case the existing compression already covers; deferred as a possible follow-up if compression output proves lossy for rules.

### D5. Failure behavior

| Path | Behavior |
|---|---|
| `readChapterFormat` on malformed / absent `turn_config` | returns `'standard'` — no throw |
| A campaign-format turn whose narrator ignores a required section | Not enforced by the engine (it is prompt guidance); a capable model complies, a weak one may not — same trust model as every other prompt instruction. The validator loop and extraction operate on whatever prose comes back, unchanged. |
| Import: a `rules/*.md` file missing | that key is omitted from `canonBible`; `createUniverse` still runs, with a smaller bible. Not fatal. |
| Import: `compressCanonBible`'s `summarizer` call fails to parse after retry | `createUniverse` already catches `StructuredOutputError` per variant and stores `null` for that variant (existing behavior) — the import still completes; the universe just has one or both compressed variants null, exactly as a research universe would on the same failure |
| Import: a non-parse error from the `summarizer` call | propagates out of `createUniverse` and fails the import — unchanged from today's `createUniverse` contract |
| `assembleContext` player-choices section with zero character submissions | renders an empty/"(none)" line, like the existing "Player actions" section |

No new persisted state → no RLS section. No new AI role — the format tail is prompt text; the import's model calls are `createUniverse`'s pre-existing `summarizer` role.

## Risks / Trade-offs

- **[A weak narrator model won't produce the full structure even when asked]** → Explicit Non-goal. The tail keeps a capable model on rails and gives extraction a `## STATUS` table to read; it cannot fix a 14B quant looping on itself. The value for local users is "chapters have the right skeleton when the model can hold it"; the fix for prose quality is the documented narrator-model upgrade.
- **[`buildCampaignValidationRules` is an editorial hand-mapping, not derived]** → Same trade-off `universe-builder.ts`'s cause-tag list already makes and documents. The rules are few and stable; a heuristic parser would just re-encode the same judgment less legibly. If a second campaign is imported with different rules files, this function needs a corresponding mapping (or a generalization) — noted for that change, not this one.
- **[Longer chapters cost more tokens per turn]** → A campaign-format chapter is ~2–4× the length of a terse `standard` one. That is the intended output for this campaign; the token budget in `assembleContext` bounds the *input*, not the generation length. Cost visibility (`usage_log`) already surfaces it.
- **[Passing `canonBible` on import adds two `summarizer` calls to a previously AI-free flow]** → Bounded (two calls, once, at import time), and it is the *same* step every research universe runs. The alternative (raw-bible column + `'full'` path) is more machinery for arguably worse output.
- **[The STATUS-table resource column depends on the schema having a `resource` field]** → NarutoLarp's `character` type has a `chakra_pool` resource field, so `resourceLabel` resolves. A universe with no resource field gets `Condition` as the header and the prompt phrasing degrades gracefully — verified in the spec's "model with a ladder but no cause tags"-style tolerance.

## Migration Plan

1. No database migration. No `database.types.ts` change.
2. `turn-modes.ts`: `TurnModeStoryContext` gains `chapterFormat` / `participants` / `resourceLabel`; `policyAndRulingLines` appends the campaign structural tail when `chapterFormat === 'campaign'`; reword the Gatekeeper-ruling lead-in.
3. `turns.ts`: `readChapterFormat`; `buildTurnContext` resolves `participants` (submitting entities) and `resourceLabel` (first `resource` field label on the `character` type from the pinned schema, else null) and passes them into the mode context.
4. `context.ts`: `assembleContext` renders the "Player Choices This Turn" section.
5. `campaign-importer.ts` + `universe-builder.ts`: `buildCampaignCanonBible`, `buildCampaignValidationRules`; `CampaignFolderContents.rulesFiles`; `importCampaign` passes `canonBible` + `validationRules` and sets `chapter_format = 'campaign'`.
6. `run-import.ts`: read the three `rules/*.md` files, pass them in.
7. `createStory` input + story-settings form: `chapterFormat` (owner/GM, default `standard`).
8. Docs: `turn-loop.md` / `turn-modes.md` — the chapter-format tail; `schema-system.md` or `campaign-import.md` — import now carries the canon bible.
9. **Rollback:** every change is additive. Revert the tail append and `readChapterFormat` returns `standard` for everyone; `standard`-format stories were never affected. An imported universe that already ran compression keeps its (valid) canon-bible variants — harmless if the import code is reverted.
10. Verify: `apps/web` `npm test` / `typecheck` / `build`; docs build; a fresh local NarutoLarp re-import producing a universe version with non-null `canon_bible_*` and non-empty `validation_rules` and a story with `turn_config.chapter_format = 'campaign'`; a replayed turn 47 whose assembled narrator prompt (inspected via a debug log or the baseline page) contains the campaign structural tail and a player-choices section.

## Open Questions

- **Should `standard` stories also get a lighter structural nudge** (e.g. "end with a short status line and 2–3 options")? Kept out — `standard` is "exactly today" by decision, and the Options/STATUS shape is what the campaign format is *for*. A middle tier could be a later value.
- **Generalizing `buildCampaignValidationRules` beyond NarutoLarp** — deferred to whenever a second campaign import lands; this change wires the mechanism with the one mapping that exists.
