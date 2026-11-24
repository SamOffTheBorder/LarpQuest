# Handoff: docs for the model bake-off and the moderation and Gatekeeper recovery paths (task 6.2)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` task 6.2

## Goal
Write the operator documentation for work that is built and reviewed but undocumented: how to run the model bake-off safely, and how moderation and Gatekeeper results are recorded, retried and recovered. Docs describe the code in the tree, not the original design where they differ. Docs only: no source changes.

## Read first
- `openspec/changes/model-tiers-and-pass-consolidation/design.md`: D2, D3a, D7, D8 and both Manager amendment sections at the end (where they differ from the earlier text, the amendments are what was built); task 6.2 in `tasks.md`
- Bake-off: `apps/web/scripts/model-bakeoff.ts`, its test, `apps/web/scripts/bakeoff/` (fixtures, `prices.snapshot.json`, candidates files); the done notes `handoffs/2026-11-22-done-model-bakeoff*.md`
- Moderation and Gatekeeper recovery: migrations `supabase/migrations/20261123000010` to `…013`, `apps/web/src/lib/engine/turns.ts` (moderation record, recovery of a stuck turn, block reopening the turn), `apps/web/src/lib/engine/gatekeeper.ts` (saved rulings, batch mode, fallback), the worker routes under `apps/web/src/app/api/worker/` and the schedule that calls them (`.github/workflows/`, `vercel.json` or equivalent: find it)
- `handoffs/history/done-notes-log.md`: the Manager close entries of 2026-11-22 for the bake-off script, moderation (group 7) and Gatekeeper (group 8 parts 1 and 2): what was accepted and the known limits
- Existing docs for style: `docs/docs/architecture/validation-gatekeeping.md`, `media-generation.md`, `spend-caps.md`, `rate-limiting.md`; `docs/sidebars.ts`; `CLAUDE.md` "Gotchas" (root-relative links without `/docs`, braces in prose inside code spans, no custom heading ids, a broken internal link fails the build)

## What to write
1. **`docs/docs/architecture/model-bakeoff.md` (new, added to the sidebar):** what the bake-off is for and what it does not prove; the candidate, fixture and price files and who edits them; the exact commands, including the dry estimate and the flags a paid run requires (the spend confirmation and the dollar ceiling), copied from the script's real argument parsing; what happens for a candidate with an unknown or dynamic price; what a run writes and where (manifest, per-attempt log, blind samples), that nothing is overwritten; how a person reads the blind samples and where the key is; which checks are automatic (parse rate, known answers, policy cases, latency, billed cost) and which are human; that it has never been run for real and that running it is the owner's decision each time. State plainly that no default model changes as a result of a run without a further owner decision. Another builder is, right now, changing how the script reports a candidate whose model is refused for its role: describe refusal handling only as far as the code in the tree shows when you read it, and list it under "Questions" if it is mid-change.
2. **Moderation and Gatekeeper recovery**, as a section in the page where it fits best (`validation-gatekeeping.md`, or a new page linked from it if it would overload that page; say which you chose and why): what is recorded before narration and for exactly which text; what happens on a moderator error, on a block and on a flag; how a stuck turn is recovered and by whom; that an edit on a failed turn clears the recorded result; how a Gatekeeper ruling is identified and reused on retry; the batch switch, its batch size and the fallback after two invalid batches; what the scheduled workers do, what calls them and how often, and that play never waits on them; how to turn the batch switch off again (the revert path).
3. **`docs/docs/architecture/media-generation.md`:** only if a statement there is now wrong because of the above or because of today's image-prompt privacy work (read the image close entry in the done-notes log); correct it and say what you changed. Do not expand its scope.
4. The chapter digest (tasks 9.1 to 9.5) is deferred and not built: mention it once as deferred, do not document it.
5. Where the code and the design disagree and no amendment explains it, do not pick one: list it under "Questions" in the done note.

## Scope
- **Do:** the docs files above, `docs/sidebars.ts`, tick task 6.2 when complete, the done note.
- **Do not touch:** any file under `apps/web`, `supabase`, `openspec` other than the task tick, `docs/docs/reference/model-roles.md` and `docs/docs/architecture/creator-mode-and-viewer-polls.md` (other jobs own them), `package.json`, `.env.local`, `.env.development.local`.
- Checks: from `docs`, `npm run build`. Check by hand that every internal link points at an existing page and that no brace appears outside a code span. No database commands, no registry access, no network, no paid call, no script run that contacts a provider (the script's dry estimate is allowed only if it makes no network request: read the code first; if unsure, do not run it), no git branch or commit steps.

## Acceptance checks
- [ ] Every command, flag, file path, number and limit in the new text is copied from the code or an amendment, with the source file listed per section in the done note.
- [ ] Docs build clean (paste the result line).
- [ ] The Questions list (may be empty).

## Return format
Write `handoffs/2026-11-22-done-model-tiers-6-2-bakeoff-docs.md` from `~/.agents/templates/done-note.md`.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None. Running the bake-off is an owner gate and is not part of this job.
