# Handoff: image prompts use only member-visible material (image group 1)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `image-generation-expansion` tasks 1.1 and 1.2; closes finding F2 of the GM-only review

## Goal
Nothing a player cannot read reaches an image prompt. Today the image prompt writer receives raw chapter prose, GM notes included, and whole entity records, and its output is stored where members can read it and is sent to an outside image provider. This job closes that with a single projection and tests. It adds no new image feature.

## Read first
- `handoffs/2026-11-22-done-gm-only-rule-visibility-review.md`, finding F2 (evidence with file and line) and its probe `handoffs/logs/2026-11-22-gm-visibility-review-probes.cjs`
- `openspec/changes/image-generation-expansion/`: `proposal.md`, `design.md` section D1 and the section "Manager review of revision 2" (it wins where it disagrees), `specs/image-prompts/spec.md` requirement "Image prompts are genre-agnostic", tasks 1.1 and 1.2
- `apps/web/src/lib/engine/image-prompts.ts` (about lines 94, 140, 177 to 204), `chapter-illustration.ts` (about lines 133, 210 to 217), `apps/web/src/lib/ai/media-gateway.ts` (about line 156), `apps/web/src/lib/markdown/gm-notes.ts`, `apps/web/src/lib/engine/context.ts` (about line 222, how the narrator context strips GM notes)
- How members see entities today: the entity pages and actions under `apps/web/src/app/stories/[storyId]/entities/` and whatever field filter they apply for a player. The projection must show the image writer no more than a player sees there.
- `CLAUDE.md` constraints 1, 6, 7 and 8

## Scope
- **Do:**
  1. Task 1.1: `apps/web/src/lib/engine/image-context.ts` (new) is the only place that builds input for an image text call or a render prompt. It strips GM notes from prose with the existing reader, includes only entities the chapter touched and that belong to the same story, and only the fields a player may see. If the schema gives no reliable way to tell that a field is member-visible, the field is left out. An empty touched-entity list means prose only, never every entity. Route the existing `generatePrompts` path and any queued prompt processing through it.
  2. Task 1.2: the prompt-writing call declares a text role (`summarizer`) and the render call declares `illustrator`; both resolve through the role resolver, carry the story owner's real user id as payer, and write a `usage_log` row for every attempt including billed failures. Remove any path where a null user skips the spend check. Do not edit `apps/web/src/lib/ai/roles.ts` (another job is editing it): use the role names that exist.
  3. A bug the tier review found in unchanged code, `media-gateway.ts` about line 156: when a billed image response carries a remote URL in place of inline data, the function throws a plain `Error` before any usage row is written. Record the usage row first and throw the existing typed media error. Test it.
  4. Report, do not fix: what already-stored `chapters.image_prompts` and `chapter_images.prompt` rows might contain. Do not rewrite or delete stored rows; say in the done note how the Manager could list affected rows.
- **Do not touch:** queue tables, migrations, worker routes, reference images, caps, gallery (image groups 2 to 5); `turns.ts`, `validator.ts`, `gatekeeper.ts`, `stories.ts`; `roles.ts` and tier files; dice, creator, Cloudflare and bake-off files; `package.json`, the lockfile, campaign folders, `.env*`. Other jobs have uncommitted work in the tree: do not revert anything you did not write.
- No model or image calls (mock them), no network, no database commands, no commits, no `npm run build`.

## Acceptance checks
- [ ] `npm test -- --configLoader native --pool threads` and `npm run typecheck` from `apps/web` pass (paste totals).
- [ ] A test that fails on the current code: prose with a recognised GM note paragraph and an entity with a hidden field; the intercepted text-call input and the stored and rendered prompts contain neither sentinel.
- [ ] Tests for the spec scenarios "No GM-only content in image prompt", "Empty touched ids" and "Unknown visibility", plus an entity from another story being refused.
- [ ] Tests for declared roles, the owner as payer, a refused render when the owner is missing, and a usage row on a billed failure (including the remote-URL case).
- [ ] No conditional on genre, universe or media type; no hardcoded model string at a call site.
- [ ] Existing image tests still pass; if an expectation changed because the prompt input is now narrower, list each one and why.
- [ ] `npx openspec validate image-generation-expansion` exits 0; tasks 1.1 and 1.2 checked off only if complete.

## Return format
Write `handoffs/2026-11-22-done-image-privacy-group1.md` from `~/.agents/templates/done-note.md`: root cause, what the projection includes and excludes and how field visibility is decided, test names per check, files changed, real check output, the stored-rows report, and anything in the spec you could not implement as written.

## If blocked
If field visibility cannot be decided from what the schema records today, stop adding fields at the display name and the fields the entity page shows a player, say so, and write the question in the done note. Do not invent a visibility convention.

## Gate
None for the build. Real image renders need the owner's approval per run.
