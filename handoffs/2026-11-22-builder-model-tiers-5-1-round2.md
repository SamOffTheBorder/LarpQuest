# Handoff: experimental Jev option, round 2: fixes from review 1

**From:** Manager  **To:** Builder (Codex, the author of round 1)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` task 5.1, round 2

## Goal
Close the three findings of `handoffs/2026-11-22-done-model-tiers-5-1-jev-option-review.md` (verdict CHANGES NEEDED). Read it first: file and line references and a root cause per finding. The promise stays what the round 1 brief said: the experimental model can be used for judge-tier roles only, by any route. Root cause on the Manager's side for finding 1: the round 1 brief placed the rule at the saved-config schema and did not ask where else a model id can enter a call.

## Manager decisions (binding)
1. **One eligibility function, enforced where every call resolves its model.** Export from `roles.ts` a single pure function that answers, for a model id and a role, whether the experimental table allows it (non-experimental ids are always allowed). The schema uses it (replace the round 1 inline checks), and `resolveModel` uses it: when the resolved model for a role is an experimental model that the role's tier does not allow, `resolveModel` throws a typed error (new, exported, safe message, names the role, not the config). This is the backstop: no call site can reach a provider with it, whatever built the config. Check how `resolveModel`'s callers handle a throw (the gateway's `callStructured` and the streaming path, media gateway): the call must fail before any provider request and before any spend, and must not be swallowed into a fallback model. Say in the done note what the user sees.
2. **Finding 1, the two one-call overrides.** `apps/web/src/app/stories/[storyId]/entities/actions.ts` (character drafting) and `apps/web/src/app/stories/[storyId]/world/schema-actions.ts` with `apps/web/src/lib/ai/schema-editor-call.ts` (schema editor): validate the submitted model with the same function for the role it will be used as, before any model call, and return the action's normal validation error to the form. The character assistant's model list (`entities/[entityId]/character-ai-assistant.tsx`) and any other list that offers models for a non-judge role filter experimental entries through the same helper the settings picker uses. Search for any further place that builds a model config or model override outside `modelConfigSchema` (the reviewer found these two; confirm there are no more, list what you searched).
3. **Finding 2, automatic selection.** `chooseFreeModel` and anything else in `performance-profiles.ts` that picks from a catalog never picks an experimental entry (filter through the table). A catalog containing only the experimental id behaves exactly like an empty catalog. Test both.
4. **Finding 3, variants (decided by the Manager; not an owner gate).** Matching against the table is done on a canonical form: trimmed, compared case-insensitively, with one provider-variant suffix removed (a colon and what follows it, for example `:free` or `:nitro`). Prefixes: read how `gateway.ts` (and the local or Ollama routing code) turns a configured id into the provider and the model id it sends. An id that the gateway would send to the hosted provider as the experimental model after its own handling counts as experimental; an id that routes to a different transport (for example a local `ollama/` id) is a different model and is not matched. Do not invent normalisation the gateway does not do: if `openrouter/typesafe/jev-router` would be sent verbatim as a different model id, it is not Jev; report what the gateway does with file and line. One canonicalising function in `roles.ts`, used by the eligibility function; tests for upper case, padded, `:free`, `:nitro`, the prefix cases as you find them, and an unrelated id that merely contains the string.
5. **Tests that must exist and fail without their fix:** the resolver refuses Jev for a writer-tier, bookkeeper-tier and author-tier role given a hand-built config (no schema involved); each of the two actions refuses a submitted Jev id without calling the model (service mocked at its boundary); the character assistant list does not contain it; the fast profile with a Jev-only catalog; the variant table. Show the before-the-fix failure once for the resolver test and for one action test.
6. **Docs.** `docs/docs/reference/model-roles.md`: one sentence that the restriction is enforced when a call resolves its model, and the variant rule.
7. Still no default, preset or profile constant change, no budget or usage code change, no network.

## Scope
- **Do:** `apps/web/src/lib/ai/roles.ts`, `roles.test.ts`, `performance-profiles.ts` and its test; the two action files, `schema-editor-call.ts`, `character-ai-assistant.tsx` and their tests (add a test file where none exists); the picker files if the shared helper moves; `gateway.ts` only if a caller of `resolveModel` needs a change to let the typed error through unswallowed (say exactly what and why; no change to usage, budget or retry logic); the docs page; the done note.
- **Do not touch:** `settings-actions.ts`, `stories.ts`, anything under `lib/engine/`, `lib/creator/`, dice files, `database.types.ts`, migrations, the bake-off script, `package.json`, `.env.local`, `.env.development.local`. Another builder is about to edit `dice.ts`, `dice.test.ts`, `settings-actions.ts` and `database.types.ts`: a failure located only there is theirs; report and continue.
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` and `npm run typecheck`; from the repository root, `npx --no-install openspec validate model-tiers-and-pass-consolidation`; from `docs`, `npm run build`. No database commands, no registry access, no web app build, no dev server, no git branch or commit steps.

## Acceptance checks
- [ ] Each decision met, with the test names; the two before-the-fix failures shown.
- [ ] The search for other override paths listed (patterns searched, what was found).
- [ ] Full suite, typecheck, spec validation and docs build pass (paste totals). Leave task 5.1 unticked; the Manager ticks it on acceptance.

## Return format
Append a "Round 2" section to `handoffs/2026-11-22-done-model-tiers-5-1-jev-option.md`.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None.
