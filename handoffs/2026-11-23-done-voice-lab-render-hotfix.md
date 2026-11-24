# Done: Voice Lab render hotfix (Builder)

## Fault 1 root cause
The snapshot route called `voiceCastRepo.listCastEntityIds`, which queries `voice_cast`. The table is not migrated, so the query threw, the route's catch returned 404, `syncVoiceLabStory` threw ("Unable to read the authorized story roster"), and `startVoiceLabRender` (which syncs first) failed.

## Fault 1 fix (interim, voice-lab-revamp 1.4 removes it)
- `src/lib/voice-lab/cast.ts` (appended): `VoiceCastQueryError` (keeps the DB code), `isMissingCastTableError` (only 42P01 or PGRST205), `resolveSnapshotCast(load)` (missing table or empty cast -> null; other errors rethrown), `buildSnapshotCharactersWithFallback` (null -> all active characters, old behaviour with no limit; non-empty cast filters).
- `src/lib/voice-lab/cast-repo.ts`: list error now throws `VoiceCastQueryError` with `error.code`.
- `src/app/api/stories/[storyId]/voice-lab/snapshot/route.ts`: uses the two helpers. Auth and role checks unchanged; the catch is unchanged, so non-missing-table errors still 404.
- `src/lib/voice-lab/cast-fallback.test.ts`: missing table (both codes), empty, non-empty, other errors (42501, plain Error), and the fallback filter.
- Note: `cast-voices-handler.ts` still calls `listCastEntityIds` directly (the cast-voices route is not part of render and was out of scope); it will throw until the migration is applied.

## Render click trace
"Render with Voice Lab" -> `startVoiceLabRender(chapterId, markdown, storyId, label)` in `lib/voice-lab-render.ts` -> `syncVoiceLabStory` -> GET snapshot route (the only cast dependency; fixed) -> POST sidecar `/storyforge/stories/<id>/sync` -> POST `/storyforge-render`. `voice-lab-render-controls.tsx` and the rest of `voice-lab-render.ts` do not touch the cast or `voice_cast`. No second dependency found. (I did not read the controls file line by line beyond grepping for cast references; grep of `voice_cast|voiceCastRepo|listCastEntityIds` shows only the snapshot route, cast-voices route/handler and cast-actions.)

## Fault 2 root cause
The workspace (iframe) was rendered by the voice-lab page, so it unmounted on every section change.

## Fault 2 fix
- New `src/app/stories/[storyId]/voice-lab/voice-lab-host.tsx` (client): renders nothing until the pathname first matches `/stories/<id>/voice-lab`; then stays mounted, wrapped in a `div` with `hidden` and `inert` when on another section. No display class on that element, so `hidden` works.
- `layout.tsx`: import plus one line, `{(role === 'owner' || role === 'gm') && <VoiceLabHost key={storyId} .../>}` after `{children}`. Role is the layout's server-side role; `key={storyId}` gives a fresh workspace per story. Nothing else restructured.
- `voice-lab/page.tsx`: keeps `requireRole` and the not-found handling; renders `<div data-voice-lab-slot />` instead of a workspace.
- `voice-lab/workspace.tsx`: added optional `active` prop (default true). The focus re-sync listener is attached only while active; full screen is forced off while inactive. The ready/refresh messages, once-per-load gate, in-flight guard, 8 s timer and origin/source/story checks are untouched. The look is unchanged except the `main` wrapper moved from the page to the host with the same classes.

## Checks (from apps/web)
```
npx vitest run src/lib/voice-lab src/lib/voice-lab-messages.test.ts
 Test Files  5 passed (5)
      Tests  40 passed (40)
npm run typecheck
> tsc --noEmit
(no errors)
```

## Not verified / skipped
- No browser test: hidden/inert behaviour, the iframe staying loaded, and the actual render against the dev server are untested.
- Lint not run; the existing set-state-in-effect errors in workspace.tsx from the round-3 review remain. The host uses setState during render for its one-way "opened" flag (allowed pattern).
- Migration not applied; the cast screen and removal of the fallback are task 1.4.
- The Voice page's old width wrapper now lives in the host, so the voice section renders after (below) an empty slot div; visually no gap expected.
