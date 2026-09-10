## Why

A campaign like NarutoLarp was played against the full `UNIVERSAL_STORY_GM_PROMPT.md` shape: every chapter opens with the round's player choices and a Reality Check, has a titled section per participating PC, and ends with a `## STATUS` table and a `## Options` block of numbered next-actions. StoryForge's `freeform` narrator prompt is eight generic rules — write prose, address every action, don't contradict state — and produces none of that structure. The first in-app turn on the imported NarutoLarp story (chapter 47) came out as a ~1 KB fragment with no player-choices block, no Reality Check, no STATUS table, no Options, and no per-PC headers, so it also had nothing for extraction to pull and sits permanently `pending`.

Two things compound it: campaign import leaves `canon_bible_summary` / `canon_bible_rules_only` / `validation_rules` **null** on the universe version (`universe-builder.ts` builds only the entity schema and progression config), so the narrator and Gatekeeper get no canon bible and no house/progression rules; and the turn loop never echoes the submitted player choices into the chapter context, so even a structure-aware prompt cannot render a "Player choices, this round:" block.

## What Changes

- **A story-level chapter-format setting.** A new optional `turn_config.chapter_format` value (`standard` — the current behavior — or `campaign`). When `campaign`, every registered turn mode's narrator system prompt gains a required structural section (appended in the shared tail, alongside the existing policy/gatekeeper lines, with no branch on mode, genre, universe, or media type):
  - **Open with the round's player choices** — a `**Player choices, this round:**` list, one line per submitting character, quoting the submitted action.
  - **Then a Reality Check** — for each character action, `Can they do this?` answered as yes / yes-with-limits / partially / no with in-fiction reasoning. When the Gatekeeper ran (per `gatekeeper`), its verdict for that action **is** the Reality Check answer, rendered in that shape rather than as a separate "reflect the ruling" instruction.
  - **A titled section per participating PC** — `## <numeral>. <title> — <Character name>`.
  - **End with a `## STATUS` table** — one row per participating character (Character, the universe's tracked resource, Condition, Location, "This chapter"), followed by `**What moved:**` and `**Open threads:**` lines.
  - **End with a `## Options` block** — 2–4 numbered choices per participating PC, each with a one-clause risk/cost, each grounded in that character's tracked `data` and the chapter's open threads; never an open "what do you do?".
  - **A length target** — a full chapter (roughly 1500–3000 words), with an explicit instruction not to stop short.
- **Campaign import populates the canon bible and validation rules.** The importer reads the campaign folder's rules files (`rules/universe.md`, `rules/house-rules.md`, `rules/progression.md`) and passes their content as `canonBible` and a derived `validationRules` array to `createUniverse`, which already compresses a canon bible into its `summary` / `rules_only` variants at publish time. Imported campaigns get a real canon bible and rule set; the deterministic *parsers* stay AI-free — the one AI step is the universe-version publish's canon compression, which `createUniverse` already performs for every research-built universe.
- **The turn loop carries the submitted player choices into chapter context.** `assembleContext` gains a per-submission "choice line" (the character name and the submitted action text) rendered into the prompt, so the `campaign` format's player-choices block has source data.

## Capabilities

### New Capabilities
- `chapter-format`: The story-level `standard` / `campaign` chapter-format setting and the structural requirements the `campaign` format imposes on a chapter — player-choices echo, Reality Check, per-PC sections, `## STATUS` table with what-moved / open-threads, `## Options` block, and a full-chapter length target — applied uniformly across every turn mode through the shared narrator-prompt tail.

### Modified Capabilities
- `campaign-import`: The "Universe and version created from campaign rules" requirement additionally requires the importer to populate the universe version's canon-bible content and validation rules from the campaign's rules files, not only its entity schema and progression config.
- `context-assembly`: The "Context assembly contents" requirement adds the submitted player choices for the current turn (character + action text) as an explicit rendered part of the prompt, so a chapter can echo them.
- `turn-loop` / `turn-modes-extended`: The narrator prompt for a turn on a `campaign`-format story carries the structural requirements above, appended to every mode's prompt through the shared tail. The freeform and extended-mode requirements otherwise stand — this is an additive tail, not a mode change.

## Impact

- **`apps/web/src/lib/engine/turn-modes.ts`**: `policyAndRulingLines` (or a new sibling appended in the same place) emits the `campaign`-format structural block when the story's `chapter_format` is `campaign`; `TurnModeStoryContext` gains `chapterFormat` and `participants` (the characters whose actions this turn) and `resourceLabel` (from the universe schema, e.g. "Chakra"); the Gatekeeper-ruling lines are re-worded so a `campaign`-format prompt frames them as the Reality Check.
- **`apps/web/src/lib/engine/turns.ts`**: `buildTurnContext` reads `turn_config.chapter_format` (opaque-jsonb accessor, like `readPacing`), resolves the participant list and resource label, and passes them to the mode prompt; `assembleContext` input gains the player-choices lines.
- **`apps/web/src/lib/engine/context.ts`**: `assembleContext` renders a "Player choices this turn" section (character + action) in the turn section; pure, no new branch.
- **`apps/web/src/lib/import/universe-builder.ts`** + **`campaign-importer.ts`**: a `buildNarutoLarpCanonBible(rulesFiles)` that assembles `{ universe, houseRules, progression }` from the passed file contents, and a `buildNarutoLarpValidationRules()` returning the house/progression rules as `Rule[]` (`source: 'user'`); `importCampaign` passes both to `createUniverse`. `CampaignFolderContents` gains the rules-file contents (the caller already reads the folder).
- **`apps/web/src/app/stories/new/`** and story settings: a control to set `chapter_format` (default `standard`; import sets `campaign`).
- **Docs**: `docs/docs/architecture/turn-loop.md` and `turn-modes.md` — the chapter-format tail; `campaign-import.md` (or `schema-system.md`) — import now carries the canon bible.
- **No migration.** `turn_config` is opaque jsonb; the new key rides it. No new AI role. No engine conditional on genre, universe, or media type — the format tail is keyed on `chapter_format` value only, appended identically for every mode.

## Non-goals

- **Not fixing weak-local-model prose degeneration.** Chapter 47's repetition loops (`"I understand you are not here because you wanted to be"` three times) are a model-capacity ceiling on `qwen3-14b-q4` for the `narrator` role. A structural prompt keeps a capable model on rails; it does not make a 14B quant write a coherent 2500-word chapter. The narrator-model upgrade path is a separate concern (already documented in `local-deployment.md`).
- **Not auto-running the image-prompt pipeline.** `image_prompt_queue` exists; wiring a scheduler to it is out of scope. The `campaign` format does not require inline image prompts.
- **Not changing extraction.** Extraction targets per mode are unchanged; a `campaign`-format `## STATUS` table gives the extractor more to work with, but the extraction pipeline itself is untouched.
- **No general canon-bible authoring UI.** Import reads the campaign's rules files; a hand-created universe still supplies its canon bible through the research pipeline or the existing `createUniverse` input.
- **No retroactive reformat.** Chapters generated before this ships (including the broken chapter 47) are not rewritten; the owner archives/purges 47 and replays it under the `campaign` format.
- Phase: **Phase 8 (Polish)** — it refines the Phase 7 turn-mode prompts and the Phase 3 campaign import; no new phase mechanics, no work from a later phase.
