# Builder handoff: agy image bridge uses reference images (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-agy-reference-images.md

## Why

The owner renders with `agy/gemini-3.8-flash-medium`. `apps/web/scripts/agy-image-bridge.mjs` validates reference images and then drops them (line 227: "agy -p has no image input"). So even once characters have reference pictures, this route ignores them and draws from text alone.

## Read first

- `apps/web/scripts/agy-image-bridge.mjs`, `agy-image-bridge.d.mts`, `apps/web/src/lib/ai/agy-image-bridge.test.ts`
- `apps/web/src/lib/ai/media-gateway.ts` (how references are sent)
- How `runJob` sets up its working folder for the agy CLI

## Scope

1. agy is an agent that can open files in its working folder. Write each validated reference image into the job's own temp folder (fixed safe names such as `ref-1.png`, never the character name as a path), and add a short instruction to the prompt naming each file and the character it shows, telling it to match their face, hair, build and outfit from those files. Clean the files up with the job folder.
2. If you find in the agy docs or CLI help (`agy --help`, read-only; do not run a generation) a real image-input flag, prefer it and say so.
3. Update the limitation comment and the `.d.mts` types. Tests: files written with safe names and removed after; prompt lists each file once; no images means the request is unchanged; bad image still rejected.

## Out of scope

Everything outside the bridge files and its test. Don't touch `media-gateway.ts` unless the request shape must change; if so, say why.

## Rules

No real model calls or generations, no build, database or supabase commands, no `.env*` reads, no git, no new dependency, don't restart the running bridge (the owner restarts it). Never open campaign folders.

## Acceptance checks

From `apps/web`: `npm run typecheck` and `npm test`, real tails in the done note. Say plainly that whether agy actually looks at the files is untested until the owner tries a render.

## If blocked

Write the done note saying what blocked you, then stop.
