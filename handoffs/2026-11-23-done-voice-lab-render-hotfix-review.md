# Review: Voice Lab render hotfix (Piece A) and integration round 1 (Piece B)

Reviewer: Claude Opus subagent. The author of both pieces was Claude Sonnet.
Date: 2026-11-23.
The review was read-only apart from this note. I ran no processes, database or supabase commands, builds, or git writes.

## Verdicts

| Piece | Verdict | Summary |
|---|---|---|
| A. Render hotfix, fault 1 (snapshot fallback) | **APPROVE** | The render click no longer depends on `voice_cast`. The fallback is narrow and correct. |
| A. Render hotfix, fault 2 (persistent host) | **REQUEST CHANGES** | Auth and mount are sound, but keeping the iframe alive introduces a live-site regression: after a render, returning to Voice shows a stale chapter or "nothing rendered" (finding 1). |
| B. Integration round 1 | **APPROVE** | The 9 expectation updates are correct preset-derived values, not hidden overrides. The fast-free diagnosis was right, and the other builder has since applied the fix: all 4 Piece B test files now pass. |

The two halves of Piece A are independent. Fault 1 (`cast.ts`, `cast-repo.ts`, `snapshot/route.ts`, `cast-fallback.test.ts`) can stand on its own if the owner needs render working now and the host needs another pass.

## Findings, ranked

### Piece A

1. **HIGH, fix-now (live site). The persistent iframe never reloads the rendered chapter or re-syncs the roster when you come back to Voice.**
   - **Where:**
     - `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx:46-52`
     - `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx:1435-1493`
     - `experiments/voice-lab/web/src/App.tsx:56-84`
   - **Steps:**
     1. Open Voice (the iframe mounts, syncs and loads the latest chapter).
     2. Go to a chapter and click "Render with Voice Lab".
     3. Return to Voice. The workspace text says: "Return here to play the finished chapter."
   - **What happens:**
     - ChapterPlayer loads the latest StoryForge chapter once per `[props.storyId]`. It polls only while the status is not completed.
     - The `loaded`, `empty` and `error` states never reload. So the player still shows the previous chapter, or "no StoryForge chapter".
     - The iframe's refresh handler (`App.tsx:79-80`) calls only `refresh()`, which re-fetches `listCharacters`, not the chapter.
     - On the StoryForge side, `run()` fires only on mount (`:46`) and on window focus while active (`:47-52`). Becoming active again triggers nothing. Characters entered or edited in other sections are therefore not synced either, until the user clicks Sync roster or refocuses the window.
   - **Why it is a regression:** before this change, the page remounted the workspace on every visit, which re-synced and reloaded the latest chapter. This is the exact flow the owner is using.
   - **Fix options** (pick one):
     - **(a)** In `workspace.tsx`, run `run()` when `active` goes from false to true (track the previous value in a ref). Then also make the iframe's refresh message reload the latest StoryForge chapter, either by extending the `storyforge:voice-lab-refresh` handling so ChapterPlayer re-runs its load, or by adding a separate message.
     - **(b)** Bump the iframe `key` on reactivation after a render. This is simpler, but it loses the in-iframe state the persistence was meant to keep.
   - Option (a) keeps the point of fault 2. It touches `experiments/voice-lab/web`, so it needs scoping.
2. **MEDIUM, fix-now. The loading skeleton appears above the visible workspace when navigating to Voice.**
   - **Where:**
     - `apps/web/src/app/stories/[storyId]/loading.tsx:10`
     - `layout.tsx:69-70`
   - **What happens:**
     - `loading.tsx` wraps the layout's `{children}` in Suspense. The host is a sibling after `{children}`.
     - When navigating to `/voice-lab`, the host becomes visible immediately while the page's server work (`requireUser`, `requireRole`, `getStory`) is still pending. The `max-w-4xl flex-1` skeleton renders above it, then collapses to the empty slot div.
     - The result is a visible jump of the whole Voice Lab. This differs from the "identical visible result" goal. On a hard refresh both render together, so there is no jump there.
   - **Fix:** give `voice-lab/` its own empty `loading.tsx` that returns `null`, or decide visibility from the page instead of the pathname alone.
3. **LOW, owner-decision. A mid-session role downgrade keeps the host on screen.**
   - **Where:** `layout.tsx:70`, `voice-lab/page.tsx:15`.
   - **What happens:**
     - The layout's role is read once and persists across client navigations. If an owner or GM is downgraded while on the site, the Voice page itself will `notFound()` on the next visit.
     - But the persisted host still renders below the not-found UI, because its visibility is pathname-based.
   - **Mitigating factors:**
     - The snapshot route re-checks the role (`requireRole` before any data).
     - The sidecar and iframe are localhost-only and carry no StoryForge credentials.
     - The only props the host received are the story id and title, which the user already had.
   - **Option:** have the page render a marker (for example `data-voice-lab-slot`) and show the host only while that marker is present. This also fixes finding 2.
4. **LOW, owner-decision. The "Back to story" link was removed from the Voice page.**
   - **Where:** `voice-lab/page.tsx:13`. HEAD had it.
   - Seven other section pages still have one. The side nav covers navigation, so this is a consistency question only.
5. **LOW, fix-now (cheap). Full screen comes back by itself.**
   - **Where:** `workspace.tsx:17-18`.
   - `fullScreenRequested` survives while hidden. Return to Voice after leaving full screen via the nav, and full screen re-engages along with `overflow: hidden` on body.
   - **Fix:** reset `fullScreenRequested` when `active` goes false.
6. **INFO.** Audio started in the Voice Lab keeps playing while the host is hidden. This is probably desirable, but it is new behaviour; worth telling the owner.
7. **INFO.** `key={storyId}` (`layout.tsx:70`) is redundant: the `[storyId]` segment layout already remounts per story. It is harmless.
8. **INFO.** An empty cast now means "everyone", the same as the missing-table case (`cast.ts`, `resolveSnapshotCast`). This is intended interim behaviour until voice-lab-revamp 1.4. Task 1.4 must remove the empty-cast-means-all rule too, not only the missing-table branch.
9. **INFO.** `cast-voices-handler.ts` still calls `listCastEntityIds` directly. It will throw until the migration is applied. It is not on the render path.
   - The builder's trace admits it did not read `voice-lab-render-controls.tsx` line by line. My grep for `voice_cast|voiceCastRepo|listCastEntityIds` agrees there is no second render-path dependency.

### Piece B

10. **LOW, fix-now (doc only). The done note misdescribes the picker wording for creation fields.**
    - **Where:** `role-model-picker.tsx:54,70`.
    - The note says creation `model.*` fields read "Project default". In fact `field` strips `model.`, so creation pickers for tier roles (for example `model.narrator`) read "Tier default" with the hint "inherited from tier default, else project default".
    - This is *correct* behaviour: creation has tier pickers too (`premise-model-grid.tsx:125-127`), and `readCreationModelConfig` lets a tier cover a role (`premise-schema.ts:139-145`).
    - Only `premise` (no tier) shows "Project default". The code is fine; the note is wrong.
11. **LOW, fix-now (cosmetic).** The comment `// HEAD preset snapshots in MODEL_ROLES order` at `stories.test.ts:165` is no longer a HEAD snapshot: it now includes `voice_caster`, which HEAD lacks. Reword it to "current preset snapshots".
12. **INFO. The fast-free diagnosis was correct, and the fix has since landed.**
    - The other builder's in-progress edit added `voice_caster: bookkeeping` (`performance-profiles.ts:68`) and `voice_caster: 'openrouter/free'` to `fastFree` (`settings-actions.test.ts:156`). It also added `voice_caster` to `describeFastFreeModelConfig`'s local-role list (`performance-profiles.ts:75`).
    - The test now passes. That change belongs to the other builder and was not reviewed as part of this note, beyond confirming that it matches the diagnosis.

**Confirmed OK, Piece A:**
- `cast-repo.ts:30` passes `error.code`. postgrest-js 2.112.3 sets `error = JSON.parse(body)` on non-ok responses (`index.cjs:488-491`), so `PGRST205` and `42P01` reach `isMissingCastTableError`.
- Only those two codes are treated as a missing table. 42501 and plain errors are rethrown, and the route's catch still returns 404.
- `requireRole(['owner','gm'])` is awaited before any read.
- The roster shape `{entityId,name,description,type:'character',updatedAt}`, the filter (not archived, type `character` after trim and lowercase), the order, and the absence of a limit are all identical to `git show HEAD:` of the route.
- The role is decided server-side in the layout (`getRequestRole`). Players and spectators get no host element and no props in the RSC payload.
- Nothing mounts until the first Voice visit.
- A hard refresh on the Voice URL SSRs the host visible.
- `hidden` and `inert` work under React 19, and the element carries no display class.
- The focus listener detaches while inactive.
- The ready/refresh gate, `runningRef` in-flight guard, 8 s timer and origin/source/story checks are unchanged. While hidden, the 8 s timer still runs, and so does the iframe (it loads under `display:none`), so the "Unavailable" state is accurate.

**Confirmed OK, Piece B:**
- **The 9 updated expectations are correct.** `voice_caster` is appended to `MODEL_ROLES` (`roles.ts:30`), is in the bookkeeper tier (`roles.ts:38`) and in `CONFIGURABLE_TEXT_ROLES` (`roles.ts:113`), per design.md D3.
  - `fastDefaultModelConfig()` sets it to the qwen3 text model (`roles.ts:350`), the same as `extractor` and `summarizer`. Every preset already writes explicit values for every text role, so this is not a new override pattern. Resolved `usedFallback` is `false`, as for its siblings.
  - The all-free and local presets derive from `CONFIGURABLE_TEXT_ROLES`, so they pick it up the same way.
  - The `defaults` map in the tier test deliberately has no `voice_caster` entry, so the test does not bless the paid Haiku legacy default.
- **The new links resolve.**
  - `chapterSearchHref` gives `/stories/<id>/chapters?q=...#chapter-N` and omits `?` when the query is empty.
  - `chapters/page.tsx:25-28` reads `searchParams.q`.
  - The anchors are `id={\`chapter-${turnNumber}\`}` at `chapter-card.tsx:45`.
  - No stale `/stories/<id>#chapter-` link remains in `src`.
- **The added `revalidatePath('/stories/<id>/chapters')` (`chapter-import-actions.ts:43`) is harmless.** It runs before `redirect`, has the same auth context, and only invalidates the cache for the page being redirected to.

## Check output (from apps/web)

### `npx vitest run src/lib/voice-lab src/lib/voice-lab-messages.test.ts src/lib/search src/lib/story-sections.test.ts`
```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  9 passed (9)
      Tests  88 passed (88)
   Start at  21:14:19
   Duration  399ms (transform 421ms, setup 0ms, import 967ms, tests 124ms, environment 1ms)
EXIT=0
```

### `npm run typecheck`
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT=0
```

### `npx eslint` on the Piece A component files (voice-lab-host.tsx, workspace.tsx, voice-lab/page.tsx, layout.tsx): FAILING, exit 1
```
page.tsx:13:12       error  react-hooks/error-boundaries
workspace.tsx:46:26  error  react-hooks/set-state-in-effect   (useEffect(() => { void run(); }, [run]))
workspace.tsx:55:5   error  react-hooks/set-state-in-effect   (setFrame('waiting') in the message effect)
✖ 3 problems (3 errors, 0 warnings)
EXIT=1
```
- **`voice-lab-host.tsx` and `layout.tsx` are clean.** The host's render-phase `setOpened` is not flagged.
- **The two `workspace.tsx` errors are pre-existing.** They are the set-state-in-effect errors from the roster-fix round 3 review, and the builder's done note says lint was not run.
- **The `page.tsx:13` error-boundaries error is also pre-existing in form.** HEAD returned JSX inside the same `try`. The hotfix changed only what is returned.
- None of the three is a regression, but lint for these files was already red and remains red.

### Other builder's files (listed separately as asked)
- I ran `npx vitest run src/app/stories/[storyId]/settings-actions.test.ts src/lib/engine/premise.test.ts src/lib/engine/stories.test.ts src/lib/ai/performance-profiles` for Piece B:
```
 Test Files  4 passed (4)
      Tests  135 passed (135)
EXIT=0
```
- `cast-voices*.ts`, `performance-profiles.ts` and `settings-actions.test.ts` show **no typecheck errors**: the whole-project `tsc --noEmit` is clean.
- The deliberately failing fast-free test from Piece B **now passes** because of the other builder's in-progress edit (finding 12).
- I did not lint those files; that was not in scope.

## Not done
- No browser walk-through. Findings 1, 2 and 5 come from code reading, not observation; finding 1 traces through both apps' source.
- No full `npx vitest run` and no build, per the rules.
