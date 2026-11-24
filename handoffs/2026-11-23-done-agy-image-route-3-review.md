# Review: agy image route, fix round 3

Reviewer: Claude Opus (subagent). Author of the reviewed work: Claude Sonnet (different model).

**Files reviewed:**
- `handoffs/2026-11-23-done-agy-image-route-2-review.md`
- `handoffs/2026-11-23-done-agy-image-route-3.md`
- In `apps/web/src`:
  - `lib/engine/image-prompts.ts` (+ test)
  - `lib/engine/chapter-illustration.ts`
  - `app/stories/[storyId]/illustration-actions.ts` (+ test)
  - `app/stories/[storyId]/chapter-images-data.ts`
  - `lib/ai/agy-image-bridge.test.ts` (new cases)
  - `lib/ai/gateway.ts`, `lib/ai/media-gateway.ts` (error text)
  - `inngest/functions/generate-chapter-video.ts`
- Migrations: `chapters`, `chapter_media`

**Not done:** no `agy` or model call, no process start or kill, no `.env*` read, no database command, no git write, no build, nothing deleted, no code edited.

## Verdict

**APPROVE.** Round 2's fix-now finding (no hidden-chapter guard on the automatic path) is closed on every image path, using fresh database reads. Round 2's minor findings 4, 5 and 7 are also addressed.

No fix-now findings remain. The two owner-decision items are a pre-existing video path and a pre-existing RLS design; neither is a regression from this round.

## Check 1: is the leak closed on every path?

| Path | Guard | Fresh read? |
|---|---|---|
| Automatic queue (`runOneImagePromptGeneration`, `image-prompts.ts:98`) | `generatePrompts` selects `hidden_at` (`:165`) and returns `null` at `:179`. This happens before the illustration flag, the entity read, key resolution, `callStructured` and any usage write. | Yes: the same query as the prose read. |
| Stale-claim retry | Same function; a reclaimed job reads the chapter again. | Yes |
| Manual regenerate (`regenerateChapterImages`, `chapter-illustration.ts:156-167`) | Calls `generatePrompts` and returns at `:163` on `null`, before any write or queue. | Yes |
| "Generate images" action (`illustration-actions.ts:39-44`) | Refuses on the server before `after()`. Inside `after()`, the regenerate call re-checks through `generatePrompts`, which closes round 2's minor finding 5. | Yes, twice |
| Render step (`renderChapterImage`, `chapter-illustration.ts:204-206`) | Re-reads `chapters.hidden_at` per image. This is after the provenance check and before key resolution and `generateImage`. A hidden chapter or a failed read throws into the existing catch. | Yes, once per image |
| `generateChapterImage(id)` (`:174`) | No `freshPrompt`, so it throws on provenance at `:202` before anything is sent. It has no production caller. | n/a |

- **Remaining window:**
  - A chapter hidden while the summarizer call is in flight still has that one call complete. Its prompts then hit the render-time guard, so nothing reaches the image route.
  - A chapter hidden while one image's `generateImage` is in flight lets that single render finish. Later images in the loop are stopped.
  - The only gap between the check and the send is key resolution, a few milliseconds. This cannot be removed without a transactional lock, and is acceptable.
- **No production worker for the automatic path.** No `/api/worker/image-prompts` route or scheduled drain calls `runOneImagePromptGeneration`; only the extraction and memory workers are drained. The automatic path is therefore dormant today, but it is guarded for when it is wired up.

## Check 2: settling, publication, usage

- **Settling:** a hidden skip marks the queue row `complete` (`image-prompts.ts:116`) and returns `skipped: true` (`:117`). No exception is thrown, so there is no `failed` row, no retry and no stale-claim loop.
- **Publication (rule 2):** untouched. The test at `image-prompts.test.ts:443-444` asserts that nothing is written to `chapters` and that `published_at` is unchanged.
- **Usage (rule 8):**
  - The hidden return happens before `createUsageRecorder` and before any model call, so no `usage_log` row is written without a call.
  - The render-time throw happens before `generateImage`, so nothing billed goes unlogged.
  - Billed calls keep their existing recording, including on failure (`media-gateway.ts`; the `image-prompts.test.ts:478-491` per-attempt test still passes).

## Check 3: who sees the "Chapter is hidden; image not generated." row?

- **In the app:**
  - `loadChapterImages` takes its chapter list from `listChapters`, which removes hidden chapters for non-managers.
  - `buildChapterImageViews` then drops image rows for chapters outside that list.
  - It fills `error` only for owner/GM.
  - So players see neither the row nor its text for a hidden chapter, and no existence leak occurs through the UI.
- **Through the database API directly:**
  - `chapter_images_select` (`supabase/migrations/20260823000001_chapter_media.sql:51`) gates only on `is_story_member`. Any member with the anon key and their session can read `prompt` and `error` for every chapter.
  - `chapters_select` (`20260812000004_chapters.sql:34`) has the same gate, so members can already read a hidden chapter's own row and prose.
  - The failed image row therefore reveals nothing beyond what is already exposed. Hiding is enforced only in the app layer; the moderation migration says "No RLS change".
- **Marking:** owner-decision (finding 2), not fix-now.

## Check 4: can "Image generation failed: <message>" carry sensitive data?

Low risk.
- **Already sanitized upstream:**
  - Provider HTTP errors become a generic "<role> request failed (<status>)", with the body kept only as `cause` (`gateway.ts:281`).
  - `StructuredOutputError`, the credit and rate-limit errors, and `MediaGenerationError` all use fixed strings.
- **What can still appear:**
  - Postgres/PostgREST messages (for example "Failed to read chapter: ...")
  - permission errors from `requireRole`
  - spend-cap messages
  - network errors such as a refused localhost port
  - the local-bridge hint naming a script path
- **What cannot appear:** keys, tokens, prose or prompt text.
- The text is capped at 300 characters.
- It is shown in the UI to managers only. Members can still read it through the RLS exposure described under check 3.

## Check 5: test adequacy

- **`image-prompts.test.ts:432-475` (hidden chapters):** good coverage.
  - A skip with no model call, key lookup, render or image row; the queue ends `complete` and publication is unchanged.
  - The visible control case.
  - Manual regenerate.
  - Hidden after prompt writing, which gives a `failed` row matching `/hidden/` and no render.
- **`illustration-actions.test.ts:74-81`:** a rejected failure-row insert is logged. Adequate.
- **`agy-image-bridge.test.ts:190-207` (stale file):**
  - The fake clock is scoped to `Date` only and restored in `finally`.
  - It moves the job's start an hour ahead, so a file stamped "now" (Windows `birthtime`) falls below `startMs - 2000`. This correctly works around Windows not letting `birthtime` be backdated.
- **`agy-image-bridge.test.ts:209-224` (symlink):**
  - Skipped with a reason on EPERM. The verbose run below confirms this is the 1 skip.
  - Where symlinks are allowed it is a real test: the target is a valid PNG outside the brain folder, so following the link would return bytes and fail the test.
  - Not exercised on this machine, as the builder reported.
- **`agy-image-bridge.test.ts:226-233` (413):** 80 KB in two chunks exceeds the 64 KB cap, and `run` is never called. Adequate.
- **Minor gaps (not blocking):**
  - No test covers the render-time chapter read failing.
  - No test asserts that the render-time hidden check runs before key resolution (`keyUsers` stays empty). The code order is correct.

## Check 6: genre, universe and media conditionals

None added. The new branches test only `hidden_at`, the existing illustration flag, `freshPrompt` and error results.

## Findings

1. **owner-decision:** the video path does not check `hidden_at`.
   - Where: `apps/web/src/inngest/functions/generate-chapter-video.ts:59` selects `prose` only, and `:112` sends projected chapter prose to the video provider. It also seeds from a completed chapter image.
   - Callers: triggered by `requestChapterVideo` / `retryChapterVideo` in `lib/engine/chapter-video.ts` (owner/GM). These have no UI callers today, so the path is dormant.
   - Status: outside this round's image scope, and not a regression.
   - Recommendation: apply the same fresh `hidden_at` check before the provider call when video is next touched, or now if the owner wants it.
2. **owner-decision:** app-level hiding versus RLS.
   - Where: `supabase/migrations/20260823000001_chapter_media.sql:51` (`chapter_images_select`) and `20260812000004_chapters.sql:34` (`chapters_select`) gate on story membership only.
   - Effect: a member using the API directly can read hidden chapters' prose, and every image row's `prompt` and `error`.
   - This is pre-existing and by design ("No RLS change" in the moderation migration).
   - The owner should decide whether hidden chapters, and their image rows, need an RLS gate (`hidden_at is null or` manager) rather than app-level filtering.
3. **owner-decision:** round 2's finding 3 still stands. Members see the plain "Image failed" row for visible chapters, and the builder asks the same question in the done note. The comment at `illustration-actions.ts:60-61` is now accurate.
4. **minor:** a skipped hidden chapter is not regenerated automatically after it is unhidden, because its queue row is `complete`. The owner or GM must use "Generate images". This is acceptable and arguably correct.
5. **minor:** the render-time hidden throw leaves a `failed` row instead of skipping silently. The builder raised this as an open question. A `failed` row is useful to managers and invisible to players in the UI, so I recommend keeping it.
6. **minor:** test gaps as listed under check 5: the render-time read failure, and the check order relative to key resolution.
7. **note:** `runOneImagePromptGeneration` has no production worker route (check 1).

## Check output (from apps/web)

```
npx vitest run src/lib/engine src/lib/ai "src/app/stories/[storyId]"
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  116 passed (116)
      Tests  1711 passed | 1 skipped (1712)
   Start at  22:15:37
   Duration  4.46s (transform 7.97s, setup 0ms, import 23.31s, tests 10.67s, environment 11ms)

VITEST EXIT=0

npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit

TYPECHECK EXIT=0

npx vitest run src/lib/ai/agy-image-bridge --reporter=verbose   (to identify the skip)
 ✓ ... refuses a non-image or a stale file in the brain folder and an unsafe conversation id
 ✓ ... ignores an image in the brain folder that predates the job
 ↓ ... skips a symlinked image in the brain folder [symlink creation refused on this machine: EPERM: operation not permitted, symlink '...\agy-outside-ktnrXb\target.png' -> '...\agy-brain-QcQJgl\11111111-...\link.png']
 ✓ ... answers 413 for an oversized request body without running agy
 Test Files  1 passed (1)
      Tests  16 passed | 1 skipped (17)
EXIT=0
```
