# Reviewer handoff: image consistency (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-image-consistency-review.md

## Read first

- Brief: `handoffs/2026-11-25-builder-image-consistency.md`; Builder's done note: `handoffs/2026-11-25-done-image-consistency.md`
- Changed (under `apps/web/src`): `lib/engine/image-style.ts` (new, +test), `image-prompts.ts` (+test), `chapter-illustration.ts` (+test), `stories.ts`, `turns.test.ts`; `app/stories/[storyId]/illustration-actions.ts` (+test), `illustration-switch.tsx`, `chapter-images-data.ts` (+test), `settings/page.tsx`, `settings-actions.ts` (+test) and any other file the done note lists

## Questions

1. Does each brief item and F1-F4 do what it says? Is the style stored, validated (Zod, 1-300 chars, trimmed) and applied once per prompt with no genre/universe/media branch (project rule 1)?
2. Stale-row handling: no deletes, retry exactly once on the auto path, marker in `error` safe (can user or model text forge it?), no infinite loop, publication never blocked (rule 2), usage_log on every model call (rule 8).
3. Race: can manual generate and the auto batch still both run (check the "already generating" guard for a time-of-check gap)?
4. Is style input owner/GM-only server-side? Any injection risk from style text into prompts beyond what the owner intends?
5. Summarizer prompt changes: names by exact entity-list name; no GM-private or hidden-chapter text reaches prompts.
6. Builder's open questions (prefix wording, retry marker in `error`, manual always starts fresh): your recommendation on each.
7. Do the new tests fail without their code?

## Rules

Read-only review: write only your done note. No git, build, database or supabase commands, no `.env*` reads, never open campaign folders, no real model calls. Other Builders are editing the agy bridge, the import script and entity page, and (soon) dice files; failures there are not this change. Run `npm run typecheck` and `npm test` from `apps/web`; paste real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), ranked findings with file and line, each fix-now or owner-decision.
