# Handoff: review one-call canon compression per audience (opt-in)

**From:** Manager  **To:** Reviewer (Codex; a different model than the author, Claude Sonnet)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` task 9.6, review 1

## Goal
Decide whether the opt-in combined canon compression is correct, leaves the default path unchanged, never mixes public and GM-only canon, and whether the settings change preserves stored configuration. This is a correctness review of our own application code and tests.

## Read first
- `handoffs/2026-11-22-builder-canon-compression-9-6.md` (the brief, seven binding Manager decisions) and `handoffs/2026-11-22-done-canon-compression-9-6.md`
- `openspec/changes/model-tiers-and-pass-consolidation/design.md` D6 and `specs/context-policy/spec.md`
- `apps/web/src/lib/engine/universes.ts` (`compressCanonBible` and its callers) and the describe "canon compression mode (task 9.6)" in `universes.test.ts`; `apps/web/src/lib/ai/roles.ts` (`passes`) and `roles.test.ts`; the `passes` handling in `apps/web/src/app/stories/[storyId]/settings-actions.ts` and its test; the paragraph added to `docs/docs/reference/model-roles.md`
- Every reader of `passes.gatekeeper` (grep for `passes`)
- `CLAUDE.md` constraints 1, 6, 7, 8

## Manager evidence (5:16 PM)
Focused files 3 / 93 tests pass, typecheck clean. Builder reports full suite 129 files / 1633 tests and the spec valid. Note: `universes.ts`, `roles.ts` and `settings-actions.ts` already carried other uncommitted, separately reviewed changes; review only what task 9.6 added, and say so if you cannot tell the two apart.

## Questions to answer
1. Default path: with no `passes.canon`, with `separate`, and with no config at all, are the calls, prompts, schemas and stored values identical to before?
2. Combined path: one `summarizer` call per supplied bible, strict schema, stored shapes identical to separate mode. Invalid twice: fallback to the two separate calls, and in that fallback does one variant's parse failure leave the other? Is anything other than a structured-output error able to trigger the fallback (which would spend twice on a transport, timeout, auth or budget error)?
3. Audiences: can any text of the private bible reach a public call's input or the reverse, in either mode, including through the retry's appended error text? Where does each result get stored?
4. Constraints 6, 7, 8: role declared, model resolved from the config with no model name in code, output parsed through a Zod schema with one retry, a `usage_log` row per attempt including failed ones.
5. Config: does every config stored before this change still parse and behave the same? With `gatekeeper` now optional, does every reader treat absent as `per_action`? Unknown keys and values still rejected?
6. Settings action: does toggling the Gatekeeper switch preserve `canon` and remove `passes` only when empty? Any other writer of the model config that rebuilds `passes` and would erase a key (profile changes, presets, story creation)?
7. Tests: do the call-count tests count real calls to the mocked gateway, or assert against a stand-in of the function under test? Which tests fail if the fallback were removed, if the fallback also caught transport errors, or if the private bible were passed to the public call? Name any that would not.
8. Is the combined prompt adequate to produce both outputs, and is the untrusted-content fencing the same as in the separate prompts? Docs paragraph accurate? Task 9.6 accurately ticked?

## Scope
- **Do:** read; from `apps/web` run `npm test -- --configLoader native --pool threads` and `npm run typecheck`. Write only the review note under `handoffs/`.
- **Do not:** edit any source, spec, test or config file; run database commands, `npm run build`, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-canon-compression-9-6-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, real check output, what was verified by running versus by reading, and a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
