# Done: image consistency review (Reviewer, Claude Opus)

Brief: `2026-11-25-reviewer-image-consistency.md`. Builder: Claude Sonnet (`2026-11-25-done-image-consistency.md`).

## Verdict

**APPROVE**, with one small fix-now follow-up (R2) and one follow-up in a file outside the Builder's scope (R1). Neither breaks a project rule. The owner has already approved the Builder's three open questions, and the implementation matches what was approved.

## Ranked findings

**R1 (medium, owner-decision: needs a follow-up handoff) `apps/web/src/lib/ai/media-gateway.ts:150`**
- The OpenRouter image route still adds its own `` `Manga-style panel illustration. ${prompt}` `` in front of every prompt.
- Effect on that route:
  - A custom story style (for example "Soft watercolor") is contradicted by a hard-coded manga instruction.
  - The default style is effectively stated twice.
- That breaks "applied once" for OpenRouter. The agy route (line 137) and the agy bridge add no style, so they are clean.
- media-gateway.ts was outside the Builder's scope, and other Builders are editing it. So this is not a defect in this change, but the feature is not consistent until it is fixed.
- Fix: remove the hard-coded prefix and update the expectations in `media-gateway.test.ts` (about lines 50 and 68). Schedule it after the agy-bridge/gateway work lands.

**R2 (low, fix-now) `apps/web/src/lib/engine/chapter-illustration.ts:327-331`**
- Trigger: on the auto path, part of a batch completed and one row stalled.
- `settleStaleQueued` marks the stalled row failed with `STALLED_ONCE_ERROR` ("...Re-running once.") and returns 'rerun'.
- Line 331 then sees a `complete` row and returns.
- Result: no re-run happens, yet the row says one will.
- Nothing is lost (Generate images still works), but the message is wrong.
- Fix options:
  - Skip the complete-row check when `stale === 'rerun'`, so only the stalled prompts are re-run (or the batch is re-run).
  - Or write a neutral message when complete rows exist.
- There is no test for this case. Add one (seed one complete row plus one stale queued row).

**R3 (low, owner-decision) time-of-check race between server processes**
- What protects it today:
  - The manual and auto paths both use `autoInFlight`, with a synchronous `has` then `add` (`chapter-illustration.ts:286-287`, `318-319`). So within one Node process there is no gap.
  - The action-level check `isChapterGenerating` (`illustration-actions.ts:68`) is a fast-fail only. The real guard is inside `regenerateChapterImages`. A lost race inside `after()` ends in ChapterBusyError, which is swallowed and leaves no row. That is correct.
- The remaining gap:
  - Queued rows only exist after the summarizer call returns.
  - So two separate server instances (or a restart in the middle of a batch) could both pass the row check, and two batches would run.
- This is acceptable for the local single-process deployment. Fixing it for multiple instances would need a DB-level claim (for example a unique partial index or an advisory lock). Owner call whether that ever matters.

**R4 (low, owner-decision) staleness is measured by `created_at`, not progress**
- `STALE_QUEUED_MS` is 15 minutes from insert (`chapter-images-batch.ts`). A 12-image batch at concurrency 2 on a slow route (about 6 rounds of 150 s or more) can pass 15 minutes while still rendering.
- Effect while the batch is still rendering:
  - The page shows the rows as failed/retryable (`chapter-images-data.ts:48-50`).
  - Generate refuses with "already generating", because `autoInFlight` is held until the renders finish.
  - So the UI and the guard disagree for a while.
- Effect after a restart: settling marks such rows failed, and a late render can still overwrite one to `complete`.
- Cosmetic, with no data loss.
- Options: raise the cutoff, or scale it with the number of images in the batch.

**R5 (info) only fresh publications auto-recover**
- `autoIllustrateChapter` runs only when its chapter publishes. Old stale rows (for example on an earlier chapter) are recovered by the display mapping plus manual Generate, never automatically.
- This matches the brief.

## Answers to the brief's questions

1. **Brief items and F1-F4: yes.**
   - Storage: the style is stored at `turn_config.media.style`, merged and with no migration.
   - Validation: `imageStyleSchema = z.string().trim().min(1).max(300)` (`image-style.ts`). An empty value removes the key. An invalid stored value falls back to the default.
   - Applied once, in `renderChapterImage`:
     - It is added only after `loadCharacterReferences`, so name matching sees the scene without the style.
     - The stored `chapter_images.prompt` stays without the style.
   - No genre, universe or media branches (rule 1).
   - F1-F4 are covered by the tests the Builder lists. One exception: R1 means "applied once" does not hold on the OpenRouter route.
2. **Stale rows: safe.**
   - No deletes; only status/error updates.
   - Exactly one auto retry: the retry batch carries `RETRY_MARKER`, and a stale row that has it ends as 'exhausted' and the path returns.
   - No loop: the auto path runs once per publish and stops on exhausted.
   - Publication is never blocked (rule 2): `scheduleAutoIllustration` (`turns.ts:986`) uses `after()` with a detached fallback, and `autoIllustrateChapter` catches everything.
   - usage_log (rule 8): the summarizer goes through `callStructured` and renders go through `generateImage`, both with `createUsageRecorder`. The gateway records usage on failure.
   - The marker cannot be forged:
     - `isStaleQueued` requires `status === 'queued'`.
     - Queued rows get `error` only from the code's own insert (the marker or null).
     - Model and provider error text is written only together with `status: 'failed'`.
     - Users have no write path; writes use the service role and RLS covers the rest.
     - The comparison is exact equality.
3. **Race:** no gap inside one process. A cross-process gap remains (R3).
4. **Style input is owner/GM-only on the server.**
   - Where it is enforced:
     - `setImageStyle` calls `requireRole(owner, gm)`.
     - The settings page is also role-gated (`settings/page.tsx:30`).
     - A non-string input throws and comes back as an error message.
   - Injection risk:
     - The style text reaches only the image model, and the owner wrote it, so there is no privilege boundary to cross.
     - It never reaches the summarizer or any text model.
     - Newlines are not stripped (minor, owner-controlled).
5. **Summarizer prompt:**
   - Rules at `image-prompts.ts:48-57`:
     - Characters are named by their exact entity-list name plus a physical description.
     - No style or medium text.
     - GM notes are never used.
   - Inputs:
     - Prose and entity name/type go through `stripGmNotes` and are wrapped as untrusted sections.
     - Hidden chapters and flag-off return null before any model call. Tests assert zero `callStructured` calls for both.
   - Pre-existing nit, not this change: the system prompt says to carry over physical traits "recorded in entity data", but only name and type are sent.
6. **Builder's open questions:** the owner approved all three. No concrete defects found in how they are implemented. R2 is about the wording on the partial-batch auto path, not the marker design.
7. **Do the new tests fail without their code?** Yes, from reading the assertions (I did not revert any code):
   - Style tests: exact-prefix and single-occurrence assertions.
   - Stale re-run: without settling, the queued row makes the auto path skip and `calls` stays 0.
   - Already-retried: without the marker check it would re-run and `calls` would be 1.
   - Manual busy: without the guard, `regenerateChapterImages` would render.
   - `isChapterGenerating`: a new export.
   - Gap: the R2 case has no test.

## Files changed

This note only. No source edits.

## Checks (from apps/web)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit
EXIT 0
```

`npm test` (second run; the first gave 4 failed files / 1 failed test at a different moment because other Builders are editing files concurrently):
```
 ❯ src/lib/engine/import-reference-images.test.ts (63 tests | 16 failed | 1 skipped) 37ms
 FAIL  src/app/stories/[storyId]/chapter-dice-page.test.ts
 FAIL  src/app/stories/[storyId]/dice-actions.test.ts
 FAIL  src/app/stories/[storyId]/dice-settings-page.test.ts
 Test Files  4 failed | 231 passed (235)
      Tests  16 failed | 3098 passed | 2 skipped (3116)
EXIT 1
```
All failures are in the import-reference-images and dice files. The brief names those as other Builders' work in progress, so they are not this change. No image, illustration, style or turns test failed.

## Failed or skipped

- `npm test` exits 1 because of the out-of-scope files above. Every test in this change passes.
- Q7 was answered by reading the tests, not by reverting code (the review is read-only).
- No build, git, database, supabase or model calls. No `.env*` or campaign folders read.

## Open questions for the owner

1. R1: dispatch a follow-up to remove the hard-coded manga prefix in `media-gateway.ts` once the gateway/bridge Builders finish?
2. R3: is a multi-instance (DB-level) guard ever needed, or is local single-process the target?
3. R4: keep the 15-minute stale cutoff, or scale it with batch size?
