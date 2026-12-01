## Why

A review of an older campaign's chapters (played outside StoryForge) found its fight chapters easier to follow and more tense than ours. Five gaps in the current narrator prompt explain most of the difference:

- **Fights are split by character, not by phase.** The `campaign` chapter format forces one `## <ordinal>. <title> — <name>` section per participating character. A fight is one continuous exchange, so splitting it by character breaks positions and cause-and-effect across headings.
- **Stops have no budget.** `before_first_blow` asks for "at least two stops" with no maximum, and nothing says a throwaway fight (a random street thug) should end quickly. `turning_point` has no cap at all.
- **The automatic turning-point split overrides player-steered pauses.** Under fight-chapter-split, a single-submitter fight can end with the turning-point marker, and the system then generates a continuation that must fully resolve the fight with no player input. Under `before_first_blow` that removes the player's stops.
- **Fight narration invents mechanics.** The prompt never says to stay inside the story's own sheet. A story whose characters have no abilities yet, and which tracks tiredness only as Condition bands, can get made-up techniques and made-up costs.
- **Nothing stops the outcome leaking early.** Headings can name the result, and there is no end-of-fight verdict. The Voice Lab's hide-ahead fog does not cover headings, or the upcoming lines in the cinematic focus view, so a reader can see the result before it is spoken.

## What Changes

- **A fourth combat pause value, `opening_call`.** The narrator stops before the first blow, then resolves the fight in phases, stopping only at real turning points. It is a dispatch-table entry beside `never`, `turning_point` and `before_first_blow`. The play-rules control offers it.
- **A stop budget.**
  - Under `before_first_blow`, a serious fight takes 2 to 5 player stops, counting the stop before the first blow.
  - Under `opening_call`, a serious fight takes 1 to 5 player stops: the opening call, plus a stop at each real turning point (owner decision 2026-11-30). A duel can be the opening call and a decisive finish.
  - Under `turning_point`, a fight stops at most 5 times, with no minimum.
  - A fight that does not matter to the plot, to a participating player character's own story or to the story direction resolves inside one chapter with no stop, under every value. Examples: a random NPC on the street, an idle spar.
  - The stop number from the previous chapter's fight line is passed to the narrator so it can keep count. Only the number reaches the system prompt, never the line's text.
- **Fight chapters in the `campaign` format:**
  - phase sections replace the per-character sections;
  - a short pre-fight block follows the Reality Check: terrain, injuries carried in, what each side knows, and their history;
  - a fight standings table replaces the player-character STATUS table, with a fight line that carries the stop count;
  - a definitive closing call states who won and who lost when the fight ends.
- **A scene line on every `campaign` chapter:** `*<place> | <event> | <moment>*` as the first line, naming where the chapter starts and never how it ends.
- **Story-specific fight rules in the shared prompt tail, for every format.**
  - Characters use only capabilities on their sheet or already shown in the story. The narrator never invents abilities, techniques or costs.
  - Exertion is spent from the story's own tracked resource when the sheet has one. Otherwise it shows through the Condition bands the story already uses.
  - General fight craft: action, counter and adaptation; tells that get read and used; fights decided by a choice or a decisive act; onlookers who never make the winning move; a short coda. Costs and use limits appear only where the story's sheet or the story itself defines them.
- **A scaffolding budget for the `campaign` format.** The choice echo, Reality Check, STATUS and Options together stay at about a fifth of the chapter. Options stay at 2 to 4 per character, and no two may be the same action reworded.
- **The turning-point split is gated on the pause value.** The marker is offered only when the story's combat pause allows an automatic continuation (`never`, `turning_point`). It is never offered under `before_first_blow` or `opening_call`.
- **Reality Check wording (owner decision 2026-11-30).** Each answer explains itself through the world's rules or a known precedent, names the catch in one line, and never says whether the move will succeed or how the action ends.
- **Regen for stories with no tracked resource (owner decision 2026-11-30).** When the sheet declares no resource field, `slow`, `standard` and `fast` regen move a character one tiredness band toward fresh after three, two or one turns with no fighting, instead of restoring a percentage of a maximum the story does not have. The tracked-resource wording is unchanged.
- **Options carry no risk clause (owner decision 2026-11-30).** The `campaign` Options prompt no longer asks for a clause stating what each option risks or costs, and asks for no risk labels, matching GM rules v2. Options still differ in approach, target or risk.
- **Voice Lab hide-ahead covers everything ahead.** With hide-ahead on, headings and every upcoming line are fogged in the list view and in all three cinematic views (focus, teleprompter, reader).

## Capabilities

### New Capabilities
- `fight-chapters`: combat pause values and the stop budget, fight-chapter structure (pre-fight block, phase sections, standings, closing call), story-specific fight rules, and the spoiler rule for headings.
- `chapter-format`: two additions to the `campaign` format, the scene line and the scaffolding budget. The `campaign-chapter-format` change, not yet archived, introduces this capability; these requirements are added beside its own.
- `voice-lab-read-along`: hide-ahead fog coverage for headings and upcoming lines in every view.

### Modified Capabilities
- `fight-chapter-split`: "Turning-point signal for 1v1 action turns" adds the condition that the story's combat pause value allows an automatic continuation.

## Impact

- **`apps/web/src/lib/engine/turn-modes.ts`:**
  - the `opening_call` entry in `COMBAT_PAUSE_INSTRUCTIONS`, and stop-budget wording for every entry;
  - a new `COMBAT_PAUSE_ALLOWS_AUTO_SPLIT` table;
  - the story-specific fight lines in `policyAndRulingLines`;
  - fight-chapter, scene-line and scaffolding lines in `campaignFormatLines`;
  - a new `previousFightStop` field (an integer or null) on `TurnModeStoryContext`.
- **`apps/web/src/lib/engine/turns.ts`:**
  - `turningPointEligible` also requires the pause value to allow auto-split;
  - read the stop number from the previous chapter's fight line in `previousChapterProse` with a pure helper, `readPreviousFightStop`, and pass the number to the mode prompt.
- **`apps/web/src/app/stories/[storyId]/play-rules.tsx`:** an `opening_call` choice, and help text for the stop budget.
- **Validators:** `mode-switching.ts` and `campaign-import-config.ts` accept `opening_call` through `registeredCombatPauseValues()`. The Builder confirms neither keeps a hardcoded list.
- **Compatibility tests:**
  - `extractOptionsForCharacter` (`option-picks.ts`) still reads Options after a fight chapter;
  - the import `chapter-parser.ts` still reads a fight standings table, where the first column is the character name.
- **Voice Lab** (`experiments/voice-lab/web/src/screens/ChapterPlayer.tsx`, gitignored): fog on headings, and on focus-view lines ahead of the active one.
- **Docs:** `docs/docs/architecture/turn-modes.md` and `turn-loop.md`.
- **Companion edit outside the app:** `gm-rules/UNIVERSAL_GM_RULES_v2.md` gets the same stop budget and scaffolding budget, so hand-run games and StoryForge agree.
- **No migration, no new AI role, no new model call.** All values ride `turn_config`, which is opaque jsonb. Every behavior is keyed by a `combat_pause` or `chapter_format` value through a table, or by whether the story's sheet declares a resource field. There is no engine branch on genre, universe or media type.

## Non-goals

- **No change to existing stories' `turn_config` data by the code.** A story keeps its current pause value until its owner or GM changes it. Separately, the owner approved switching the local HxH campaign to `opening_call` (2026-11-30); that is a one-off data edit recorded in the review log, not part of the build.
- **No engine-side stop counter or fight state.** The count is carried in the visible fight line and read back from the previous chapter. A persisted fight record would belong to a later state-model change.
- **No change to extraction.** The fight standings table gives the extractor more to read, but extraction targets and the pipeline are unchanged.
- **No retroactive reformat** of published chapters.
- **No dice or resolution-model work.** That is the `dice-roll-system` change. This change touches a different fight-chapter-split requirement, and the overlap in `turns.ts` is covered in design D10.
- Phase: **Phase 8 (Polish).** This refines Phase 7 turn-mode prompts. It adds no new phase mechanics and no work from a later phase.
