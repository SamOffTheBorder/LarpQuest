# Handoff: review dice Phase C job C3 (the Gatekeeper asks for checks)

**From:** Manager  **To:** Reviewer (a different model than the author, Codex Terra)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 4.1, second half, review 1

## Goal
`gatekeeper.ts` rules on every player action in every story. This job changed about 260 lines of it so that, when the caller hands it a check catalog, the model's answer may carry a dice check request. Decide two things: that every call without a catalog (every story today) behaves exactly as before, in prompt text, ruling identity, schema, saved row and result; and that the check-enabled path does what its brief decided, including on failure. Read only: you write one review note and leave every other file as you found it.

## Read first
- `handoffs/2026-11-22-builder-dice-phase-c3-gatekeeper-adapters.md` (nine binding decisions), `handoffs/2026-11-23-builder-dice-phase-c3-round2.md`, and the done note `handoffs/2026-11-22-done-dice-phase-c3-gatekeeper-adapters.md` (both rounds)
- `apps/web/src/lib/engine/gatekeeper.ts` and `gatekeeper.test.ts` (and a second test file beside it if round 2 added one); the version before: `git show HEAD:apps/web/src/lib/engine/gatekeeper.ts` and `git diff -- apps/web/src/lib/engine/gatekeeper.ts` (HEAD predates some earlier accepted work on this file, such as saved rulings and batching: the diff is larger than this job; the brief's decisions tell you what this job was allowed to change)
- `apps/web/src/lib/ai/gatekeeper-schema.ts`, `gatekeeper-batch-schema.ts` (accepted in job C1: check only that this job did not change their behaviour; `git diff --stat` shows `gatekeeper-schema.ts` differs from HEAD because C1 is uncommitted), `apps/web/src/lib/ai/gateway.ts` (`callStructured`), `apps/web/src/lib/ai/untrusted.ts`
- `supabase/migrations/20261123000013_gatekeeper_rulings.sql` (`record_gatekeeper_ruling`: what it returns, what it copies into `proposals`)
- Every caller of `evaluateProposal`, `evaluateProposals`, `gatekeeperPromptParts`, `buildGatekeeperPrompt`, `gatekeeperBatchPromptParts` and every reader of `ProposalRuling` under `apps/web/src` and `apps/web/scripts`
- `CLAUDE.md` constraints 1, 6, 7, 8

## Questions to answer
1. **Unchanged without a catalog.** For `checks` absent and for `checks` with empty keys: are the prompt parts, the rendered per-action prompt, the batch prompt, the input hash and the schema passed to `callStructured` identical to the previous behaviour? The builder pinned one hash literal captured from the code before its change: recompute it independently (a throwaway script outside the repository against `git stash`-free means: for example reimplement the old three-line hash from the old `gatekeeperPromptParts` text you read, or run the pinned test and read how the fixture is built) and say whether the pin is real or self-referential. Is the batch path for a chunk with no check-enabled action still using `gatekeeperBatchSchema(ids)`?
2. **Identity.** Does the catalog (keys, tiers, guidance) enter the hashed parts for a check-enabled action, so a changed catalog is a new ruling identity, and is the per-action hash the same whether the action is ruled alone or in a batch (as it was before)? Can two different catalogs collide (ordering of keys, a separator inside guidance)?
3. **Schema choice.** Per action and batch, per decision 3: each action validated against its own keys; an action that is not check enabled in a mixed batch can never carry a check; a saved row is parsed with the schema of the catalog in force now: what happens to a saved ruling whose check key is no longer in the catalog (it cannot be found by hash, since the catalog is in the hash: confirm), and to a saved ruling read back with the plain schema?
4. **Result fields.** `rulingId`, `revision`, `inputHash`, `source`, `mode` come from the winning row returned by the RPC, for model, saved, suppressed and fallback rulings alike; `check` is null on `reject`, on suppression, on fallback and whenever not check enabled; `checkUnavailable` is true only for a fallback on a check-enabled action. Any path where these come from the local candidate instead of the winner? Do existing callers compile and behave the same (they ignore the new fields)?
5. **Failure rules.** Batch invalid after the gateway's retry falls to per-action calls with each action's own schema and mode `per_action_fallback`; a transport, budget or auth error never becomes a fallback verdict; all siblings settle before an error is rethrown; the single-action path keeps its one retry. Count the model calls and usage rows in the worst case for a chunk of three check-enabled actions and compare with the same chunk before this job.
6. **What is stored and who can read it.** The saved verdict JSON holds the three check fields. The builder reports the RPC copies reasoning, limits, alternative and cost (not the check fields) into the member-readable `proposals` row when the context is not private. Confirm from the SQL. With the new instruction paragraph, could the model's reasoning text now name the check or the difficulty, and so reach members before a roll that may be hidden? Mark this owner-decision or fix-now for a later job (design amendment 8), with the exact text path.
7. **Prompt safety.** The catalog section is trusted text built from data: could a check key, a tier name or the guidance string (which the caller will take from a universe's configuration, written by a story owner) carry text that reads as an instruction or breaks a fence? Should any of it be fenced as untrusted? Say what the code does and what you recommend.
8. **Constraint 1.** No literal check key, tier, stat or model name and no branch on a resolution model, genre or story setting in `gatekeeper.ts` (run your own search).
9. **Tests.** Round 2 claims each new test was shown failing against a temporary break and that the file hash after the last revert equals the hash before the first break: check the recorded hashes against the current file. Then name the test that fails if: the plain schema were used for a check-enabled action; the batch validated against the union of catalogs; a fallback returned `checkUnavailable` false; a `reject` yielded a check; the catalog were left out of the hash; a transport error were turned into a fallback. Name any that would not. Run the Gatekeeper tests and the full suite.
10. Anything outside the brief's scope touched? (`turns.ts`, `dice*.ts`, `gateway.ts`, the schema factories and task 4.1's checkbox must be untouched by this job.)

## Scope
- **Do:** read; read-only git; from `apps/web`: `npx vitest run src/lib/engine/gatekeeper.test.ts --configLoader native --pool threads`, the full suite `npm test -- --configLoader native --pool threads`, `npm run typecheck`. Throwaway probe scripts outside the repository are fine. Write only the review note.
- **Do not:** leave any source, test, spec or task file changed; run database commands, builds, a dev server, model or network calls, git commands that change anything (no stash, no checkout). Other agents are editing `context.ts` and docs.

## Return format
Write `handoffs/2026-11-23-done-dice-phase-c3-gatekeeper-adapters-review.md`: ranked findings with file and line and a root cause, each marked fix-now or owner-decision; the worst-case call count table; real check output; what was run versus read; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
