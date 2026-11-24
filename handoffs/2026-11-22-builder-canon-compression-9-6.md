# Handoff: one-call canon compression per audience (opt-in)

**From:** Manager  **To:** Builder (Claude Sonnet helper)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` task 9.6

## Goal
When a universe version is published, its canon bible is compressed twice by the summarizer: once into a summary and once into a rules list (two model calls, and two more for the GM-only private canon). Add an opt-in mode that gets both from one call per audience. Default behaviour does not change.

## Read first
- `openspec/changes/model-tiers-and-pass-consolidation/design.md` D6 (including its last paragraph on audiences) and `specs/context-policy/spec.md` (requirement "Compressed canon bible generated at universe-version publish" and its scenarios); task 9.6
- `apps/web/src/lib/engine/universes.ts` (`compressCanonBible` and its four call sites in `createUniverse` and `publishUniverseVersion`) and `universes.test.ts`
- `apps/web/src/lib/ai/roles.ts` (`modelConfigSchema`, the `passes` key) and `roles.test.ts`; how `passes.gatekeeper` was added and is read (`apps/web/src/lib/engine/turns.ts` near the batch branch) as the pattern
- `apps/web/src/app/stories/[storyId]/settings-actions.ts` lines around the `passes` handling, and its test
- `apps/web/src/lib/ai/` structured-call helper used by `compressCanonBible` (how one retry with the error appended and `usage_log` rows work)
- `CLAUDE.md` constraints 1, 6, 7, 8

## Manager decisions (binding)
1. **Switch.** `passes` in the model config gains an optional key `canon: 'separate' | 'combined'`; absent means `separate`. `gatekeeper` inside `passes` becomes optional too, absent meaning `per_action`, so a config may carry either key alone. Existing stored configs must still parse and behave the same. Where no model config is supplied (the publish path that passes none), the mode is `separate`.
2. **Combined mode** makes one summarizer call per audience with the strict schema from D6 (`summary` non-empty string, `rules` array of non-empty strings) and one instruction that asks for both, built with the same untrusted-content fencing as today. Its result is stored in the existing shapes, `{ summary }` and `{ rules }`: no column or storage change.
3. **Failure rules, exactly as D6:** invalid output is retried once with the error appended (the helper already does this). If it is invalid twice, fall back to the two existing separate calls with their existing schemas; in that fallback one variant failing to parse still leaves the other. Transport, timeout, auth and budget errors propagate and abort publication as today, with no fallback call. No bible means zero calls and both null.
4. **Audiences never mix.** Public canon and private canon are compressed by separate calls in both modes; the private bible's text never appears in the public call's input and the reverse; the private result goes where it goes today.
5. Every call keeps role `summarizer`, resolves its model from the supplied config and writes its `usage_log` row per attempt (constraints 6 and 8). No model name in code.
6. **Settings write.** The story settings action currently rebuilds `passes` from the Gatekeeper switch alone and deletes `passes` when that switch is off, which would erase `canon`. Change it so it only sets or clears its own key and keeps any other key; remove `passes` only when it would be empty. No new control in the UI in this task.
7. No migration, no new dependency, no change to prompts of the separate mode.

## Scope
- **Do:** `apps/web/src/lib/engine/universes.ts`, `universes.test.ts`; `apps/web/src/lib/ai/roles.ts`, `roles.test.ts`; the `passes` lines in `apps/web/src/app/stories/[storyId]/settings-actions.ts` and its test; any reader of `passes.gatekeeper` that needs adjusting for the key being optional; `docs/docs/architecture/model-roles.md` (a short paragraph on the switch; mind MDX braces); tick 9.6.
- **Do not touch:** migrations, SQL tests, `database.types.ts`; `turns.ts` and `gatekeeper.ts` beyond a type adjustment if strictly needed; creator mode files, dice files; `package.json`; `.env.local`, `.env.development.local`. Other jobs are working in this repository at the same time: never rewrite a whole shared file, never revert what you did not write. If the full suite shows failures in files you did not touch, report them and do not fix them.
- No database commands, no network, no model calls, no commits, no `npm run build`. From `apps/web`: `npm test`, `npm run typecheck`.

## Acceptance checks
- [ ] Tests (mocked model calls, counting calls per audience): separate mode unchanged (two calls per supplied bible); combined mode one call per supplied bible, so a universe with public and private canon goes from four calls to two; no bible zero calls; combined invalid twice falls back to two calls, and in the fallback one parse failure leaves the other variant stored; a transport error propagates with no fallback call; the private text is absent from every public call input and the public text from every private one (plant sentinels); stored shapes identical between modes; each attempt declares role `summarizer`.
- [ ] Config tests: `passes` with only `canon`, only `gatekeeper`, both, neither; unknown key or value rejected; a config written before this change parses unchanged.
- [ ] Settings test: turning the Gatekeeper switch on and off preserves `canon`; `passes` disappears only when empty.
- [ ] Focused files, full suite, `npm run typecheck` pass (paste totals); `npx openspec validate model-tiers-and-pass-consolidation` (from the repository root) exits 0.

## Return format
Write `handoffs/2026-11-22-done-canon-compression-9-6.md` from `~/.agents/templates/done-note.md`: what changed and why, files, tests by name, real check output, any choice you made where this brief was open, anything not done as decided.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None.
