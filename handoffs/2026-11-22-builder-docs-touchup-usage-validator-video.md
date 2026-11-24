# Handoff: docs touch-up after three accepted changes (usage recording, compact validator, parked video)

**From:** Manager  **To:** Builder  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** follow-up to `model-tiers-and-pass-consolidation` task 6.1 (accepted); no task tick

## Goal
Three pages describe the code as it was at 8:18 PM. Since then three things were accepted and one cross-page mismatch is still open. Bring the pages in line with the code as it is now, changing only the passages affected. Every corrected statement is checked against the code, with file and line in the done note.

## What changed (read the close entries in `handoffs/history/done-notes-log.md`, the last four "Manager close" entries of 2026-11-22, and the review notes they name)
1. **Usage recording on failure paths.** Embedding, narration and the structured call's provider failure now record one row per attempt on every path after a request was sent (transport rejection, non-2xx, undecodable or non-object body, midstream error), with the usage the provider reported when it can be read and zero otherwise; reported numbers are sanitised (finite and zero or more, else zero); a failed attempt's recording can never replace or delay the call's own error (bounded wait of 2 seconds, then the write continues on its own). Limits that remain and must be stated plainly: a response without a cost still records zero (owner decision pending); the row write is best effort (an insert error is logged; after the 2 second bound a write can be cut off on a Worker-style runtime); no upper bound on reported values; usage is read only from the top-level `usage` field.
2. **Two calls that were not recorded are now recorded:** the baseline comparison page (now owner only) and the guided world pitch (recorded and budget-checked for the acting user, no story). A test fails if production code under `src` names the no-op recorder or guard outside three allowed files. The bake-off script keeps its own accounting.
3. **A third pass switch exists:** `passes.validator` (`standard` by default, `compact`), independent of the other two, kept by a profile apply and by a reset, set by a selector in the owner and GM model settings. Compact changes the validator's answer format (one answer per unique rule id with closed ids and a reason code; severity and suppression still decided by the rule engine; capability ids come from the story's entity schema, so a standalone story without a schema gets none). It does not change how many validator calls a turn makes. It is off by default; whether it helps a cheap model and whether providers accept it for stories with hundreds of entities are open bake-off questions. Nothing recommends turning it on.
4. **Video.** `docs/docs/reference/model-roles.md` says video generation is parked; `docs/docs/architecture/media-generation.md` (about lines 12, 16, 48 and 59) still presents it as an ordinary opt-in workflow. Establish from the code and from `openspec/changes/model-tiers-and-pass-consolidation/design.md` and `image-generation-expansion` what "parked" means today (what still runs if a story has video switched on, what is retained but not offered), then add a short notice near the top of `media-generation.md` and adjust only the sentences that would mislead, keeping the maintenance detail of how the video path works.

## Scope
- **Do:** `docs/docs/architecture/spend-caps.md`, `docs/docs/reference/model-roles.md` (usage statements near lines 101 and 126, the pass switches near lines 57 to 80), `docs/docs/architecture/turn-loop.md` only if a statement there is now false (the call-count table should need at most a note that the validator contract does not change counts), `docs/docs/architecture/media-generation.md`; the done note.
- **Do not touch:** any source, test, spec, task file or migration; other docs pages; `package.json`; any `.env*` file.
- Docs rules (`CLAUDE.md`): links are root-relative without `/docs`; a brace outside a code span or fenced block breaks the build; no custom heading ids; a bad internal link fails the build.
- Checks: from `docs`, `npm run build` (set `NO_UPDATE_NOTIFIER=1`). No web app build, no database commands, no network or model call, no git branch or commit steps.

## Acceptance checks
- [ ] No sentence remains that says an embedding or narration failure escapes without a usage row, that a fix is queued, or that there are two pass switches.
- [ ] Each corrected statement lists the code location it was checked against (file and line) in the done note.
- [ ] The remaining limits in point 1 are stated on the spend caps page.
- [ ] Docs build exit 0 (paste the last lines).

## Return format
Write `handoffs/2026-11-22-done-docs-touchup-usage-validator-video.md` from `~/.agents/templates/done-note.md`.

## If blocked
If the code contradicts something this brief says changed, the code wins: document what the code does and say so in the done note.

## Gate
None.
