# Handoff: experimental Jev option for the judge tier (task 5.1)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` task 5.1

## Goal
Let a story owner choose `typesafe/jev-router` for the judge tier on purpose, clearly marked experimental with what is still unknown about it, and make it impossible to end up using it for prose or bookkeeping by accident. No default changes anywhere.

## Read first
- `openspec/changes/model-tiers-and-pass-consolidation/design.md`: D1 (tiers), D8 (experimental Jev and promotion evidence), and both Manager amendment sections at the end (amendment 5: nothing changes a default model)
- `openspec/changes/model-tiers-and-pass-consolidation/specs/model-tiers/spec.md` (the requirement that documents Jev as experimental and its scenarios) and task 5.1 in `tasks.md`
- `apps/web/src/lib/ai/roles.ts` and `roles.test.ts` (tier table, `modelConfigSchema`, `knownModelModality`, presets, the resolver), `apps/web/src/lib/ai/performance-profiles.ts`
- `apps/web/src/app/stories/[storyId]/tier-model-picker.tsx`, `role-model-picker.tsx`, `model-settings.tsx`, `settings-actions.ts` (how a model config is saved; read only)
- How cost is recorded and capped for a model whose price is not in the price table: `apps/web/src/lib/ai/gateway.ts` (usage recorder, budget guard) and `docs/docs/architecture/spend-caps.md` (read only)
- `docs/docs/reference/model-roles.md`
- `CLAUDE.md` constraints 1 and 6; `apps/web/AGENTS.md`

## Manager decisions (binding)
1. **One data table, no branches.** Add a small exported table of experimental models in `roles.ts`, one entry for now: the id `typesafe/jev-router`, the tiers it may be used for (`judge` only), and a fixed list of unresolved questions: identity (the router may not be the intended System One model), structured-output reliability, content policy, rate limits, price (routed price unknown; a direct vendor price does not apply). Everything else reads this table. No `if (model === ...)` at any call site and no model string outside `roles.ts`.
2. **Where it may be configured.** Accepted for the judge tier and for an explicit override of a role that belongs to the judge tier (moderator, gatekeeper, validator, beat_checker, per the tier table). `modelConfigSchema` refuses an experimental model anywhere its table entry does not allow (any other tier, any role outside the allowed tiers) with a clear message at the right path. The existing modality check stays as it is.
3. **Never reached by inheritance into another tier.** Show by test that with the judge tier set to Jev, every writer, bookkeeper, author and artist role still resolves to what it resolved to before, for the legacy profile and for each preset.
4. **The picker.** In the tier picker the option appears only on the judge row, labelled experimental, with the unresolved list shown as help text next to it when it is selected (and reachable before selecting, for example in the option description). Do not add it to any other row, to presets, to "fast" choices or to the story-creation premise grid. If the role picker lets a user type or choose a model for a judge-tier role, the same label and help appear there; for other roles the option is absent and a typed value is refused by the schema (decision 2).
5. **No default, preset or profile change.** `defaults_version`, legacy resolution, the local and free presets and the embedding configuration produce exactly what they produced before; add a test that pins this (compare the full resolved map for an empty config and for each preset against the values before your change).
6. **Price honesty.** Read how a call's cost is recorded and how the spend cap behaves for a model with no known price. Do not change that code. State what you found in the done note, and make the help text say what is true (for example that the story's spend cap may not count these calls accurately) only if that is what the code does. If an unknown price is treated as zero by the budget guard, report it as a question for the Manager; do not fix it here.
7. **No network, no catalog check, no paid call.** Whether the id is currently listed by the provider is not verified in this task.
8. **Docs.** A short section in `docs/docs/reference/model-roles.md`: what the option is, that it is judge-tier only, the unresolved list, what has to be proven before it could become a default (D8) and that the owner decides. Root-relative links without `/docs`, no brace outside a code span.

## Scope
- **Do:** `apps/web/src/lib/ai/roles.ts`, `roles.test.ts`; `apps/web/src/app/stories/[storyId]/tier-model-picker.tsx` and, only if decision 4 needs it, `role-model-picker.tsx`; a test for the picker logic if the option list is built by a function you can test without a browser (put list-building in a pure function if it is not); `docs/docs/reference/model-roles.md`; tick task 5.1; the done note.
- **Do not touch:** `gateway.ts`, the budget and usage code, `settings-actions.ts`, `stories.ts`, anything under `lib/engine/`, `lib/creator/`, dice files, the bake-off script and its fixtures, migrations, `database.types.ts`, `package.json`, `.env.local`, `.env.development.local`. A reviewer is running short mutation checks in `dice.ts`, `stories.ts` and `settings-actions.ts`: a test failure located only in their tests that disappears on a rerun is theirs; report it and continue.
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` (plain `npm test` fails in the sandbox with `spawn EPERM`) and `npm run typecheck`. From the repository root, `npx --no-install openspec validate model-tiers-and-pass-consolidation`. From `docs`, `npm run build` if it works in your sandbox, otherwise say so. No database commands, no registry access, no `npm run build` in `apps/web`, no dev server, no git branch or commit steps.

## Acceptance checks
- [ ] Schema: Jev accepted for the judge tier and for each judge-tier role override; refused for every other tier and role, with the issue path asserted.
- [ ] Resolution: decision 3 and decision 5 tests; show once that the decision 2 test fails when the schema check is removed (then restore).
- [ ] Picker: the option, its label and its help text come from the table; absent from every row but judge.
- [ ] Full suite and typecheck pass (paste totals); spec validates; docs build clean or stated as not runnable.

## Return format
Write `handoffs/2026-11-22-done-model-tiers-5-1-jev-option.md` from `~/.agents/templates/done-note.md`: files changed, how each decision was met, real check output, the price finding of decision 6, what needs a browser look, questions.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None for this task. Making Jev a default is an owner gate and is not part of it.
