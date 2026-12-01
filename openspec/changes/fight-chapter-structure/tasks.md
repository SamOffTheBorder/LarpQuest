## 1. Combat pause tables and fight rules (`apps/web/src/lib/engine/turn-modes.ts`)

- [x] 1.1 Add `opening_call` to `COMBAT_PAUSE_INSTRUCTIONS` (stop before the first blow, resolve in phases, stop again only at a real turning point: a reversal, a new threat, or a choice between costs). Reword `before_first_blow` to "2 to 5 stops counting the stop before the first blow" and `turning_point` to "at most 5 stops". Leave `never` unchanged. `registeredCombatPauseValues()` returns all four values (design D1, D2).
- [x] 1.2 Add a `COMBAT_PAUSE_BUDGET_LINES` table keyed by pause value, with an empty entry for `never`. The shared budget line defines a serious fight, says any other fight resolves in the chapter with no stop, gives the tie-break (a named, established character with history counts as serious), lets a player character's own yield, flight or surrender end a fight before the minimum, forbids the narrator ending a serious fight early on its own, and says a marker split is not a stop (D2).
- [x] 1.3 Add `COMBAT_PAUSE_ALLOWS_AUTO_SPLIT` (`never` true, `turning_point` true, `before_first_blow` false, `opening_call` false) and an exported lookup `combatPauseAllowsAutoSplit(value: string): boolean` that resolves an unregistered value through `turning_point` (D4).
- [x] 1.4 Add `previousFightStop: number | null` to `TurnModeStoryContext` and render the count lines beside the budget line: N below 5, N = 5 (resolve this chapter), N = 1 under `before_first_blow`/`opening_call` (do not resolve except by a player's own choice), and null (a serious fight that starts and stops here is at stop 1). Render only the integer. `never` gets no count lines (D3).
- [x] 1.5 Add the story-specific fight rules to `policyAndRulingLines` for every format: use only capabilities on the sheet or already shown in the story; never invent a named ability, technique, item, power-up or cost; with no listed capability, fight on physical skill, gear and surroundings. Add the general craft lines: action, counter and adaptation in each exchange; tells that can be spotted and used; a cost shown when a capability that costs something in this story is used, carried forward; a use limit in one short line only when the sheet or story tracks one; a fight decided by a choice or a decisive act, never only by a number running out; onlookers who may stop a fight but never make the winning move; a short coda when a fight ends. Pick the exertion line from a two-entry table keyed on `resourceLabel ? 'tracked' : 'untracked'`. Use no genre, universe or media-type words (D6).
- [x] 1.6 Tests in `turn-modes.test.ts` and `combat-pause-and-regen.test.ts`, covering:
  - each of the four instructions, including `opening_call` not containing the `before_first_blow` exchange wording;
  - fallback for `sudden_death`;
  - the budget line for each value, and none for `never`;
  - the auto-split lookup, including an unregistered value resolving as `turning_point`;
  - the key sets of `COMBAT_PAUSE_INSTRUCTIONS`, `COMBAT_PAUSE_BUDGET_LINES` and `COMBAT_PAUSE_ALLOWS_AUTO_SPLIT` all equal `registeredCombatPauseValues()`;
  - each count case;
  - the injection scenario: a fight-line string with instruction text never appears in the system prompt;
  - both exertion lines, with the untracked line naming no resource;
  - the fight rules and the general craft lines present in `standard` format.

  The existing prompt-safety preamble ordering test must stay green (D7).

## 2. Fight count and auto-split gate (`apps/web/src/lib/engine/turns.ts`)

- [x] 2.1 Add a pure, exported `readPreviousFightStop(previousChapterProse: string | null): number | null`. It looks only at the text after the last line that is exactly `## STATUS`, takes the last line there that starts with `**Fight:**`, matches `stop <N>`, clamps N to 1-5, returns null for no `## STATUS` line, no fight line after it, an `over:` line or no readable number, and never throws (D3).
- [x] 2.2 Unit tests for 2.1:
  - `stop 2 of at most 5` returns 2;
  - `over: Korr won` returns null;
  - no line returns null;
  - malformed returns null;
  - `stop 9` returns 5;
  - `stop 0` returns 1;
  - null input returns null;
  - with two fight lines in the STATUS block, the last one wins;
  - a fight line above `## STATUS` (a player-typed line in the choice echo) with none in the STATUS block returns null;
  - prose with a fight line but no `## STATUS` line returns null.
- [x] 2.3 Wire `readPreviousFightStop(previousChapterProse)` into the `TurnModeStoryContext` built near `turns.ts:1564-1580`, for every format.
- [x] 2.4 Give `isTurningPointEligible` a third parameter, `combatPause: string`, that also requires the auto-split lookup (1.3) to allow it. Pass `readCombatPause(story.turn_config)` at the call site (`turns.ts:791`). Do not reorder the existing eligibility checks (D4, D10).
- [x] 2.5 Update the existing `isTurningPointEligible` tests in `turn-modes.test.ts` for the new parameter, keeping their outcomes under `never` and `turning_point`. Add tests that `before_first_blow` and `opening_call` are never eligible, and that an unregistered value behaves as `turning_point`.

## 3. Campaign format (`campaignFormatLines` in `turn-modes.ts`)

- [x] 3.1 Scene line: the first line is `*<place> | <event> | <moment>*`, above `**Player choices, this round:**`, naming the start and never the ending (D8).
- [x] 3.2 Scaffolding budget: the choice echo, Reality Check, any pre-fight block, STATUS and Options together take about a fifth of the chapter. Options stay at 2 to 4 per character, each differing in approach, target or risk, none a rewording of another (D8).
- [x] 3.3 Fight-chapter block (D5):
  - the fight-chapter test;
  - `**Before the fight:**` (3-6 lines) after the Reality Check;
  - `## <ordinal>. <phase title>` phases replacing per-character sections, with a non-fighting participating PC keeping a `— <name>` section after the phases;
  - a standings table whose header is built from `resourceLabel` (`| Character | Side | <resource> | Condition | Standing |`, or without the resource column; the first header must be `Character` so the import parser finds the name column) and the seven Standing values;
  - both fight line formats;
  - the PC table kept only for non-fighting PCs;
  - What moved / Open threads / Options unchanged, with Options last;
  - the precedence statement over the per-character section and the PC STATUS table.
- [x] 3.4 The fight line also goes directly above `**What moved:**` in any campaign chapter that is not a fight chapter but ends mid-fight (for example, stops before the first blow) or ends a fight (D3, D5).
- [x] 3.5 Closing call and spoiler rule: in the chapter where a fight ends, the fight's prose ends on a paragraph that states plainly who won and who lost (or fled or yielded), matching the fight line. In a fight chapter it is the last paragraph of the final phase section, after any coda, not the last paragraph before `## STATUS`; in another chapter that ends a fight, it is the paragraph that ends the fight. No closing call while a fight continues. Headings, phase titles, the scene line and the pre-fight block describe the moment and never the result (example: "The Rooftop Opening", not "Ben Falls").
- [x] 3.6 Tests:
  - campaign prompt contains 3.1-3.5;
  - the standings header with `Stamina` and with no resource;
  - a `standard`-format prompt contains none of 3.1-3.5;
  - the Options wording keeps "2 to 4".

## 4. Settings, validators and parser compatibility

- [x] 4.1 `apps/web/src/app/stories/[storyId]/play-rules.tsx`:
  - add the `opening_call` choice;
  - update the help text for the 2-5 serious-fight budget and the "trivial fights resolve in one chapter" rule;
  - drive the choice list from the registry if it is not already.

  Update `combat-pause-and-regen.test.ts` (it currently expects exactly 3 values) to expect 4.
- [x] 4.2 Confirm `mode-switching.ts` (`setCombatPause`) and `campaign-import-config.ts` (`storyDefaults.combatPause`) validate through `registeredCombatPauseValues()` with no hardcoded list. Add an acceptance test for `opening_call` in each existing test file (`mode-switching.test.ts`, `campaign-config-hxh.test.ts` or the nearest config test). Do not change the HxH config's value.
- [x] 4.3 Compatibility test in `option-picks.test.ts`: a fight chapter (scene line, pre-fight block, phases, standings, fight line, What moved, Open threads, `## Options` with `### Ada`) still yields Ada's options from `extractOptionsForCharacter`.
- [x] 4.4 Compatibility test in `apps/web/src/lib/import/chapter-parser.test.ts`: the same fight chapter's standings table (first header `Character`) parses with each combatant's name as the character, and nothing throws. If a parser change is needed, stop and report it in the done note instead of changing the parser.

## 5. Voice Lab (`experiments/voice-lab/`, gitignored, separate handoff)

- [x] 5.1 List view in `web/src/screens/ChapterPlayer.tsx`: apply the hide-ahead fog to upcoming `seg-heading` segments the same way as prose segments.
- [x] 5.2 Cinematic views: apply the fog to upcoming `cine-heading` items, and change `upcomingFog` to `fog && !isActive && (idx < 0 || i > idx)`, dropping `isTele`. Every view then uses the list view's rule: fogged when hide-ahead is on and playback has not started or the segment comes after the active one. Played segments are shown in every view (today teleprompter and reader fog them too). With hide-ahead off, nothing is fogged (D9).
- [x] 5.3 `tts-service/chapter_parse.py`: a scene line (`*<place> | <event> | <moment>*`) at the top of a chapter becomes a non-spoken `meta` segment. Confirm that phase headings stay non-spoken and that POV still comes from narration.
- [x] 5.4 Tests:
  - pytest in `tts-service/test_chapter_parse.py` for 5.3;
  - for 5.1/5.2, the web app has no component test runner: move the fog decision into a pure helper tested with `node --test` (headings and prose, all four views, hide-ahead on and off, before start, active, played and upcoming), plus a recorded manual check.

## 6. Docs and close-out

- [x] 6.1 `docs/docs/architecture/turn-modes.md`: the four combat pause values, the stop budget, the carried stop count, the auto-split table, the fight rules, and the campaign fight-chapter structure.
- [x] 6.2 `docs/docs/architecture/turn-loop.md`: `readPreviousFightStop` and the auto-split gate on the pause value.
- [x] 6.3 Archive note: when `campaign-chapter-format` archives, fold the fight-chapters precedence (fight chapters replace items 3 and 4 of the campaign format) into the `chapter-format` spec, so the two specs do not contradict each other. Record this in `review-log.md`.
- [x] 6.4 (Manager) Amend `gm-rules/UNIVERSAL_GM_RULES_v2.md`:
  - keep the skeleton;
  - cap the scaffolding at about a fifth of the chapter;
  - 2 to 4 options that differ;
  - replace "Expect at least one stop mid-fight" with 2 to 5 stops for serious fights, and trivial fights resolve in one chapter.

  A different model reviews it.

## 7. Verification

- [x] 7.1 From `apps/web`: `npm test`, `npm run typecheck` and `npm run build` all pass (dispatched jobs run one build).
- [x] 7.2 From `docs`: `npm run build` is clean.
- [x] 7.3 `npx openspec validate fight-chapter-structure` passes.

## 8. Owner decisions follow-up (2026-11-30)

The owner settled the open decisions with "go with whatever is recommended". Design D2, D3, D8, D11 and D12.

- [x] 8.1 `opening_call` allows 1 to 5 stops: change its `COMBAT_PAUSE_INSTRUCTIONS` text to "1 to 5 player stops, counting the stop before the first blow", and set the `minimumLines` entry for `opening_call` to the empty string. `before_first_blow` is unchanged.
- [x] 8.2 Untracked regen: `RESOURCE_REGEN_INSTRUCTIONS` gets a `tracked` and an `untracked` variant per value, chosen by `resourceLabel` presence like the exertion line. Tracked text stays byte-identical. Untracked: one tiredness band toward fresh every third (`slow`), second (`standard`) or each (`fast`) turn with no fighting, none during a fight, new band shown in status; no percentage, maximum or pool. Own-property lookup kept for both levels.
- [x] 8.3 Reality Check wording in `campaignFormatLines`: through the world's rules or a known precedent; the catch in one line; never whether the move succeeds or how the action ends.
- [x] 8.4 Options prompt: drop the per-option risk or cost clause; add "No risk labels"; keep "differs in approach, target or risk" and "none is another reworded".
- [x] 8.5 Tests for 8.1-8.4 in `turn-modes.test.ts` (and any test that asserted the old text), including: `opening_call` at stop 1 gets no minimum line while `before_first_blow` still does; each untracked regen value's full line and the absence of `%`/`maximum`; tracked lines unchanged; Reality Check and Options text.
- [x] 8.6 Docs: `docs/docs/architecture/turn-modes.md` updated for 8.1-8.4.
- [x] 8.7 (Manager) GM rules v2: Reality Check wording, `opening_call` 1-5 stops, band regen; `gm-rules/README.md` marks the yield exception and tie-break owner-confirmed. A different model reviews it.
- [x] 8.8 (Manager) From `apps/web`: `npm test`, `npm run typecheck`, `npm run build`; from `docs`: `npm run build`; `npx openspec validate fight-chapter-structure`.
