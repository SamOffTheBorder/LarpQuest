## Context

**Prompt today.** Each mode's system prompt in `turn-modes.ts` ends with `...policyAndRulingLines(story)`. That shared tail adds, in order:
1. the content-rating, conflict-policy, pacing and talkativeness lines;
2. one `COMBAT_PAUSE_INSTRUCTIONS` line, chosen by `turn_config.combat_pause`. The values are `never`, `turning_point` (the default) and `before_first_blow`;
3. a `RESOURCE_REGEN_INSTRUCTIONS` line;
4. the Gatekeeper rulings;
5. `campaignFormatLines(story)`, which returns nothing unless `chapter_format` is `campaign`;
6. `UNTRUSTED_CONTENT_PREAMBLE`.

`campaignFormatLines` asks for the player-choices echo, a Reality Check, one `## <ordinal>. <title> — <name>` section per participating character, a `## STATUS` PC table (with the story's resource column when `resourceLabel` is set), What moved and Open threads lines, and a final `## Options` block of 2–4 options per character.

**Fight splitting today.** `actionSystemPrompt` offers the `[TURNING_POINT]` marker when `turningPointEligible` is true. That flag comes from `isTurningPointEligible` in `turns.ts` (line 791): not a continuation, and at most one distinct submitting entity. When the marker comes back, `extractTurningPoint` strips it and `continueFight` generates a continuation chapter that must resolve the fight. No player input happens between the two chapters. Eligibility does not look at `combat_pause` today.

**Context the narrator sees.**
- `buildTurnContext` loads `previousChapterProse` (the last published chapter's full prose) on every turn.
- Recent chapters (`recentChapters`, default 3) are trimmed to the token budget.
- `resourceLabel` is resolved for every chapter format (`turns.ts:1580`). It is null when the universe's character schema has no resource field.

**Parsers that read our output.**
- `extractOptionsForCharacter` (`option-picks.ts`) takes the last line that matches an `options` heading. It then reads `### <name>` subsections until a heading of the same or higher level.
- The import `chapter-parser.ts` reads STATUS tables by column name, with the first cell as the character.
- Voice Lab `chapter_parse.py`:
  - headings become non-spoken heading segments;
  - the Reality Check and STATUS sections become meta;
  - tables are skipped;
  - the POV character comes from narration and speaker labels, not from headings.

**Voice Lab fog today.** In `ChapterPlayer.tsx` (gitignored):
- **Fogged:** the active segment's runs, when hide-ahead is on; and the upcoming segments in the teleprompter and reader views (`upcomingFog = fog && !isActive && isTele`).
- **Not fogged:**
  - heading segments, in the list view (`seg-heading`) and in cinematic views (`cine-heading`);
  - the upcoming neighbours in the focus view (`idx-2..idx+2`).

**Constraints:**
- No engine branch on genre, universe or media type.
- Behavior is keyed by `combat_pause` or `chapter_format` values through tables, or by whether `resourceLabel` is present.
- No new AI call, so there is no new role or Zod schema.
- No new persisted state, so there is no RLS work.

## Goals / Non-Goals

**Goals:**
- Fight chapters read as one continuous exchange in phases.
- Each fight has a pre-fight setup, a standings table and a definitive result.
- Player-steered stops are bounded at 2–5 for serious fights. Trivial fights end in one chapter.
- Fight narration never invents abilities or costs, whatever a story's sheet does or does not track.
- No surface reveals a fight's result before it is read: headings, scene lines, the pre-fight block, or Voice Lab fog.
- Stories that keep their current settings behave as before, except for the wording changes listed in D7.

**Non-Goals:**
- A persisted fight record or an engine-side stop counter.
- Changing any story's `turn_config` in code. (The owner separately approved a one-off local switch of the HxH campaign to `opening_call`; see the review log.)
- A dice or resolution model, which belongs to the `dice-roll-system` change.
- Reformatting published chapters.

## Decisions

### D1. `opening_call` is a fourth `COMBAT_PAUSE_INSTRUCTIONS` entry

The new entry: stop before the first blow, then resolve the fight in phases, and stop again only at a real turning point. A real turning point is one where a player's next choice would change the result: a reversal, a new threat, a choice between two costs. Minor beats do not count.

`before_first_blow` keeps its exchange-by-exchange stops. These are separate values, not a flag on one value, so the play-rules control stays one select. `registeredCombatPauseValues()` returns all four, so the validators that already use it (`mode-switching.ts`, `campaign-import-config.ts`) pick up the value with no edit. The Builder confirms that neither keeps a hardcoded list.

**Alternative rejected:** replacing `before_first_blow`. Stories already store that value, and the owner's existing memory rule describes its exchange-by-exchange behavior.

### D2. Stop budget: entry wording plus one shared budget line

Each entry's text states its own budget.
- **`before_first_blow`:** a serious fight takes 2–5 player stops in total, counting the stop before the first blow.
- **`opening_call`:** a serious fight takes 1–5 player stops, counting the stop before the first blow (owner decision 2026-11-30). The opening call is the one guaranteed stop; each further stop is a real turning point. This keeps the one-stop duel the value was invented for: the players commit before the first blow, and the next chapter may run the fight to its end.
- **`turning_point`:** at most 5 stops, no minimum (owner decision 2026-11-30). It is the auto-split default and its stops are the narrator's call; a story that wants a guaranteed floor chooses `before_first_blow`.
- **`never`:** unchanged.

One shared line follows the selected entry for every value except `never`. It reads like this:
- A fight is **serious** when its result matters to the plot, to a participating player character's own story, or to the GM's story direction.
- Any other fight resolves within the chapter, with no stop. Examples: a random NPC on the street, a spar between player characters that changes nothing.
- When the narrator is unsure, a fight against a named, established character with history counts as serious; a fight against an unnamed one counts as trivial. The owner confirmed this tie-break on 2026-11-30.

The shared line rides beside the table instead of inside each entry, so the definition of serious cannot drift between entries. Which line is appended is chosen by a second small table, `COMBAT_PAUSE_BUDGET_LINES`, keyed by the same values; for `never` it is the empty string. There is no branch.

**The minimum gives way to player choice.** A player character's own submitted action can end a fight early: they yield, flee or surrender. The minimum exists to give players a say, so it never overrides a choice they made. The narrator never ends a serious fight early on its own initiative. The owner confirmed this exception on 2026-11-30.

**A marker split is not a player stop.** A chapter that ends with `[TURNING_POINT]` is followed straight away by a continuation that resolves the fight. Under D4 the marker is only offered for `never` and `turning_point`. For `turning_point`, the budget counts only chapters that hand the fight back to the players.

### D3. The count is carried forward deterministically, as an integer

Recent chapters can be trimmed for budget, so a stop count that depended on the model rereading old chapters would drift. Instead:
- Every campaign-format chapter that ends mid-fight writes a fight line in its STATUS block (D5): `**Fight:** <short fight name> — stop <N> of at most 5`. This includes a chapter that is not a fight chapter, such as one that builds to the fight and stops before the first blow; there the line sits directly above What moved. Without it, the count after the first stop would be lost.
- When the fight ends, the line becomes `**Fight:** <short fight name> — over: <winner> won`.
- `turns.ts` gets a pure helper, `readPreviousFightStop(previousChapterProse: string | null): number | null`. It looks only at the text after the last line that is exactly `## STATUS`, and finds the last line there that starts with `**Fight:**`. Every fight line the narrator writes sits inside the STATUS block (D5, and above What moved in other campaign chapters), so this loses nothing; a player-typed fight line in the choice echo sits above it and is ignored:
  - If that line matches `stop <N>`, the helper returns N, clamped to 1–5.
  - Otherwise it returns null: no `## STATUS` line, no fight line after it, `over`, or a malformed line.
  - Null means the next serious fight starts counting at stop 1, so a missing or malformed line resets the count (see Risks).
- The value goes to the mode prompt as `TurnModeStoryContext.previousFightStop`. `combatPauseLines` then renders one of two lines:
  - `previousFightStop` = N: "The previous chapter ended mid-fight at stop N of at most 5. If this chapter continues that fight and stops again, that is stop N+1."
    - At N = 5, the line instead says to resolve the fight in this chapter.
    - At N = 1, under `before_first_blow` only, it says not to resolve the fight in this chapter, except as D2 allows. Under `opening_call` the minimum is 1, so no such line is added (the `minimumLines` entry for `opening_call` is empty).
  - null: "If a serious fight starts and stops in this chapter, that is stop 1."
- The count lines come with the D2 budget line, so a `never` story gets neither.

**Only the parsed integer reaches the system prompt, never the line's text.** The previous chapter's prose echoes player submissions, so copying its text into the system prompt would let a player plant instructions there. The fight's name is still visible to the narrator in `previousChapterProse`, which already sits inside the fenced context.

**Standard format** writes no fight line, so its count falls back to the recent chapters. This is an accepted limit. The fight line is part of the campaign STATUS block, and adding output requirements to standard-format chapters is out of scope.

**Alternative rejected:** a `fight_state` column or table. That is new persisted state, with a migration and RLS, for a number the visible chapter already carries.

### D4. The turning-point split is gated on the pause value through a table

A new table, `COMBAT_PAUSE_ALLOWS_AUTO_SPLIT: Record<string, boolean>`:

| Value | Auto-split allowed |
|---|---|
| `never` | true |
| `turning_point` | true |
| `before_first_blow` | false |
| `opening_call` | false |

An unknown value resolves through the default value, `turning_point`, so it is true, the same as today.

`isTurningPointEligible` gains a third parameter, `combatPause: string`, and returns false when the table says false. The call site at `turns.ts:791` passes `readCombatPause(story.turn_config)`.

This keeps the existing fight-chapter-split behavior byte-identical for `never` and `turning_point`. Under the two player-steered values, the marker is never offered. A stray marker is stripped without splitting, through the same path that already handles ineligible turns.

**Why this is needed:** `continueFight` resolves the fight with no player input. Under `before_first_blow` today, a single-submitter fight can lose its player stops.

### D5. Fight-chapter structure is an alternative branch inside the campaign tail, chosen by the narrator

`campaignFormatLines` keeps every current line, and adds a block that tells the narrator how to judge a fight chapter.

**When the block applies.** A chapter is a fight chapter if most of it is a fight that involves at least one participating player character. The block applies only to fight chapters and changes three parts of the structure.

1. **Pre-fight block.** Straight after the Reality Check comes a short block of 3–6 lines, headed `**Before the fight:**`. It covers the terrain, injuries and tiredness each side carries in, what each side knows about the other, and any shared history. It never hints at the result.

2. **Phase sections replace the per-character sections.**
   - The sections are headed `## <ordinal>. <phase title>`, in order.
   - Each phase follows the whole exchange, not one character.
   - A participating player character who is not in the fight still gets their own `## <ordinal>. <short scene title> — <name>` section, after the phases.
   - Phase titles describe the moment ("The Rooftop Opening"), never the result ("Ben Falls").

3. **Fight standings.**
   - The STATUS block opens with the fight standings table: `| Character | Side | <resource> | Condition | Standing |`. The first header is `Character`, not `Combatant`, because `chapter-parser.ts` finds the name column only by the synonyms `character` and `pc`.
     - The resource column appears only when `resourceLabel` is set.
     - The table has one row per combatant, player characters and opponents alike.
     - Standing is one of: Fighting, Down, Out, Fled, Yielded, Won, Lost.
     - Condition uses the story's established bands.
   - Under the table comes the fight line (D3).
   - The PC STATUS table is replaced for the characters in the fight. It stays below the fight table only when a participating player character was not in the fight, and then holds rows for those characters only. This is the owner's "conjunction/replace".
   - What moved, Open threads and `## Options` follow, unchanged. Options stays the last section.

**Closing call.** In the chapter where the fight ends, the fight's prose ends on a paragraph that states plainly who won and who lost, or who fled or yielded. In a fight chapter it is the last paragraph of the final phase section, after any coda (D6). It is not "the last paragraph before `## STATUS`", because a non-fighting character's section can follow the phases and the call would then land in the wrong scene. In any other chapter that ends a fight, it is the paragraph that ends the fight. No closing call appears while the fight is still going. The fight line's `over: <winner> won` matches it.

The column order puts the character name first, and `## STATUS` and `## Options` keep their exact headings. That way `chapter-parser.ts` still takes the first cell as the character, and `extractOptionsForCharacter` still finds the last Options block. Compatibility tests in tasks 4.x prove both.

**Why the narrator decides, not the engine.** No engine signal says that a turn is a fight. Deciding in code would need either a classifier call (a new role, a cost, a failure mode) or keyword matching (fragile, and close to a genre conditional). The existing turning-point marker already trusts the narrator to judge whether a turn is a fight, so this decision follows that precedent.

**How this sits beside `chapter-format`.** The `campaign-chapter-format` change, not yet archived, defines the per-character section and the PC STATUS table. The `fight-chapters` requirement states that it takes precedence over those two items for fight chapters. When `campaign-chapter-format` is archived into `openspec/specs/chapter-format`, the archive of this change should fold the exception into that requirement's text. That is task 6.3.

### D6. Story-specific fight rules live in the shared tail for every format

The new lines in `policyAndRulingLines` apply to every format and every mode, whenever any fight is written:
- Characters fight only with what their sheet lists or what the story has already shown them doing. The narrator never invents a named ability, technique, item, power-up or cost.
- When no sheet lists a capability, a fight runs on physical skill, gear and surroundings.
- **Exertion line, chosen by whether `resourceLabel` is present:**
  - **resource present:** "Spend exertion from <resourceLabel>, and only for actions that cost it in this story."
  - **resource absent:** "This story tracks no fight resource; show exertion through the tiredness and injury bands the story already uses."
- **General fight craft**, taken from the older campaign's fight chapters. The owner accepted it on 2026-11-30 as "a general rule, but story specific":
  - every exchange runs action, counter and adaptation, with each side reading the other;
  - a tell or habit a character has already shown can be spotted and used;
  - a capability with a cost in this story shows that cost when used, and the cost carries forward;
  - a use limit is mentioned mid-fight in one short line, only when the sheet or story already tracks it;
  - a fight is decided by a choice or a decisive act, never only by a number running out;
  - onlookers react and may stop a fight that has gone too far, but never make the winning move;
  - a fight that ends closes with a short coda of dialogue or aftermath.

  The craft lines are fixed text with no table, because none of them names a resource. Costs and limits stay story-specific because they come only from what the sheet or the story already defines, and the narrator is never allowed to invent either.

A value lookup chooses the exertion line: a two-entry table keyed on `resourceLabel ? 'tracked' : 'untracked'`. It is data-driven, the same as the existing STATUS header choice, and has no genre words. This is what makes the rules story-specific. A story whose sheet has no ability field gets no abilities. A story with a tracked pool spends from that pool.

### D7. What changes for existing stories

All the new text is prompt text. No stored value changes.

**Changes:**
- Every story gets the D6 fight lines.
- `before_first_blow` and `turning_point` stories get the new budget wording (D2) and the D3 count line.
- `campaign` stories get the scene line, the scaffolding budget, the sharper Options wording (all in `chapter-format`), and the fight-chapter block (D5).

**Unchanged:**
- `never` stories with the `standard` format get no new pause lines; only the D6 fight lines are added.
- Eligibility for the turning-point marker under `never` and `turning_point`.

The `prompt-safety` capability requires an explicit test for any change to prompt text near the untrusted-content preamble. The new lines go before that preamble, and its existing ordering test must stay green.

### D8. Scene line and scaffolding budget (`chapter-format` delta)

- **Scene line.** The first prose line of every campaign chapter is `*<place> | <event> | <moment>*`, written above **Player choices, this round:**. It names where and when the chapter starts, never how it ends.
  - Voice Lab `chapter_parse.py` reads an italic single line as narration. Task 5.3 marks the scene line as a non-spoken meta segment: it is a location card, the parser already has a meta kind for STATUS and the Reality Check, and dropping it from the read loses nothing a listener needs. Reading it aloud with the pipe characters is not acceptable.
- **Scaffolding budget.** The choice echo, Reality Check, pre-fight block, STATUS and Options together stay at about a fifth of the chapter. This is prompt text only; nothing measures it.
- **Options wording** gets sharper. Each option differs from the others in approach, target or risk. No option is another option reworded. 2–4 per character stays. The earlier clause asking each option to state what it risks or costs is dropped, and the prompt asks for no risk labels (owner decision 2026-11-30). GM rules v2 already banned risk labels: a labelled risk tells the player the outcome odds before they choose, and it padded the scaffolding the D8 budget is meant to cap.

### D9. Voice Lab hide-ahead fog covers headings and every upcoming segment

In `ChapterPlayer.tsx`, with hide-ahead on, a segment ahead of the active one is fogged in every view:
- **List view:** add the fog class to upcoming `seg-heading` items.
- **One rule for every view:** a segment is fogged when hide-ahead is on and either playback has not started (`idx < 0`) or the segment comes after the active one (`i > idx`). This is the rule the list view already uses for prose.
- **Cinematic views:** `cine-heading` gets the fog, and `upcomingFog` becomes `fog && !isActive && (idx < 0 || i > idx)`, with no `isTele`. The focus view's next two neighbours are then fogged as well.
- **Played segments are shown in every view.** Today `upcomingFog = fog && !isActive && isTele` fogs every non-active line in teleprompter and reader, already-played lines included, because it never compares the line to the active index. Simply dropping `isTele` would spread that to the focus view's two previous lines. The new rule fixes both.
- **The active segment** keeps its word-by-word reveal.
- **The meta skip is unchanged.** Meta segments still render nothing in cinematic views.

This is a gitignored experiment, so it is a separate Builder handoff with its own checks. The web app has no component test runner, so the fog decision moves into a small pure helper tested with `node --test`, plus a manual check recorded in the done note.

### D11. Regen follows the story's own system

`RESOURCE_REGEN_INSTRUCTIONS` becomes two variants per value, chosen by the same `resourceLabel` presence test as the D6 exertion line (`tracked` / `untracked`):
- **tracked:** unchanged, byte for byte: roughly 5%, 10% or 25% of each character's maximum per turn with no fighting, none during a fight, new value shown in status.
- **untracked:** `slow` moves each character one tiredness band toward fresh after every third turn with no fighting, `standard` after every second such turn, `fast` after each such turn. None during a fight; the new band is shown in status. No percentage, maximum or pool is named.
- `none` stays empty in both variants; an unknown value adds no line.

The owner chose this on 2026-11-30. A story that tracks tiredness only as bands had been told to restore a percentage of a maximum it does not have, which invites the narrator to invent a pool. Keying on `resourceLabel` keeps it a table lookup with no genre words.

### D12. Reality Check wording

The four answers stay. The Reality Check instruction adds three requirements for each answer (owner decision 2026-11-30):
- explain it through the world's rules or a precedent already known in the story;
- name the catch, if any, in one line;
- never say whether the move will succeed or how the action ends.

The old campaign review found Reality Checks that read like spoilers ("Yes, and it works"). The third rule keeps the check about whether the action is possible, and leaves the outcome to the prose.

### D10. Overlap with `dice-roll-system` task 4.8

Dice task 4.8 also edits `turns.ts` and `turn-modes.ts`, to suppress the turning point in another requirement, "Automatic continuation after a turning-point publish". The two edits touch different functions:
- dice-roll-system: the continuation path;
- this change: `isTurningPointEligible` and the prompt tables.

Whichever lands second rebases onto the first. The Builder handoff names the overlap. Neither change may reorder the eligibility checks.

## Failure behavior

There is no new model call, so there is no new timeout, invalid-output case or retry path. The existing paths stay as they are:
- **The narrator emits the marker under a player-steered value:** it is stripped without a split, through the existing ineligible-turn path.
- **The narrator omits the fight line or writes it malformed:** `readPreviousFightStop` returns null, and the next chapter counts from stop 1. The worst case is one extra stop, never a crash or a blocked turn.
- **The narrator breaks the fight structure** (no phases, no closing call): the chapter still publishes. Publication is never blocked on structure. This matches how campaign format already treats its own structure.
- **An unknown `combat_pause` value:** it falls back to the `turning_point` entry and auto-split, as today.

## Risks / Trade-offs

- **Narrator judgment varies** on whether a fight is serious and whether a chapter is a fight chapter. The tie-break in D2 and the "most of the chapter" test reduce that, but do not remove it. A GM can always override with a story direction.
- **The scaffolding budget is soft.** Nothing measures it. If chapters still run scaffold-heavy, a later change could check it at review time.
- **Standard format has no carried count** (D3). Accepted. Campaign is the format the fight structure targets.
- **More prompt text** costs tokens on every turn. The new lines total roughly 40 short lines, and only campaign stories carry the D5 block.

## Owner decisions taken (2026-11-30)

The open decisions from the first draft were settled by the owner on 2026-11-30, with "go with whatever is recommended":
1. **Reality Check wording:** D12.
2. **Regen wording for stories with no tracked resource:** D11.
3. **The HxH story switches to `opening_call`:** a one-off local data edit, recorded in the review log; no code change.
4. **The yield, flee or surrender exception:** confirmed (D2).
5. **`turning_point` keeps a 5-stop cap and no floor:** confirmed (D2).
6. **`opening_call` allows 1–5 stops:** D2 and D3.
7. **The named-opponent tie-break:** confirmed (D2).
8. **Options carry no risk clause and no risk labels:** D8.
