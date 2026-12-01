# Review log: fight-chapter-structure

## 2026-11-30: owner decisions and spec

**Decision:** build it. The owner reviewed eight proposals drawn from an older campaign's fight chapters and said "Start development on this system".

### Owner decisions (2026-11-30)
- **1, phase sections in fight chapters:** yes.
- **2, pre-fight block:** yes.
- **3, fight rules:** yes, as a general rule that stays story-specific. A story whose characters have no abilities yet, and which already tracks tiredness, must not get invented abilities or a second exertion system. Implemented as the sheet-only capability rule, the exertion table keyed on whether the sheet declares a resource, and general craft lines that name no resource (design D6).
- **4, sharper Reality Check wording:** unsure. **Not implemented**; it is listed as a non-goal.
- **5, scene line:** add it.
- **6, standings table:** used with the STATUS table, replacing the player table in fight chapters only.
- **7, closing call:** yes, and it must say definitively who won. The Voice Lab hide-ahead fog must keep it from being spoiled, especially in the cinematic views.
- **8, `opening_call` pause value:** yes. The owner confirmed that `gm-rules/UNIVERSAL_GM_RULES_v2.md` said the opposite and approved the Manager's amendment:
  - keep the skeleton;
  - cap the scaffolding (choice echo, Reality Check, STATUS and Options together) at about a fifth of the chapter;
  - 2 to 4 options per character, and they must differ.
- **Stop budget:** 2 to 5 stops, on serious fights only. A fight with an NPC or player that does not move the story, a character's own story or the plot resolves in one chapter.

### Spec gaps found before review (Manager self-check)
- **The general fight craft from item 3 was missing.** The spec had kept only the story-specific half (sheet-only capabilities, exertion). Action, counter and adaptation; readable tells; choice-decided endings; onlookers who never decide; and the coda were all absent.
  - Root cause: while drafting, the owner's "it needs to be story specific" was read as narrowing item 3 to the story-specific rules, when it was a constraint on the whole item.
  - Fix: craft lines added to the spec (with a scenario), design D6, task 1.5, the proposal and the GM rules. Costs and use limits only appear where the story's sheet or the story already defines them.
- **The closing call was placed at "the last prose paragraph before `## STATUS`".** In a fight chapter, a participating character who is not in the fight keeps a section after the phases, so the verdict would land in that character's scene. The same wording was in GM rules v2.
  - Root cause: the closing call's position was written without being checked against the fight-chapter section order defined in D5.
  - Fix: the closing call is now the last paragraph of the final phase section, after any coda. In any other chapter that ends a fight, it is the paragraph that ends the fight. Updated in the spec, D5, task 3.5 and GM rules v2.
- `npx openspec validate fight-chapter-structure` passes after both fixes.

### Archive note (task 6.3)
When `campaign-chapter-format` archives, fold the fight-chapters precedence (fight chapters replace items 3 and 4 of the campaign format, the per-character sections and the player STATUS table) into the `chapter-format` spec, so the two specs do not contradict each other.

### Open owner decisions
1. Reality Check wording (item 4).
2. Whether the HxH story switches from `turning_point` to `opening_call`. No story's `turn_config` is changed by this work.
3. Regen wording ("% of maximum") for stories that track tiredness only as Condition bands.
4. Confirm the exception that lets a player character's own yield, flight or surrender end a serious fight before the 2-stop minimum.
5. Whether the 2-stop minimum also applies under `turning_point`, the default. Today it has a 5-stop cap and no minimum (review finding 5).
6. `opening_call` with a 2-stop minimum leaves no path where a serious fight is the opening call plus one decisive stop. Keep the floor, or allow one stop under `opening_call` (finding 6).
7. Confirm the Manager's tie-break that a named opponent the characters already have history with counts as a serious fight (finding 7, with decision 4).
8. The Options prompt asks for one clause saying what each option risks or costs, while GM rules v2 says "No risk labels". Pick one (finding 8).

These are prompt-table wording. The build goes ahead with the current text, and each is a one-line change once the owner decides.

## 2026-11-30: independent spec review (Sonnet)

Reviewer: Claude Sonnet, a different model from the author (Opus). Report: `handoffs/2026-11-30-done-review-fight-chapter-structure-spec.md`. 13 findings: 4 fix-now, 4 owner-decision, 5 low or notes. The Manager checked findings 1-3 against the code before applying them.

### Fix-now, applied
1. **Standings header would not import.** The header began `Combatant`, but `chapter-parser.ts` finds the name column only by the synonyms `character` and `pc`, so `parseHorizontalStatusTable` would return null for every fight chapter.
   - Root cause: the header was written for the narrator's reading and never checked against the import parser that reads the same table.
   - Fix: the first header is `Character` in the spec, D5, task 3.3, task 4.4, GM rules v2 and the Builder handoff.
2. **Voice Lab fog bug in the cinematic views.** `upcomingFog = fog && !isActive && isTele` fogs every non-active line in teleprompter and reader, including lines already played, and fogs nothing in the focus view. Task 5.2 as first written ("teleprompter and reader stay fogged as now") would have kept the first half.
   - Root cause: `upcomingFog` never compares a segment's index to the active index. It decides by view only.
   - Fix: one rule for every view, `fog && (idx < 0 || i > idx)`, the rule the list view already uses. Played lines are shown everywhere, and everything is hidden before playback starts. Updated in D9, task 5.2, the voice-lab-read-along spec (two new scenarios) and the Voice Lab handoff.
3. **The fight line could be forged.** `readPreviousFightStop` searched the whole previous chapter. The choice echo repeats player-typed text, so a player could type a `**Fight:**` line and set the stop count.
   - Root cause: the helper's search range was the whole prose, not the narrator-written STATUS block.
   - Fix: it reads only after the last line that is exactly `## STATUS`, and returns null without one. A forged-line test is added (task 2.2). A null count means stop 1, which is documented as an accepted limit.
4. **Exertion line named a column that does not exist.** The no-resource line pointed at a "Condition column", which the standard chapter format does not have.
   - Fix: it now says exertion shows "through the tiredness and injury bands the story already uses" (spec, D6).

### Low, applied
- Finding 9: task 1.6 tests that the three pause tables' key sets equal `registeredCombatPauseValues()`, and that an unknown value resolves as `turning_point`.
- Finding 11: the lookup is named `combatPauseAllowsAutoSplit(value: string): boolean` (task 1.3), and the scene line is a non-spoken meta segment in the Voice Lab parser (task 5.3, D8, spec).
- Finding 10: null means stop 1, now stated in the spec and D3.

### Notes, no change
- Finding 12: README line 3 refers to the 2026-11-21 addition and is still true; the status line already says "amended 2026-11-30". The `chapter-format` delta depends on archive order (covered by the archive note above). The Voice Lab is gitignored, so its changes are not versioned.
- Finding 13: `gm-rules/README.md:29` names a real player. The same names have been in `gm-rules/lessons-from-past-campaigns.md` since commit 77698dd, already pushed to the public origin. Editing one line would not remove them, so this goes to the owner as one decision about the whole folder and its history.

`npx openspec validate fight-chapter-structure` passes after the fixes.

### Review
Spec review done. Next: Codex Terra Builder jobs (engine/prompt/docs; Voice Lab), then a Sol review of each.

### GM rules v2 amendment review (task 6.4), 2026-11-30 19:31 CST
Reviewed by a Claude Haiku subagent (not the author), read-only, against ten checks: skeleton kept; scaffolding capped at about a fifth; 2-4 options that differ; 2-5 stops for serious fights and one chapter for trivial ones; `Character` first in the standings header; closing call last in the final phase, after any coda; exertion through condition bands, no "Condition column"; fight rules story-specific; no real names; no internal contradictions. **APPROVE**, all ten pass, no fix-now items.

Optional wording notes, not applied:
- `over: <winner> won` reads oddly for a fight ended by flight or surrender. Kept as written: the owner asked for a definitive winner, and the engine reads only the `over:` prefix.
- The `Condition` standings column is always present, and the no-reserve exertion line names the bands without naming that column. Harmless; left for the owner.

### Voice Lab review (tasks 5.1-5.4), 2026-11-30
Codex Sol: **APPROVE**, no fix-now or owner-decision findings (`handoffs/2026-11-30-done-review-voice-lab-fog.md`). Its limits: the epigraph, mid-prose pipe-line, leading-blank and adjacent stored-tag cases were checked by hand, not as permanent tests. `shouldFog.test.ts` tests the helper, not the JSX/CSS.

Manager browser check, 2026-11-30 19:45: **PASS**. The Claude in Chrome extension was not connected, so the check ran as a scripted headless Chrome session over the DevTools protocol against the local dev server (Vite 5173, TTS 8000). Two made-up chapters (Ada and Ben; one with a blank line after the scene line and one without) were parsed in the Chapter tab with "hide ahead" turned on. Results were the same for both:
- Before playback, every list row is blurred, including the scene line, the headings and STATUS. Focus view shows only "Press Space or ▶ to start." In teleprompter and reader, every line is word-fogged and every heading blurred.
- During playback, started on the first dialogue line after heading 1 and then paused, everything before the active line is clear. The active line shows its spoken words and fogs the rest; for example, chapter A had 2 words spoken and 5 fogged. Everything after it is blurred, including the next heading and STATUS. Focus, teleprompter and reader all agree.
- With "hide ahead" off, nothing is fogged in any view.
- The scene line gets the `skip:` voice (it is never spoken) and is never shown in cinematic mode.

The screenshots were checked visually as well. The script and screenshots stay in the session scratchpad, not the repo, because the Voice Lab is gitignored.

### Engine review (tasks 1-4, 6.1, 6.2), 2026-11-30 19:51 CST
Builder: Codex Terra on account B. The session was killed at 19:37 after the code, docs and task ticks were done, and resumed at 19:47 only to write its done note (`handoffs/2026-11-30-done-fight-chapter-structure.md`). The Builder's sandbox app build failed with `spawn EPERM`. The Manager re-ran the checks outside the sandbox at 19:46: `npm test` 262 files / 3617 passed / 3 skipped; `npm run typecheck` exit 0; `npm run build` exit 0. Task 7.1 ticked.

Reviewer: Codex Sol (`handoffs/2026-11-30-done-review-fight-chapter-structure.md`). Verdict **CHANGES NEEDED**, two P2 fix-now findings, both dispatched to the Builder in `handoffs/2026-11-30-builder-fight-chapter-structure-fixes.md`:
1. Inherited object keys bypass the unknown-value fallback. Root cause: the pause tables are plain objects read by bracket access, so a stored value such as `constructor` or `__proto__` returns a prototype member instead of falling back to `turning_point`. The auto-split lookup then returns a non-boolean, and the marker instruction is suppressed. This only arises from malformed stored config, because the validators reject such values.
2. The untracked exertion test would not catch an invented resource. Root cause: it asserted a substring rather than the full selected line.

The Sol answers on injection safety, auto-split gating, registry use, the no-genre rule, prompt placement, parser compatibility and docs were all clean.

### Review fixes, 2026-11-30 19:57 CST
Builder: Codex Terra on account B (`handoffs/2026-11-30-done-fight-chapter-structure-fixes.md`). Reviewer: the Manager, not the author. Verdict: **APPROVE**.
- **Finding 1, fixed.** One own-property helper (`ownTableValue`, using `Object.hasOwn`) now serves every lookup of the pause, budget, minimum, auto-split and regen tables. `constructor`, `toString`, `__proto__` and `hasOwnProperty` now behave like any unknown value, and regression tests cover them.
- **Finding 2, fixed.** For a null and an omitted resource label, the test now asserts the full untracked exertion line and checks that the tracked line is absent.
- **Manager checks:** `npm test` 262 files / 3621 passed / 3 skipped; typecheck exit 0; build exit 0.
- **Follow-up, pre-existing and outside this change:** the content rating, conflict policy and pacing lookups still use plain bracket access.

The engine work is closed. Item 4 and the owner decisions listed above stay open.

## 2026-11-30: owner decisions settled

The owner answered the open decisions with "go with whatever is recommended from 1-7" and told the Manager to fix the dispatch script itself. The Manager's recommendations were applied as follows (design "Owner decisions taken"):
1. **Reality Check wording:** D12. Each answer explains itself through the world's rules or a precedent the story has already shown, names the catch in one line, and never says whether the move succeeds or how the action ends.
2. **HxH story switches to `opening_call`:** a one-off local data edit, recorded below. No code default changes.
3. **Regen for stories with no tracked resource:** D11. Band-only stories move one tiredness band toward fresh after every third (`slow`), second (`standard`) or each (`fast`) turn with no fighting. Tracked stories keep the percentage text byte for byte.
4. **Yield, flee or surrender exception:** confirmed.
5. **`turning_point`:** keeps the 5-stop cap and no floor.
6. **`opening_call`:** 1 to 5 stops; no first-chapter minimum line (D2, D3).
7. **Named-opponent tie-break:** confirmed.
8. **Options:** the per-option risk clause is dropped and "No risk labels" is added, matching GM rules v2 (D8).

Spec, design, both delta specs and tasks section 8 updated; `npx openspec validate fight-chapter-structure` passes. Builder job for tasks 8.1-8.6: `handoffs/2026-11-30-builder-fight-chapter-owner-decisions.md` (Codex Terra, account A). GM rules v2 and README amended for 8.7.

### Housekeeping done with these decisions
- **`codex-dispatch.ps1` crash (account A).** Every account-A dispatch failed at line 209. Root cause: the slot-liveness check called `$p.StartTime.ToUniversalTime()` on a process found by a reused PID; that PID belonged to a protected system process whose `StartTime` is null, so the call threw before the slot could be judged stale. Fix: read `StartTime` inside a `try`, treat a null or unreadable start time as not alive. Backup of the old script kept in the Manager's scratchpad.
- **Real names in `gm-rules/`.** The repo is public. Player names in `gm-rules/` were replaced with made-up names (Rook, Ben, Korr, Dell). Names remain in older tracked files and in pushed history; that is a separate owner decision, and history is not rewritten.
- **`.gitignore`:** `handoffs/logs/*.jsonl` added so new Codex transcripts are not committed. Already-tracked transcripts stay tracked until the owner decides.

### HxH story switched to `opening_call` (decision 2)
Local Supabase only, 2026-11-30. `stories` had 6 rows before and 6 after. `update stories set turn_config = jsonb_set(turn_config,'{combat_pause}','"opening_call"') where id = 'ce8d85ba-…'` returned UPDATE 1. `combat_pause` went from `turning_point` to `opening_call`; every other `turn_config` key was unchanged. No history row was written, because `setCombatPause` does not write one either (it only merges `turn_config`).

### Task 8.7 review (GM rules v2 and README)
Reviewer: a Haiku subagent; the author was Opus. Verdict: CHANGES NEEDED, with four fix-now items. All four are applied:
1. "What is lost stays lost" and "Costs stick" contradicted the new recovery sentence. Both now defer to the recovery rule.
2. The README row title said "minimum two stops". It now reads "Serious fights: 2 to 5 stops (1 to 5 on an opening call)".
3. The README decision paragraph stated the 2-stop floor with no exception. The exception is now inline.
4. The recovery rule did not say who sets the share or the chapter count. It now says the story's house rules set both.

Optional finding 6 was also taken: "opening call" now names the StoryForge `opening_call` setting.

Optional finding 5 was not taken. It suggested dropping "risk" from "differ in approach, target or risk". "No risk labels" bans labels, not variety, and the engine keeps the same line.

Optional finding 7 needed no change. The name grep of `gm-rules/` came back clean, and "John Tayo" and "Sally" are campaign NPCs in a dropped-threads list.

Task 8.7 is done.

### Review of tasks 8.1-8.6 and the `play-rules.tsx` help text
Reviewer: Codex Sol. The authors were Codex Terra (engine, tests, docs) and Opus (help text). Done note: `handoffs/2026-11-30-done-review-fight-chapter-owner-decisions.md`.

Verdict: CHANGES NEEDED, with one P3 docs finding and no runtime defect. Sol confirmed these points:
- The tracked regen text is byte-identical to `8c216bc`.
- Both regen levels use `ownTableValue`.
- The tracked/untracked choice uses the same `resourceLabel?.trim()` test as the exertion line.
- The registry is unchanged and the validators behave as before.
- `opening_call` has no first-chapter minimum, and `before_first_blow` is unchanged.

**The finding: the docs Options bullet still said "risk-bearing choices".** Root cause: the Builder updated the pacing, regen and Reality Check text on the docs page but missed the Options bullet. The Manager rewrote the bullet.

A Haiku check of the rewrite (FAIL) found that the new bullet also banned "a per-option cost clause", which the prompt does not say. Root cause: the Manager paraphrased the old prompt's rule instead of copying the new one. That phrase was dropped, and the bullet now matches the prompt's Options lines: 2–4 concrete actions, grounded in state and open threads, differing in approach, target or risk, and no risk labels.

### Task 8.8 final checks (Manager)
| Check | Result |
|---|---|
| `npm test` | 262 files; 3625 passed, 3 skipped |
| `npm run typecheck` | exit 0 |
| `npm run build` (web) | exit 0 |
| docs `npm run build` | exit 0, rerun after the final docs edit |
| `npx openspec validate fight-chapter-structure` | valid |

The web checks ran on the final engine code. Only the docs page changed after them. Task 8.8 is done.
