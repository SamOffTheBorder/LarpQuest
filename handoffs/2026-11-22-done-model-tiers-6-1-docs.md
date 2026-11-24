# Done note: model tiers 6.1 docs

**By:** Builder (Codex)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-model-tiers-6-1-docs.md`

## Result
Partly done: the requested documentation is updated, but typecheck fails outside scope and the named stale source comment was not found, so task 6.1 remains unchecked.

## What was done
- Updated `docs/docs/reference/model-roles.md`: tier membership, precedence, version, presets, independent switches, image ownership, parked video and experimental enforcement. Sources: `apps/web/src/lib/ai/roles.ts`, `performance-profiles.ts`, `deployment-preflight.ts`, `apps/web/src/app/stories/[storyId]/settings-actions.ts`, `apps/web/src/lib/engine/image-prompts.ts`, `chapter-illustration.ts`, `media-gateway.ts`.
- Updated `docs/docs/architecture/turn-loop.md`: recorded moderation before generation and a conditional call-count table there, next to the turn path. Sources: `apps/web/src/lib/engine/turns.ts`, `gatekeeper.ts`, `validator.ts`, `beat-check.ts`, `extraction-worker.ts`, `memory-worker.ts`, `image-prompts.ts`, `chapter-illustration.ts`, `universes.ts`, `apps/web/src/lib/ai/validator-call.ts`, `gateway.ts`, `apps/web/src/lib/moderation/moderate.ts`, `apps/web/src/lib/memory/generate.ts`, `arc-compaction.ts`.
- Updated `docs/docs/architecture/spend-caps.md`: declared-role usage, missing provider cost, and concurrent overshoot. Sources: `apps/web/src/lib/ai/gateway.ts`, `media-gateway.ts`, `spend.ts`.
- The turn-loop page already said validation exists; retained that correct statement. `roles.ts` has no Phase 1 comment or comment describing the original role list, so no source comment was changed.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Docs build | pass | `[SUCCESS] Generated static files in "build".` Exit 0; final run used `NO_UPDATE_NOTIFIER=1`. |
| Roles tests | pass | `Test Files  1 passed (1)`; `Tests  48 passed (48)`; exit 0. |
| Typecheck | fail | `tsc --noEmit`: four errors below; exit 1. |
| Internal links and braces | pass | Checked links against existing pages and headings; docs build succeeded with broken links set to throw. Only braces found are inside the existing fenced JSON example. |

## Failed or skipped
Typecheck output:

```text
src/app/stories/[storyId]/dice-controls.tsx(27,33): error TS2345: Argument of type '"unknown" | "ok" | "refused" | "pre_refused"' is not assignable to parameter of type '"unknown" | "ok" | "refused"'.
  Type '"pre_refused"' is not assignable to type '"unknown" | "ok" | "refused"'.
src/app/stories/[storyId]/dice-panel-data.ts(22,496): error TS2554: Expected 1 arguments, but got 2.
src/app/stories/[storyId]/settings/page.tsx(9,30): error TS2307: Cannot find module '@/app/stories/[storyId]/dice-settings' or its corresponding type declarations.
src/app/stories/[storyId]/settings/page.tsx(10,34): error TS2307: Cannot find module '@/app/stories/[storyId]/dice-settings-data' or its corresponding type declarations.
```

The first docs build succeeded but printed `@docusaurus/core update check failed` for the local config store; the final build disabled update notifications and succeeded cleanly. The task tick and comment edit were skipped for the reasons above. No database, registry, paid API, branch or commit steps were run. Independent review remains pending.

## Questions for the owner
- None identified. Manager: should the already-absent Phase 1 comment be treated as satisfied after the unrelated typecheck failures are resolved?

## Review
**Reviewer:** Pending; a different agent must review this work.

## Next
Manager: arrange independent review, resolve the out-of-scope typecheck failures and verify task 6.1 before ticking it.

## Round 2 — 2026-11-22

The Manager directed fixes for all six independent-review findings and authorized the two actual stale-comment corrections. The task is now checked; independent re-review remains pending.

1. Canon counts now distinguish creation with supplied config from later version publication, which always uses separate compression. Checked `apps/web/src/lib/engine/universes.ts:180`, `:296`, `:311`, `:314`, `:348`, `:365`, and `:368`.
2. Usage wording now describes structured and media failure recording, embedding and narration transport, non-2xx, decoding and missing-cost gaps, recorder failures, and the queued fix. Checked `apps/web/src/lib/ai/gateway.ts:121`, `:511–555`, `:569–604`, `:661–711`, `:820–848`, `:940–966`, `apps/web/src/lib/ai/media-gateway.ts:106–153`, and `apps/web/src/lib/ai/usage.ts:22–39`. No fix to gateway behavior was made.
3. Image counts now distinguish one post-publication prompt call yielding one to three prompts from each admitted render request, including failed renders. Checked `apps/web/src/lib/engine/image-prompts.ts:80`, `:113`, `:160–206`, and `apps/web/src/lib/engine/chapter-illustration.ts:138–151`, `:173–205`.
4. Profile/reset wording now preserves pass switches and gives each revert path. Checked `apps/web/src/app/stories/[storyId]/settings-actions.ts:38–48`, reset action around `:308`, `apps/web/src/app/stories/[storyId]/model-settings.tsx` Gatekeeper selector, and `apps/web/src/lib/ai/roles.ts:203–206`.
5. Beat skip now requires no eligible pending or armed beats on live arcs. Checked `apps/web/src/lib/engine/beat-check.ts:89–105`, `:136–141`, and `:174–181`.
6. Corrected only comment text in `apps/web/src/lib/ai/roles.ts:289–292` and `:328–338`: no automatic hosted fallback, and no unverified simultaneous-residency assertion. Checked `apps/web/src/lib/ai/gateway.ts:396–417`; the numeric residency figures are historical estimates, not evidence that both fit concurrently.

Also corrected validator counts to apply per draft, described the persisted attempt-count limit and explained that exceptions suppress flags after evaluation rather than generally eliminating calls. Checked `apps/web/src/lib/engine/validator.ts:25`, `:59–98`, `apps/web/src/lib/ai/validator-call.ts:113–115`, `apps/web/src/lib/engine/turns.ts:947–966`, and `apps/web/src/lib/engine/rule-engine.ts:50–89`. Checked task 6.1 in `openspec/changes/model-tiers-and-pass-consolidation/tasks.md` as directed.

Checks after Round 2:

| Check | Result | Actual output |
|---|---|---|
| `docs`: `NO_UPDATE_NOTIFIER=1 npm run build` | pass, exit 0 | `[SUCCESS] Generated static files in "build".` |
| `apps/web`: roles Vitest command from handoff | pass, exit 0 | `Test Files  1 passed (1)`; `Tests  48 passed (48)`; `Duration  233ms` |
| `apps/web`: `npm run typecheck` | pass, exit 0 | `> tsc --noEmit` |

The earlier Round 1 typecheck failure is historical; the Round 2 run passed. No additional owner questions. No database, registry, network, paid call, branch, commit, or live-place work was performed.
