# Done: image style follow-ups R1, R2 review (Reviewer, Claude Opus)

Brief: `2026-11-25-reviewer-image-style-followups.md`. Builder: Claude Sonnet (`2026-11-25-done-image-style-followups.md`).

## Verdict

**APPROVE.** R1 and R2 are fixed as briefed. The earlier image-consistency work in both files is intact after the stash/pop. No project rule is broken. The findings below are low or info; none blocks.

## Ranked findings

**F1 (low, owner-decision) `apps/web/src/lib/engine/chapter-illustration.ts:331-336`: the re-run renders the whole batch again, not just the stalled row**
- On `'rerun'`, `generateFreshPromptsAndQueue` writes fresh prompts and queues a full new batch, so scenes that already completed are rendered (and billed) again.
- This is consistent with the display: `latestBatchRows` (`chapter-images-batch.ts:65`) shows only the newest batch, so a stalled-row-only re-run would show a one-image "batch". The old complete row is kept, never overwritten or deleted.
- The brief allowed either option ("re-run only the stalled prompts, or the batch"). Owner call: accept N renders per recovery, or build a per-row re-run (a larger change to batch display).

**F2 (low, fix-now when convenient) `apps/web/src/lib/engine/chapter-illustration.test.ts:645-654`: the new R2 test is loose**
- It asserts `calls.length > 0` and `size > 2`. It does not assert the new batch was queued with the retry marker (`retry: true`), so a regression that dropped the marker on this path (which would allow a second auto re-run later) would pass.
- Suggest: make the fake gateway fail or hold one render so a new row stays queued/failed, and assert its `error` was `RETRY_MARKER` at insert, or assert the exact call count for the fake prompt set.

**F3 (info) cross-process gap is slightly wider on the re-run path**
- With `stale === 'rerun'` the auto path no longer checks for fresh `queued` rows. In one process `autoInFlight` still blocks a concurrent manual batch, so there is no gap. Across processes a fresh batch from another instance would not block the re-run. This is the existing R3 (owner already asked); local single-process is unaffected.

**F4 (info) the auto re-run path is rarely reachable**
- `autoIllustrateChapter` is only called from `scheduleAutoIllustration` at publish (`turns.ts:990`), and rows of a just-published chapter cannot yet be 15 minutes old. So this code mostly matters if a chapter id is re-published or the trigger is reused. Same as earlier R5; manual Generate is the normal recovery and it already re-ran correctly.

**F5 (nit) `apps/web/src/lib/ai/media-gateway.ts:155`** doc comment still says "Render one manga-style panel image". Text only; no prompt effect. `generateVideo` (line 288) still prepends `Anime-style animation.`: that is the video route, outside R1's image scope, noted for whoever owns video style.

## Answers to the brief's questions

1. **R1: yes.** `imageEndpointFor` (`media-gateway.ts:143-152`) now sends `prompt` unchanged on the OpenRouter route; the agy route (line 137) was already clean. The only style text comes from `withImageStyle` at `chapter-illustration.ts:403`, applied once, after `loadCharacterReferences`. A repo grep for manga/anime/screentone/"art style" in `src` and `scripts` finds no other image-prompt prefix; the only other `generateImage` caller is `scripts/model-bakeoff.ts` (a bench script, passes its own prompt, no style added). `DEFAULT_IMAGE_STYLE` is the only place the manga style lives.
2. **R2: yes, with F1/F2.**
   - Re-run happens: the complete-row guard is skipped only when `settleStaleQueued` returned `'rerun'` (line 331); `'exhausted'` still returns at line 328; `'none'` keeps the original guard.
   - Exactly once / no loop: the re-run batch is queued with `retry: true`, so its rows carry `RETRY_MARKER`; if one of them stalls, the next pass gets `'exhausted'` and stops. The auto path runs once per publish.
   - No deletes: only `update` of status/error and new inserts.
   - Rule 2: unchanged; `autoIllustrateChapter` catches everything and runs in `after()`.
   - Rule 8: every render goes through `generateImage` with `createUsageRecorder`; the summarizer through `callStructured`. Failure paths record usage (`media-gateway.ts:210-215`).
   - Complete rows are never updated or deleted on this path; see F1 for the re-render cost.
3. **Stash/pop integrity: intact.** Checked against `2026-11-25-done-image-consistency.md`: stale-row settling (`settleStaleQueued`, `isStaleQueued`, lines 230-264), retry marker (217, 177, 254), stalled-once/twice messages (218-219), style prepend after reference loading (401-403), "already generating" guard in `regenerateChapterImages` (286-290) with `CHAPTER_BUSY_MESSAGE`, `isChapterGenerating` export (270) used by `illustration-actions.ts:68`, F2 `recordAutoFailure` (347-355). All four related test files pass (below).
4. **New tests fail without their code: yes, by reading.** The media-gateway test asserts `text === prompt` and no `/manga/i`, which the old prefix breaks. The R2 test fails with an unconditional guard (the complete row returns early, `calls` stays 0). The Builder also reports reverting and seeing them fail. I did not revert code (read-only).

## Checks (from apps/web)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

src/lib/engine/import-reference-images.test.ts(7,93): error TS2305: Module '"../../../scripts/import-reference-images.mjs"' has no exported member 'stripSecretSections'.
EXIT 2
```

`npm test`:
```
 ❯ src/lib/engine/import-reference-images.test.ts:122:5
 Test Files  1 failed | 237 passed (238)
      Tests  53 failed | 3115 passed | 2 skipped (3170)
   Duration  14.58s
EXIT 1
```

Both failures are in the import-reference-images script/test, which another Builder is editing now (named out of scope in the brief). Not this change.

Targeted run of this change's files:
```
npx vitest run src/lib/ai/media-gateway.test.ts src/lib/engine/chapter-illustration.test.ts src/lib/engine/turns.test.ts src/app/stories/[storyId]/illustration-actions.test.ts
 Test Files  4 passed (4)
      Tests  210 passed (210)
EXIT 0
```

## Failed or skipped

- Full typecheck and `npm test` exit non-zero because of the out-of-scope import-reference-images work in progress.
- Q4 answered by reading the tests, not by reverting code.
- No git, build, database, supabase or model calls. No `.env*` or campaign folders read.

## Files changed

This note only.

## Open questions for the owner

1. F1: keep full-batch re-render on stall recovery (simple, matches latest-batch display, costs N images), or ask for a stalled-row-only re-run?
