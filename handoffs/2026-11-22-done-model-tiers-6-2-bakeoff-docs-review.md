# Done note: model tiers 6.2 bake-off docs review

**By:** Codex, independent Reviewer (runtime model identifier not exposed)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-model-tiers-6-2-bakeoff-docs.md`

## Result
Done: independent documentation review completed; CHANGES NEEDED before accepting task 6.2.

## What was done
- Reviewed the three scoped architecture pages, sidebar and task tick against the runner, supporting evaluation files/tests, moderation and Gatekeeper implementations, migrations 010–013, worker routes/auth/schedules, media projection/payer code, design amendments and Manager close records.
- Ran the required docs build and the documented offline estimate after tracing its imports and control flow.
- Wrote only this review note. No source, documentation, task checkbox or project-log edits; the handoff's note-only write scope overrides the template's log-append instruction.

What this change does: It gives operators bake-off commands and explains moderation recovery and saved/batched Gatekeeper rulings. It also corrects the image prompt role and describes media privacy and payment.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Docs build, from `docs`: `npm run build` | pass | Exit 0; `[INFO] [en] Creating an optimized production build...` then `[SUCCESS] Generated static files in "build".` The update checker warning is reproduced below. |
| Documented offline estimate, from `apps/web` | pass | Exit 0; `Total known upper bound: $8.611782; 8 candidates skipped. Unknowns are excluded, never priced as zero.` Then `DRY RUN: both --confirm-spend and finite positive --max-usd are required; zero model requests.` |
| Offline safety and credential handling | pass, read | `model-bakeoff.ts:161` excludes catalog fetch with `--offline`; lines 224–225 return before credential lookup or directory creation. The two required CJS loaders read/transpile local modules and install boundary traps; neither loads environment files. No secret was needed or read. |
| Commands, flags, defaults and output paths | pass with documentation gap F1 | Both printed commands match the loader paths and parser. `--mode`, candidate/fixture/output paths, seed and artist flags match lines 61–83. Both valid spend flags, catalog success and plan fitting the ceiling precede model calls (224–229). Output root/new directory and exclusive writes match 231–237; usage JSONL appends only inside that fresh directory. |
| Refused experimental candidates | pass, read | Page line 13 matches planner lines 208–214 and loop line 253. The safe `ExperimentalModelRoleError` message becomes the skip reason; no jobs, model requests or cost are created for that candidate, and other candidates continue. The test at `model-bakeoff.test.ts:138` checks continued eligible writer execution and the manifest reason. No existing refusal sentence needs replacement. |
| Evaluation claims and defaults | pass, read | Page lines 7 and 35 correctly separate provider claims, fixture scoring and human quality judgment. Runner metrics/report and `bakeoff/contracts.ts` support the stated automatic checks. Nothing promotes a default. Manager close records say no paid run has occurred; this review made none. |
| Moderation and recovery | pass, read | Page 233–235 matches final intent hash in migration 012, claim/completion/generation fences in 010, owner/GM recovery in 011, `turns.ts:308–365,665–695,747–763`, and `moderate.ts`. Only content goes to the moderator along with rating; proposals and take-as-fact are additionally hashed. Parse exhaustion flags; other errors fail retryably; block reopens. Failed edits/additions without a live claim clear proof. Attribution detach does not. Recovery time is measured from the turn's `updated_at` for generation, and the moderation lease is five minutes. |
| Gatekeeper identity, batch/retry/revert | pass for added sections; see F2 for earlier contradictory wording | Page 207–228 matches `gatekeeper.ts` stable pre-fence hash, cache/repair, all-settled operations, size-eight chunks, exact-coverage schema and parse-only fallback; migration 013 commits ruling and public projection together. `turns.ts:1191–1208` reads the loaded mode once per generation. A singleton total pending set uses per-action; nine pending actions use two batches, including the final singleton batch. No captured per-turn mode or durable fallback switch is claimed. Revert retains saved rows. |
| Worker schedules/authentication/nonblocking behavior | pass with configuration gap F3 | Three GET/POST handlers exist. GitHub POSTs every 15 minutes/manual dispatch; Vercel GETs at 06:00/07:00/08:00 UTC. Auth accepts nonempty WORKER_SECRET or CRON_SECRET bearer tokens. Extraction/memory run after publication without a generation readiness barrier. Deadline sweeps lock/moderate due turns; the page appropriately limits the no-wait statement to queue work and separately identifies deadline behavior. |
| Media role/privacy/payer | mostly pass; see F4 | `image-prompts.ts:206` uses summarizer. Projection strips GM notes and excludes entity field data; same-story/touched filtering is real. Prompt, illustration and video calls use owner key/usage/budget (`image-prompts.ts:196–203`, `chapter-illustration.ts:196–210`, `generate-chapter-video.ts:80–106`). Two remaining descriptions are inaccurate. |
| Links, braces, sidebar and deferred digest | pass | New sidebar id resolves; new link is `/architecture/model-bakeoff`. Page links use root-relative architecture paths. Braces found in scoped pages are in fenced examples or inline code. Digest is mentioned once, at bake-off page line 37, as deferred/unbuilt. Docusaurus build succeeds with `onBrokenLinks: 'throw'`. |
| Task 6.2 tick | changes needed | `tasks.md:47` is checked, but acceptance is premature while F1–F4 remain. Reviewer did not change the tick. |

Exact offline command run:

```powershell
node --require ../../handoffs/logs/import-polish-typescript-loader.cjs --require ./scripts/bakeoff/shim.cjs scripts/model-bakeoff.ts --offline
```

## Failed or skipped
- No acceptance command failed. The docs build emitted `@docusaurus/core update check failed` and requested access to the local update config store at `C:\Users\blaze\.config`; static generation still exited 0. No permission/config changes were attempted.
- One read-only search used a literal wildcard path that ripgrep does not expand on Windows. Its actual output was `rg: supabase/migrations/2026112300001*.sql: IO error for operation on supabase/migrations/2026112300001*.sql: The filename, directory name, or volume label syntax is incorrect. (os error 123)`. Corrected by reading the explicit migration files with PowerShell; all four were inspected.
- Paid/live-catalog/provider checks, database commands, web tests/typecheck/build, dev servers and git mutations were skipped as directed. The evaluation test code was read, not executed. No real-provider identity, billing enforcement or quality claim was independently tested.
- No graph existed at `graphify-out/graph.json`; no graph generation or dependency installation was performed under this read-only review scope.

## Questions for the owner
- None needed for the documentation fixes. Paid invocation, its ceiling and any future default promotion remain separate owner decisions; none was requested or exercised here.

## Review
**Reviewer:** Codex, independent of the Builder author identified in the handoff as `gpt-6.1-terra`. The current runtime does not expose a model identifier, so this note does not claim a verified `gpt-6.1-sol` runtime.

### Must fix

1. **Explain what happens when the bill exceeds the bound** — **P2, fix-now** (`docs/docs/architecture/model-bakeoff.md:13,29`; code `apps/web/scripts/model-bakeoff.ts:187,211–212,267–305`; supporting test `apps/web/scripts/model-bakeoff.test.ts:361`).
   - **What this is:** The page explains admission and a dollar ceiling, but omits the bound violation and uncertain-billing behavior requested by the brief.
   - **Problem:** If the provider reports a bill above the reservation, or omits valid usage, the run marks billing uncertain and stops subsequent calls. That cannot undo the submitted charge. An operator reading this page alone is not told to inspect this state or that the local ceiling cannot guarantee the provider's actual bill. The existing warning is limited to artists.
   - **Root cause:** The page summarizes preflight checks but omits physical-attempt reconciliation.
   - **Fix:** Add that live token prices above an owner bound skip that candidate; a text per-attempt maximum below the computed reservation aborts planning. Each physical attempt reserves again; missing/invalid billing, an over-bound bill, routing mismatch or transport/incomplete uncertainty stops later requests and must be inspected in organizer usage/report artifacts. State that a local reservation cannot reverse or guarantee against a provider overcharge.
   - **If skipped:** The operator can mistake an estimate/ceiling for a guaranteed bill or misread a stopped partial run as a completed evaluation.

2. **Qualify the old five-action call-count example** — **P2, fix-now** (`docs/docs/architecture/validation-gatekeeping.md:70–72`; code `apps/web/src/lib/engine/turns.ts:1191–1208`; `apps/web/src/lib/engine/gatekeeper.ts:195–201,243–247`).
   - **What this is:** The page still says, “So a turn with five controlled characters produces five Gatekeeper calls before the Narrator writes”.
   - **Problem:** Five uncached eligible actions in batch mode use one clean batch call; unchanged cached rulings use none. The added sections describe both, but the earlier unconditional example contradicts them.
   - **Root cause:** The old first-generation per-action explanation was left unqualified when documenting batching and reuse.
   - **Fix:** Describe five logical action rulings; restrict the five-call example to uncached, unsuppressed per-action mode without bypasses and distinguish physical retries. Link to the saved/batch sections.
   - **If skipped:** Operators receive conflicting call-count and cost expectations on the same page.

3. **Name the worker endpoints in the worker configuration section** — **P2, fix-now** (`docs/docs/architecture/validation-gatekeeping.md:241`; sources `.github/workflows/workers.yml:43–62`, `apps/web/vercel.json:4–6`, `apps/web/src/app/api/worker/{extract,memory,deadlines}/route.ts`).
   - **What this is:** “GitHub Actions invokes the three routes” names no route URLs and links to no configuration source.
   - **Problem:** An operator following these pages alone cannot configure an external trigger or invoke a stuck queue manually from the documented base URL and secret.
   - **Root cause:** The schedule description omits the actual request targets and methods.
   - **Fix:** List `/api/worker/extract`, `/api/worker/memory` and `/api/worker/deadlines`; say both GET and POST are accepted, GitHub uses POST and Vercel cron uses GET. Name the workflow and `apps/web/vercel.json` as the schedule configuration files.
   - **If skipped:** Worker configuration remains dependent on discovering the implementation despite the standalone operator-documentation goal.

### Should fix

4. **Finish the media role correction and describe the actual prompt payload** — **P3, fix-now** (`docs/docs/architecture/media-generation.md:14,43`; code `apps/web/src/lib/engine/image-context.ts:25–45`; `apps/web/src/lib/engine/image-prompts.ts:206`).
   - **What this is:** Line 14 says the prompt writer receives entity “id, name and type”; line 43 still labels the prompt generator `illustrator`.
   - **Problem:** The projection retains ids internally, but the model's entity section serializes only cleaned name and type. The diagram contradicts the corrected summarizer role in line 10.
   - **Root cause:** The prose copied the projection object's shape instead of following serialization; the diagram retained the previous role label.
   - **Fix:** Say the prompt writer receives cleaned chapter prose and the cleaned names/types of touched same-story entities. Change the diagram to `summarizer generates prompts`.
   - **If skipped:** The page misstates both the model input and the role used to price/configure prompt generation.

No refusal-handling replacement is required. The Builder's pending question about the parallel change is resolved by the current planner and regression test. No unexplained design/code disagreement requiring an owner choice was found in the scoped claims; original evaluation-plan differences are recorded in the Manager's bake-off close and current README.

**Verdict: CHANGES NEEDED.** Fix 1–4 before closing task 6.2.

## Next
Manager: dispatch a bounded docs-only correction for F1–F4, then request independent re-review and rerun the docs build. No paid run or default change follows from this review.

## Re-review 1

**Reviewer:** Codex, Reviewer lane  **Date:** 2026-11-22

Reviewed the Builder's Round 2 response and the resulting corrections against the cited implementation. This section supersedes the initial verdict for task 6.2; the initial review remains intact as history.

| Finding | Status | Verification |
|---|---|---|
| F1 — billing and bounds | CLOSED | `docs/docs/architecture/model-bakeoff.md:13,29` now explains live prices exceeding owner bounds, planning refusal for an insufficient text maximum, reservation before every physical attempt, stop conditions, organizer artifacts and the limits of local enforcement. Matches `apps/web/scripts/model-bakeoff.ts:187–212,267–315`; over-reservation regression at `apps/web/scripts/model-bakeoff.test.ts:361–365`. Transport/incomplete-response uncertainty is also supported by `apps/web/scripts/bakeoff/attempt.ts:25–44`. |
| F2 — five-action call count | CLOSED | `docs/docs/architecture/validation-gatekeeping.md:70–73` distinguishes logical rulings from initial per-action calls, qualifies eligibility/cache/suppression/bypasses, allows for retries and links to saved/batch behavior. Matches `apps/web/src/lib/engine/turns.ts:1191–1208` and `apps/web/src/lib/engine/gatekeeper.ts:194–201,229–247`. Both new heading links resolve in the successful build. |
| F3 — worker endpoints | CLOSED | `docs/docs/architecture/validation-gatekeeping.md:242` names all three endpoint URLs, accepted methods, scheduler methods and configuration files. Matches `.github/workflows/workers.yml:24–62`, `apps/web/vercel.json:3–6`, and GET/POST exports in `apps/web/src/app/api/worker/extract/route.ts:41`, `memory/route.ts:27` and `deadlines/route.ts:30`. The surrounding token description remains consistent with `apps/web/src/lib/worker/auth.ts:45–63`. |
| F4 — media payload and role | CLOSED | `docs/docs/architecture/media-generation.md:14,43` now says cleaned names/types and labels the prompt writer summarizer. Matches filtering/projection and actual prompt serialization in `apps/web/src/lib/engine/image-context.ts:25–45` and the role in `apps/web/src/lib/engine/image-prompts.ts:206`. |
| Refused-candidate clarification | PASS | `docs/docs/architecture/model-bakeoff.md:13` correctly says role-refused candidates are skipped with a safe reason before any attempt, incur no request/spend and do not stop other eligible candidates. `apps/web/scripts/model-bakeoff.ts:208–214` records the role error and null reservation; line 253 skips execution. `apps/web/src/lib/ai/roles.ts:62–75` supplies the role eligibility check and fixed safe message. The test at `apps/web/scripts/model-bakeoff.test.ts:138–147` checks no request for the refused writer, eligible-writer continuation and the recorded manifest reason. |

**New findings:** None. The corrections introduce no new command, spending authorization, model-default change or implementation claim inconsistent with the inspected code. The revised wording and links fit the existing pages.

**Build:** Ran `npm run build` from `C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest\docs`. Exit code **0**. Actual output:

```text
> docs@0.0.0 build
> docusaurus build

[INFO] [en] Creating an optimized production build...
[SUCCESS] Generated static files in "build".
[INFO] Use `npm run serve` command to test your build locally.
┌────────────────────────────────────────────────────────────┐
│            @docusaurus/core update check failed            │
│            Try running with sudo or get access             │
│            to the local update config store via            │
│ sudo chown -R $USER:$(id -gn $USER) C:\Users\blaze\.config │
└────────────────────────────────────────────────────────────┘
```

The update-check warning did not fail static generation; no configuration or permission changes were attempted. Source and test checks above were read-only; tests were not executed. No bake-off invocation, live catalog/provider call, database command, web build/dev server, secret-file read, deletion or git mutation was performed. Only this review note was edited, apart from generated docs build artifacts from the required build.

**Acceptance:** Task 6.2 can be accepted. Its existing checked task line is now supported by this independent review; the Reviewer left it unchanged. No owner questions remain for this documentation task. Paid evaluation and default promotion still require their separate owner decisions.

**Verdict: APPROVE.**
