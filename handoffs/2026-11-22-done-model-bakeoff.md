# Done note: model bake-off

**By:** Codex Builder (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-model-bakeoff.md`

## Result

Blocked before implementation: Phase D requires production schema contracts from unimplemented Phases B and C, outside this handoff's edit scope.

## What was done

- Read shared/project rules, the handoff, done-note template, model-bakeoff specification, gateway specification, design D7/D8, Phase D tasks, research candidate report and relevant existing gateway/context code.
- Confirmed the working branch is `docs/interview-showcase`; substantial unrelated uncommitted work exists and was preserved.
- Confirmed task 4.5 explicitly requires actual lock/validator and extraction/digest contracts. Task 2.1 owns `lock-review-schema.ts`; task 3.1 owns `chapter-digest-schema.ts`. Neither production schema exists, and neither symbol exists anywhere under `apps/web/src`. Creating replacement evaluation schemas would not satisfy the actual-schema requirement; implementing production schemas would extend this dispatch beyond Phase D.
- Stopped under the handoff's instruction: "If blocked: Stop and write the question in the done note. Do not guess on design or owner decisions."
- Added the blocked/released Builder claim to `handoffs/STATUS.md`, wrote this note, and appended the done-note history entry. No application, gateway, fixture, dependency, campaign, database or deployment files changed. No model/image calls, commits, deletes or promotion.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npx openspec validate model-tiers-and-pass-consolidation` from repository root | pass | Exit 0: `Change 'model-tiers-and-pass-consolidation' is valid` |
| Branch check: `git branch --show-current` | pass | Exit 0: `docs/interview-showcase` |
| Dependency inspection using PowerShell `Test-Path -LiteralPath` | blocked | `apps/web/src/lib/ai/lock-review-schema.ts: False`; `apps/web/src/lib/ai/chapter-digest-schema.ts: False`; `apps/web/src/lib/engine/lock-review.ts: False`; `apps/web/src/lib/engine/chapter-digest.ts: False`; `apps/web/scripts/model-bakeoff.ts: False` |
| `rg -n 'lockReviewSchema\|chapterDigestSchema' apps/web/src` (alternation) | blocked | No matches. Production contracts have not landed. |
| Web `npm test -- --configLoader native --pool threads` | skipped | Stopped before implementation on dependency blocker; no test result claimed. |
| Web `npm run typecheck` | skipped | Stopped before implementation on dependency blocker; no typecheck result claimed. |
| Mocked consent, ceiling, routing, retry, blindness, key safety and refusal tests | skipped | Runner/tests not authored because the dispatch's stop-on-blocker instruction applies. |
| Offline dry run | skipped | Runner does not exist; no output fabricated. |
| `npm run build` | skipped | Explicitly forbidden by the handoff. |
| Phase D checklist | skipped | All 4.1–4.7 remain unchecked; no implementation completion claimed. |

## Failed or skipped

The required production lock-review and chapter-digest contracts are missing. No acceptance test failed because none was run; the unimplemented runner's acceptance tests, typecheck and dry run were skipped. An initial attempt to read a Next.js guide at `apps/web/node_modules/next/dist/docs/01-app/03-api-reference/01-directives/use-server.mdx` returned `Cannot find path ... because it does not exist`; no Next.js application code was written.

Exact owner dry-run and paid-run commands cannot yet be supplied as executable instructions: `apps/web/scripts/model-bakeoff.ts` does not exist. Once implemented, the handoff intends these command forms from `apps/web` (currently **not runnable**):

```powershell
npx tsx --require ./scripts/server-only-shim.cjs scripts/model-bakeoff.ts --offline
npx tsx --require ./scripts/server-only-shim.cjs scripts/model-bakeoff.ts --confirm-spend --max-usd <owner-approved-ceiling>
```

No paid execution is authorized by this note. The real-run owner gate remains intact.

## Questions for the owner

- No new owner decision is required to resolve the dependency. Manager: should this job resume after Phase B task 2.1 and Phase C task 3.1 land, or will you issue a revised handoff explicitly narrowing Phase D to currently implemented contracts and deferring lock/digest evaluation? The latter changes acceptance scope and has not been assumed.

## Review

**Reviewer:** Not assigned; independent Manager/Reviewer review pending.
- No code was authored or self-approved. Please confirm the dependency disposition before redispatch.

## Next

Manager resolves the missing-contract dependency and redispatches a concrete scope. On resumption, also reconcile the fixture destination: Phase D/design D7 name `scripts/fixtures/model-bakeoff/`, while the handoff's Manager requirement 3 names `scripts/bakeoff/fixtures/`. No fixture path decision or duplicate fixture copies were introduced in this blocked run.
