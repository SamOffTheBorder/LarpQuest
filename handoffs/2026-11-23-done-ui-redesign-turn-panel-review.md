# Review: turn panel redesign (task 3.1) and Voice Lab render button default

**Reviewer:** Claude Opus (different model from the builder, Claude Sonnet)  **Date:** 2026-11-23
**Inputs:** `handoffs/2026-11-23-builder-ui-redesign-turn-panel.md`, `handoffs/2026-11-23-done-ui-redesign-turn-panel.md`, `handoffs/2026-11-23-done-voice-lab-render-button-default.md`, `openspec/changes/ui-redesign/design.md` D3 and its spec, `turn-panel.tsx` against HEAD, `submission-form.tsx`, `src/lib/engine/turns.ts`, `chapters.ts`, `chapter-card.tsx`, `voice-lab-render.ts` and its test, `voice-lab-render-controls.tsx`, `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx`.
I changed only this note: no code, no database, no git writes, no build, and no processes started or killed.

## Verdicts

| Piece | Verdict | Why |
|---|---|---|
| A: turn panel | **APPROVE, with fix-now follow-ups** | No logic changed, rule 4 holds, and every status has a view. The follow-ups (A1 to A4) only touch presentation and can go in a small follow-up job. None of them blocks the owner's play. |
| B: Render button default and paste | **REQUEST CHANGES** | The new `manual` default shows the Render button to every role. The button is passed the raw prose, GM notes included, for every viewer (B1). The pasted chapter in embedded mode can also be overwritten when the frame remounts (B2). |

## Findings, ranked

### B1. Fix-now. GM-only notes reach non-GM clients through the Render button (`chapter-card.tsx:83-88`)
- `<VoiceLabRenderButton prose={chapter.prose} …/>` has no role gate. Compare `ChapterProse showGmNotes={isGM}` (line 97) and `ChapterEditPanel` (lines 102-109, inside `isGM &&`).
- `chapter.prose` is the raw row: `chapters.ts:47` maps `prose: row.prose`, and `listChapters` filters only hidden and archived chapters (lines 141-158). It still contains the `**GM note …:**` paragraphs that `ChapterProse` strips at render time.
- A prop passed to a client component is serialized into the RSC payload whether or not the component renders. That means every player and spectator page already carries the unstripped prose. This was true before this job, so the leak is older than it.
- The new default makes it visible. Players now see the button. A click syncs the roster through `/api/stories/{id}/voice-lab/snapshot`, which needs owner or GM (`route.ts:14`, `requireRole(['owner','gm'])`), so the click fails for players. If that sync fails open, or is reordered later, the unstripped markdown would be POSTed to the player's localhost:8000.
- Hidden chapters are not exposed; only the in-prose GM notes are.
- **Fix:** wrap lines 83-88 in `{isGM && (…)}`. That one change both hides the button and stops sending the prose to non-GMs.
- **Was it visible to all roles before?** Not by default. The old default `off` rendered null, so a player saw it only after choosing `manual` in their own browser. The prop serialization happened either way.
- The B builder flagged the missing gate but left it alone (`chapter-card.tsx` was read-only to them). Give it to whoever owns `chapter-card.tsx` (the step 2 owner).

### B2. Fix-now. A pasted chapter in embedded mode is overwritten when the frame remounts (`ChapterPlayer.tsx:1522-1562`, `303-307`, `1444`)
- The paste box now shows in embedded mode for `empty` and `error` (line 2448). Pasted `raw` and `segments` are persisted per story under `storageKey(storyId)` (line 269, `${LS_KEY}:${storyId}`; written at lines 694-706). Per-story persistence is correct.
- The refresh path (lines 1481-1513) respects a paste: it offers a newer render through `pendingChapter` and the "Load it" button, and never forces one.
- **The mount load does not respect a paste.** On every mount with a `storyId`, the effect at line 1522 sets `loading` and, if the latest render has completed, calls `applyChapter` (line 1544). That function overwrites `raw` and `segments` unconditionally (lines 1461-1462), and the persist effect then saves over the user's paste.
- The paste origin is also lost on mount: `segmentsSource` (line 1444) is a ref that is not persisted, so it is null after a reload.
- **Repro:** the latest render is `failed` or missing, the user pastes and parses a chapter, then the user reloads the page, or a render completes before the next mount. The pasted chapter is replaced.
- While `loading` or `waiting`, the paste box is hidden too, so an unparsed draft can't be reached until the load ends, by which point it has been overwritten.
- **Fix:** persist `segmentsSource` (or a `source: 'paste'` flag) with the rest of the state. In the mount load, when the restored state is a paste, route a completed render through `setPendingChapter` instead of `applyChapter`, the same rule the refresh path already follows.
- This is new exposure: before this change, embedded mode had no paste box.

### A1. Fix-now. While generating, the player cannot see what they submitted, and the "nothing lost" line overstates (`turn-panel.tsx:339-365`)
- The write forms unmount the moment Lock and generate is clicked, because `panelState` becomes `waiting` while `isStreaming` (lines 245-251). The waiting state shows only a count: "N submissions saved" (lines 362-365).
- Before, the clicker's own forms stayed visible during their stream, because the `turn.status` prop stays `open` until `router.refresh()` runs at stream end.
- **Unsaved text:** `SubmissionForm` uses an uncontrolled `<Textarea defaultValue>` and does not persist drafts. Text typed but not yet submitted is lost as soon as the forms unmount, which now happens at the click rather than at stream end.
- Unsaved text was never included in generation in either version, so the outcome is the same. But it now disappears at once, and the copy at lines 363-364 says "Nothing you wrote is lost". That line is only true of saved submissions.
- **Fix (presentation only):** in the waiting state, render a read-only list of the viewer's saved submissions: the GM sees all, a player sees `mine`, using the same lists the failed view already builds. Reword line 363-364 to "Your saved submissions are kept if generation fails."
- **Owner-decision (separate):** a dirty-draft guard on Lock and generate (warn or block while a form has unsaved text), or drafts kept in localStorage. The trap is older than this job, but it matters because the owner types long actions.

### A2. Fix-now (small) or owner-decision. Recover is still unreachable for a stuck `validating` turn (`turn-panel.tsx:252`)
- This is not a regression. Before the change, `validating` rendered no state body at all, so Recover was never offered for it. Now it shows the waiting notice without Recover, which the builder disclosed.
- The engine already supports recovering it: `recoverStaleGeneration` (`turns.ts` around lines 309-366) accepts `generating` and `validating` behind the `updated_at` timeout, and sets the turn to `failed`.
- A turn stuck in `validating` therefore has no UI path out, before or after this change.
- **Fix:** `canRecover = !isStreaming && (turn.status === 'locked' || turn.status === 'generating' || turn.status === 'validating')`. It is still GM-only (line 366), and the server keeps its timeout guard.
- Mark it owner-decision if the Manager counts this as a new control rather than a fix.

### A3. Fix-now (minor). State changes are not announced (`turn-panel.tsx:259`, `229`, `386-393`, `453`)
- Every textarea has a label (`submission-form.tsx`, `<label htmlFor={content-…}>`).
- `GenerationProgress` is the only live region (aria-live polite, role=progressbar).
- The state hint at line 259 is a plain `<p>`, so a screen-reader user hears nothing on writing → waiting → failed.
- The failed box (lines 389-393) and both error lines (lines 229 and 453) have no `role="alert"`. That was the same before, but this redesign is the place to add it.
- **Fix:** `role="status"` (or `aria-live="polite"`) on the hint at line 259, and `role="alert"` on the failure box and the error `<p>`s.

### A4. Owner-decision. Label reads "<Character> · you", not "<Character> · <player>" (`turn-panel.tsx:302`)
- This is an acceptable, disclosed deviation: page.tsx passes no member-name map, and page.tsx is outside the builder's scope.
- The badge repeats the character name that is already in the h3 next to it, so it adds only "you".
- The failed view's character forms carry no badge. When the GM edits another player's character there, it reads "this character" (that part is older than this job).
- The right fix is a `userId → display name` prop from `page.tsx`, which the builder raised as an open question. Until then, consider showing just a "You" badge to avoid the repetition.

### A5. Nit. Dead branch (`turn-panel.tsx:333`)
`{isStreaming ? 'Generating…' : 'Lock and generate'}` sits inside `panelState === 'writing'`, which is never true while streaming, so the `'Generating…'` branch can't render. It is harmless, but it can go in the follow-up.

## Piece A checks, answered
1. **No logic changed.** I traced every handler against HEAD and found them unchanged: `runAction`/`openTurnAction`, `runGeneration` (SSE parse, the `lock`/`retry` modes, the Voice Lab auto hook gated on `isGM && getVoiceLabRenderMode()==='auto'`), `applyRecommendedFallback`, `recoverStaleGenerationAction`, `DeleteFailedTurnButton`, the presence hooks and the ETA helpers. Props and state are unchanged. The `dicePanel` prop shows in the HEAD diff, but it came from the earlier dice job, not this one. Only the conditions that pick the body changed.
2. **Rule 4 holds.** The failed view (from line 386) shows the editable `SubmissionForm`s (GM sees all, sorted; a player sees `mine`). Retry calls `runGeneration(turn.id, 'retry')` (line 447), which reuses the stored submissions. Nothing clears or hides a saved submission.
3. **The three behaviour changes:**
   - (a) A partial regression in visibility, covered by A1.
   - (b) Not a regression, covered by A2.
   - (c) An acceptable deviation, covered by A4.
4. **Every status has a view.** `open` → writing; `failed` → failed; `locked`, `generating` and `validating` → waiting; `published` is excluded by `getLiveTurn`, and would fall to waiting anyway. A null turn has its own cards. No path renders an empty body.
5. **Accessibility.** Labels pass. Announcements are only partial, covered by A3.

## Piece B checks, answered
1. **Default and stored value.** The default is `manual` (`DEFAULT_VOICE_LAB_RENDER_MODE`). A stored `off` or `auto` is respected, and an unknown value or blocked storage gives `manual`. There is no hydration mismatch: the server render, with no `window`, and the first client render both use `manual`, and the effect then syncs from storage. The only side effect is a brief flash of the button for users who stored `off`.
2. **No role gate.** See B1. The recommendation is to gate on `isGM` (fix-now).
3. **Paste box.** It shows only for `empty` and `error` in embedded mode (line 2448), plus the original standalone case. A later render arriving through the refresh path is offered, not forced. On remount the auto-load overwrites the paste, covered by B2. The draft is saved per story in localStorage (lines 269 and 694-706).
4. **Failure message.** It is visible. The status span in `voice-lab-render-controls.tsx` is now `role="status" aria-live="polite" text-foreground break-words w-full`. In the embedded player, `parseErr` renders as `<p className="err">` (line 2444), with the hints at lines 2437-2441.

## Check output (real)

From `apps/web`: `npx vitest run src/lib/voice-lab-render.test.ts "src/app/stories/[storyId]/turn-panel-progress.test.ts"`
```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  2 passed (2)
      Tests  7 passed (7)
   Start at  21:22:53
   Duration  633ms (transform 138ms, setup 0ms, import 420ms, tests 20ms, environment 0ms)

EXIT=0
```

From `apps/web`: `npm run typecheck`
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT=0
```

From `experiments/voice-lab/web`: `npx tsc -b`
```
EXIT=0   (no output)
```

**Not run:** the full vitest suite (the brief asked only for the targeted files), `npm run build` (forbidden), and any browser walk-through, so no layout was checked visually.

## Suggested follow-up handoffs
1. **Owner of `chapter-card.tsx`:** B1. One line, `{isGM && …}` around the Render button.
2. **Voice Lab builder:** B2. Persist the paste origin, and make the mount load offer a render rather than force it over a restored paste.
3. **Turn-panel builder:** A1 (read-only saved submissions in waiting, plus the copy fix), A3 (live regions), A5 (dead branch), and A2 if the Manager treats it as fix-now.
4. **Owner:** A1's dirty-draft guard, A2 if it is not fix-now, and A4's member-name prop from page.tsx.
