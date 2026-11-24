# Handoff: review the bake-off and recovery docs (task 6.2)

**From:** Manager  **To:** Reviewer (Codex on `gpt-6.1-sol`; a different model than the author, Codex on `gpt-6.1-terra`)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` task 6.2, review 1

## Goal
Decide whether an operator can safely run the bake-off, and understand how moderation and Gatekeeper results are recorded and recovered, from these pages alone, and whether every statement in them is true of the code in the tree. A wrong command or a wrong statement about spending is the worst kind of error here.

## Read first
- `handoffs/2026-11-22-builder-model-tiers-6-2-bakeoff-docs.md` (the brief) and `handoffs/2026-11-22-done-model-tiers-6-2-bakeoff-docs.md`
- The docs: `docs/docs/architecture/model-bakeoff.md` (new), the added parts of `docs/docs/architecture/validation-gatekeeping.md`, the changed lines of `docs/docs/architecture/media-generation.md`, the sidebar entry
- Sources of truth: `apps/web/scripts/model-bakeoff.ts` and its test, `apps/web/scripts/bakeoff/` (README, fixtures, candidates, `prices.snapshot.json`); `openspec/changes/model-tiers-and-pass-consolidation/design.md` D2, D3a, D7, D8 and both Manager amendment sections; migrations `supabase/migrations/20261123000010` to `…013`; `apps/web/src/lib/engine/turns.ts`, `gatekeeper.ts`, `apps/web/src/lib/moderation/moderate.ts`; the worker routes under `apps/web/src/app/api/worker/`, `apps/web/src/lib/worker/auth.ts`, `.github/workflows/workers.yml`, `apps/web/vercel.json`; `apps/web/src/lib/engine/image-prompts.ts`, `image-context.ts`

## Questions to answer
1. **Bake-off commands.** Every command, flag, default, file path and output location in the page against the script's real argument parsing and file writes. Is there any command in the page that would make a paid request without the spend confirmation and the dollar ceiling? Does the page say correctly what the dry estimate does and whether it touches the network? Unknown or dynamic prices, the handling of a candidate over its bound, what is never overwritten.
2. **Refused candidates.** A change landed while this page was being written: a candidate whose model is refused for its role (an experimental model listed outside the judge tier) is now recorded as skipped with a safe reason before any attempt, sends nothing and spends nothing, and the other candidates run. Does the page describe what the code does now? List the exact sentences to change if not.
3. **What a run proves.** Does the page claim anything the script does not measure (model identity, policy fitness, quality) or imply that a run changes a default?
4. **Moderation.** What is recorded before narration and over exactly which fields (design amendment 1 of the build section: content, proposals and take-as-fact, not entity or user); moderator error, block and flag behaviour; recovery of a stuck turn and who may do it; an edit on a failed turn clearing the result. Each statement against `turns.ts`, `moderate.ts` and migrations 010 to 012.
5. **Gatekeeper.** How a ruling is identified and reused; the batch switch name and values, the batch size, single-action behaviour, the fallback after two invalid batches, other errors failing retryably with no fallback spend; no captured mode per turn; the revert path. Against `gatekeeper.ts`, migration 013 and the amendments.
6. **Workers.** Which routes exist, what calls them, how often, how they authenticate, and the statement that play never waits on them: true for every path described?
7. **Media page.** Is the corrected role right, and are the privacy and payer statements true of the code? Anything else on that page now wrong that the builder left?
8. **Mechanics.** Links root-relative without `/docs`, no brace outside a code span, sidebar correct; the deferred digest mentioned once and not documented as built.
9. Is task 6.2 accurately ticked?

## Scope
- **Do:** read; from `docs` run `npm run build`. You may run the bake-off script's dry estimate only if you have confirmed by reading that it makes no network request and needs no secret; otherwise do not run it. Write only the review note under `handoffs/`.
- **Do not:** edit any source, doc, spec or test; run database commands, the web app build, a dev server, any command that contacts a model provider, git commands that change anything; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-model-tiers-6-2-bakeoff-docs-review.md`: ranked findings with the doc line and the code location, a root cause, each marked fix-now or owner-decision; real check output; what was run versus read; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
