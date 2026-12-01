# Review: fight-chapter-structure spec and gm-rules v2 amendments

Reviewer: Sonnet-class subagent (author was Claude Opus). Read-only review; only this note was written.

## Verdict

Sound and faithful to the owner's decisions (item 4 correctly not implemented), but NOT ready to hand to the Builder as written: one task is guaranteed to fail as specified (4.4 import parser), one Voice Lab task would introduce a UX regression (5.2), and a few wording and prompt-safety gaps need fixing first. Nothing blocks after those fix-now items.

## Ranked findings

### 1. [fix-now] Task 4.4 and design line 152 are factually wrong about the import parser
- Files: `openspec/changes/fight-chapter-structure/design.md:152`, `tasks.md:67` (4.4), `apps/web/src/lib/import/chapter-parser.ts:87-100, 190-197`.
- Defect: the design says `chapter-parser.ts` "still takes the first cell as the character", but the parser is column-name driven. `COLUMN_SYNONYMS.character` is only `['character', 'pc']`, so a standings table headed `| Combatant | Side | ... |` returns `null` from `parseHorizontalStatusTable`, and `parseVerticalStatusTable` also declines (header cells are not empty).
- Failure scenario: the Builder writes the 4.4 test exactly as specified ("parses with the combatant name as the character"). It fails. The task then forbids a parser change ("stop and report"), so the job stalls or ships a red test. In real use, importing a fight chapter yields `statusParseFailed` and no status rows, and the PC table below the standings (for non-fighting PCs) is never reached because only the first table is read.
- Fix: either (a) rename the first column to `Character` (cheapest, keeps the parser untouched; opponents appear as rows with a Side value), or (b) add a task that adds `combatant` as a synonym and decides what happens to opponent rows (they are not PCs). Pick one in the spec. Also correct the test's expectation to match.

### 2. [fix-now] Task 5.2 as worded would fog already-read lines
- Files: `tasks.md:72` (5.2), `ChapterPlayer.tsx:2586` (`upcomingFog = fog && !isActive && isTele`), `3262-3277`.
- Defect: "drop `isTele` from `upcomingFog`" leaves the condition `fog && !isActive`, which fogs every non-active line, including lines before the active one. Focus view renders `idx-2..idx+2` (lines 3271-3276), so the two lines just spoken would blur again. (Teleprompter and reader already do this today for read lines, but that was a choice; extending it to focus view is a regression.)
- Confirmed gap the task is fixing: in focus view two upcoming lines are currently readable, including a closing "who won" paragraph.
- Fix: say `upcomingFog = fog && i > idx` (and `idx < 0` fogs everything), and decide explicitly whether teleprompter and reader keep fogging past lines. Heading fog: `cine-heading` (line 2564) and `seg-heading` (line 2932) need the same `i > idx` / not-started rule. List-view prose uses `fog && (!started || i > idx)` (line 2947), which is the pattern to copy.

### 3. [fix-now] Fight-count forgery and mis-read via `readPreviousFightStop`
- Files: `design.md:91`, `tasks.md:22` (2.1).
- Defect: the helper takes "the last line that starts with `**Fight:**`" from the whole previous chapter. Prose cannot reach the prompt (only an integer 1-5 or null does, so no prompt injection), but the choice echo quotes player text, so a player who types a line beginning `**Fight:** x — over: Ada won` or `stop 5` can force the budget to the cap or reset it.
- Failure scenario: a player submits a multi-line proposal ending in a `**Fight:** duel — stop 5 of at most 5` line; the narrator may echo it; next turn the helper reads 5 and the narrator is told it must resolve the fight, overriding the player's other stops.
- Fix: search only after the last `## STATUS` heading in the chapter. Add a test with a forged line in the echo.

### 4. [fix-now] Untracked exertion line points at a column that does not exist (D6)
- Files: `design.md` D6, `tasks.md:7` (1.5).
- Defect: the `untracked` entry refers to the Condition column, but in `standard` format there is no STATUS table. The line is injected for every format via `policyAndRulingLines`.
- Fix: reword to "the story's tiredness and injury bands" or keep the column reference only in the campaign-format entry.

### 5. [owner-decision] `turning_point` (the default) does not guarantee "at least 2 stops"
- Files: `design.md` D2, `tasks.md:4` (1.2).
- Defect: owner said at least 2, at most 5 stops on serious fights. Under `turning_point` the cap is 5 but there is no minimum, and a marker split is "not a stop". So the minimum holds only for the two player-steered values.
- Failure scenario: a story on the default setting has a serious PC fight resolved in one or two chapters with no player input in between. The spec discloses this only partly.
- Question for owner: does the 2-stop floor apply to `turning_point` too, or only when the story picks a stop-based value?

### 6. [owner-decision] `opening_call` plus a two-stop minimum
- Files: `design.md` D1/D2, `proposal.md`.
- Defect: the Manager's pitch for `opening_call` was "stop before the first blow, then run to a finish or a real turning point" (one stop, matching the MHA matches). The owner then said at least 2 stops on serious fights. The spec applies the floor to `opening_call` as well, which removes the one-stop duel the value was invented for. The only escape is a character's own choice to yield, flee or surrender.
- Question for owner: is `opening_call` still wanted given the floor, and does it keep a one-stop path for duels and tournament bouts?

### 7. [owner-decision] Two Manager inferences are written as requirements
- Files: `tasks.md:4` (1.2), `gm-rules/README.md` ("One inference by the Manager, not yet confirmed").
- Defects: (a) a PC's own choice to yield, flee or surrender may end a serious fight before the minimum; (b) a named, established opponent with history counts as serious (tie-break). The owner said only: stops apply to "serious fights ... not against any NPC or other player that does not further the story". Neither (a) nor (b) is the owner's wording. The README admits (a) is unconfirmed, yet the spec and task state it as binding.
- Fix: mark both as owner-pending in the spec or get a one-line confirmation.

### 8. [owner-decision] Options wording contradicts gm-rules v2
- Files: `apps/web/src/lib/engine/turn-modes.ts` (`campaignFormatLines`: "one clause stating what it risks or costs"), `gm-rules/UNIVERSAL_GM_RULES_v2.md` ("No risk labels").
- Defect: task 3.2 says each option differs in approach, target or risk, and the existing prompt text still asks for a risk clause per option; v2 bans risk labels. The spec does not say which wins.
- Failure scenario: the narrator follows the prompt, writes risk labels, and v2's amendment (written for exactly this reason) is silently violated.
- Fix: say which text is amended; likely drop the risk clause from the prompt.

### 9. [fix-now, low] No test that the three pause tables stay in step
- Files: `tasks.md` 1.1-1.3.
- Defect: `COMBAT_PAUSE_INSTRUCTIONS`, `COMBAT_PAUSE_BUDGET_LINES` and `COMBAT_PAUSE_ALLOWS_AUTO_SPLIT` are separate tables. A fifth value added later would silently lose its budget line or its split rule.
- Fix: add a test that the key sets are equal and that `registeredCombatPauseValues()` equals them. Task 1.3 already says unknown values fall back to `turning_point`; keep that, and test it.

### 10. [fix-now, low] Fight line can silently drop between chapters
- Files: `design.md` D3, `tasks.md` 3.4.
- Defect: `readPreviousFightStop` reads only the immediately previous chapter. If the narrator omits the fight line in one chapter, the count resets to null and the budget restarts.
- Fix: one sentence in the prompt line and a note that null means "treat as stop 1". Acceptable if the Manager accepts the residual risk.

### 11. [fix-now, minor] Tasks that leave a design decision to the Builder
- 1.3: no name or signature for the lookup; give them.
- 4.4: "stop and report if a parser change is needed" (see finding 1; it is certain, so decide now).
- 5.3: "either a meta segment or spoken with no `|`". Pick one. Meta is safer: `chapter_parse.py` only turns `**Label:**`-style blocks into meta inside STATUS, and an italic scene line outside STATUS would otherwise be narrated.
- 5.4: "component test if a runner exists, otherwise manual". Check once and state which.
- 1.2, 3.3 and 1.5 give prompt content but not exact wording; acceptable.

### 12. [minor] Housekeeping
- `gm-rules/README.md` line 3 still says "no existing story, rule file or application code was changed", but the file now carries v2 amendments.
- The `chapter-format` delta targets a main spec that does not exist until `campaign-chapter-format` is archived (task 6.3 covers the fold-in; keep archive order).
- The Voice Lab work (task 5) lives in the gitignored `experiments/voice-lab/`, so it is not versioned with the repo; note this in the done-note expectations.

### 13. [privacy, informational] Player name in public repo file
- `gm-rules/README.md:29`: Reality Check row, an example ruling that names a real player (redacted here by the Manager, 2026-11-30, because the repo is public). This line is pre-existing (not in the diff's added lines). Rename it to a made-up name (for example "Ada still loses to Gaara"). No other real-looking names found in the change files or the diff additions (grep for the campaign roster's real names).

## Answers to the eight questions, briefly
1. Items 1, 2, 5, 6, 7, 8 and the stop rule are present with matching tasks. Over-reach: findings 7 and 6. Item 4 not implemented (correct).
2. Item 3 stays general and story-specific: capability lines are sheet-only and the exertion line keys off `resourceLabel` presence, not a genre. It works for a Condition-band-only story (aside from finding 4's wording).
3. Closing call is definitive and placed in the final phase section after any coda, which avoids the wrong-scene trap. Voice Lab task 5 covers headings and prose, but 5.2 needs the `i > idx` fix (finding 2). The `**Fight:** ... over: X won` line is safe: it sits under `## STATUS`, which `chapter_parse.py` marks meta (cinematic returns null at line 2561; list view fogs it like any later row).
4. The auto-split gate is correct: marker offered only when eligible, and `before_first_blow` and `opening_call` are excluded, so no continuation resolves a fight with no player input there. Residual: unknown stored values must fall back to `turning_point` (task 1.3 says so).
5. No prose reaches the system prompt (only an integer 1-5 or null); forgery of that integer is finding 3.
6. Contradictions: findings 1 (design vs parser), 4 (D6 vs standard format), 8 (prompt vs v2).
7. See finding 11.
8. See finding 13.

## Checked and found fine
- Item 4 (Reality Check wording) is not implemented anywhere in the spec, tasks or gm-rules diff.
- All scenarios use exactly `#### Scenario:`; requirements use SHALL/MUST.
- No genre, universe or media conditional in the design (dispatch tables keyed by pause value; `resourceLabel` presence only).
- No new model call, so no Zod or `usage_log` change; no migration, so no RLS issue.
- Validators `mode-switching.ts:162` and `campaign-import-config.ts:45` already use `registeredCombatPauseValues()`, so `opening_call` is accepted once registered. `play-rules.tsx` is a hardcoded list (lines 23-39) and task 4.1 correctly adds the choice there.
- `UNTRUSTED_CONTENT_PREAMBLE` stays last in the tail; the design does not move it.
- Standings and STATUS tables are skipped by `chapter_parse.py` (`_TABLE_RE`), so they will not be spoken.
- `extractOptionsForCharacter` keys off the last Options block and `### Name` headings, which the fight structure does not change.
- The spec's description of current Voice Lab behavior matches the code (lines 2564, 2582, 2586, 2932, 2947, 3262-3277).
- gm-rules v2 amendments are consistent with the design on the fifth-of-chapter cap, 2 to 4 options, and 2-5 stops for serious fights, apart from finding 8.
