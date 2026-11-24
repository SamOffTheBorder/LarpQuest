# Handoff: review dice Phase B part 3d (chapter roll log on the story page)

**From:** Manager  **To:** Reviewer (Codex on `gpt-6.1-sol`; a different model than the author, Codex on `gpt-6.1-terra`)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 3.3, review 1

## Goal
Decide whether each published chapter shows its turn's rolls to each reader in exactly the projection that reader is allowed, read-only, with nothing protected reaching the browser, and whether the new read is correct and bounded.

## Read first
- `handoffs/2026-11-22-builder-dice-phase-b3d-chapter-roll-log.md` (eight binding decisions) and `handoffs/2026-11-22-done-dice-phase-b3d-chapter-roll-log.md`
- `openspec/changes/dice-roll-system/specs/dice-resolution/spec.md` requirements "Visible audited overrides and visibility settings" and "Readable and accessible reveal"; `design.md` D6 last paragraph; `tasks.md` 3.3
- Under `apps/web/src`: the new grouped read in `lib/engine/dice.ts` and its tests in `dice.test.ts` ("chapter roll batches"); `turnId` in `lib/engine/chapters.ts` and its test; the new `app/stories/[storyId]/chapter-dice-data.ts`, `chapter-dice-data.test.ts`, `chapter-dice-page.test.ts`, `dice-member-names.ts`; the chapter card in `app/stories/[storyId]/page.tsx`; `dice-panel-data.ts` (now using the shared name helper); `components/dice-roll-log.tsx` and `dice-roll-view.ts` if changed
- The accepted pieces it builds on (read only): `listDiceRolls`, `projectRoll`, `viewerRole` in `dice.ts`; the re-review section of `handoffs/2026-11-22-done-dice-phase-b3a-turn-panel-review.md`
- `CLAUDE.md` constraint 1; `apps/web/AGENTS.md` (Next.js 16)

## Questions to answer
1. **The read.** Membership checked once, before any roll query, the same way `listDiceRolls` does; the actor's real role used for projection (not the export's spectator role, not owner); overrides read only for rolls the actor may see in full, by the same rule as `listDiceRolls` (compare the two expressions); every query bounded to the story; turn ids validated; an empty list makes no roll query; paging has a stable total order and terminates; turn ids and roll ids batched; rows grouped by turn with order preserved. Did any existing function in `dice.ts` change (the builder says none; the exports job's functions sit next to it)?
2. **Can a turn id from another story be supplied, and what comes back?** The page takes turn ids from the chapters it loaded; trace whether anything lets a caller choose them, and confirm the story filter makes a foreign id return nothing.
3. **`turnId` on `Chapter`.** Additive; which column it comes from; does adding it change what `listChapters` returns to any other caller or leak anything a member could not already know (a turn id of a chapter they can see)? Does any place serialise the whole `Chapter` to the browser or to an export where the new field now appears?
4. **Projection to the browser.** The loader builds `RollView` values field by field through the accepted `rollView`; nothing from the service receipt is spread; names resolved on the server with the role or `Member` fallback, never a raw user id; the shared name helper gives the turn panel the same output as before (compare).
5. **Read-only.** The chapter log is rendered with no override renderer and no reveal id; no form, button or server action is reachable from it; no animation class is applied. Is a chapter without rolls rendered with no dice heading at all, and how (was an optional prop added to the log; is the turn panel's default unchanged)?
6. **Which chapters.** Every chapter the page shows gets its own turn's rolls and no other's; a rolled-back or hidden chapter shown to a GM shows the GM's projection; a chapter with a null turn id is skipped without a query for it. Is the live turn's roll list ever shown twice (turn panel and a chapter)?
7. **Server and client boundary.** The loader is server-only; `chapter-reader.tsx` (client) imports nothing server-only; the log is passed as server-rendered children. Is `DiceRollLog` now rendered on the server inside a client parent's children, and is that valid in the installed Next.js (read the installed docs)?
8. **Cost.** The builder states four reads for 50 chapters with few rolls. Confirm by reading; say what the count is for a story with 300 chapters and 2,000 rolls, and whether the story page already loads all chapters at once (so this adds a constant number of batches, not one per chapter).
9. **Constraint 1.** No literal for a model, check, stat, tier, grade or audience value in the new files (run your own search).
10. **Tests.** Which test fails if: the read projected everyone as owner (the builder showed only the spectator mutation: is there a player-gets-hidden-marker assertion with planted secrets that would catch it?); overrides were read for all rolls; the story filter were dropped from a query; the loader spread the service receipt into the props; a chapter showed another chapter's rolls; the chapter log rendered an override control. Name any that would not.
11. Is task 3.3 accurately ticked (it also names reduced motion, accessible text, replay and no reroll on refresh: say which of those this job covers, which the accepted turn panel work covers, and which only a browser can show)?

## Scope
- **Do:** read; from `apps/web` run `npx vitest run "src/app/stories/[storyId]" src/components src/lib/engine/dice.test.ts src/lib/engine/chapters.test.ts --configLoader native --pool threads`, the full suite `npm test -- --configLoader native --pool threads` and `npm run typecheck`. Write only the review note under `handoffs/`.
- **Known concurrent work, not part of this review:** builders are editing `src/lib/ai/validator-call.ts`, `roles.ts`, `src/lib/engine/validator.ts`, `settings-actions.ts`, `model-settings.tsx`, and a test-only job is adding tests to `dice-settings*.test.ts`, `dice-actions.test.ts` and `dice-panel-data.test.ts` and will briefly break production files on purpose to prove its tests (then restore them). A failure located only there is theirs: rerun once after a minute, then report it with its location.
- **Do not:** edit any source, spec, migration or test; run database commands, builds, a dev server, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-dice-phase-b3d-chapter-roll-log-review.md`: ranked findings with file and line and a root cause, each marked fix-now or owner-decision; real check output; what was run versus read; what still needs a browser; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
