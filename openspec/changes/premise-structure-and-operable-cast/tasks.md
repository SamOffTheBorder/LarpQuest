## 1. Schema: operable cast fields

- [x] 1.1 In `premise-schema.ts`, added `capabilityItemSchema = z.object({ name, limit })`, `privateTriggerSchema = z.object({ summary, trigger })` (mirrors `beats`' shape, duplicated rather than imported since `world-authoring.ts` is `server-only`), and extended `premiseCastMemberSchema` with `capabilities` (default `[]`, max `MAX_CAPABILITIES` = 6), `refusal`/`tell` (optional strings), `privateTrigger` (optional). All optional/defaulted so an existing stored draft still parses.
- [x] 1.2 Added the same fields to `generatedPremiseSchema`'s cast item shape.
- [x] 1.3 Tests in `premise-schema.test.ts`: cast member parses with all new fields present; parses with all absent (defaults apply); rejects `MAX_CAPABILITIES + 1` entries; `fromGenerated` carries hooks through as `{description, gate}`.

## 2. Schema: gate-shaped hooks

- [x] 2.1 Added `hookItemSchema = z.object({ description, gate })` (`gate` defaults `''`). `generatedPremiseSchema.hooks` uses it directly (model always emits the new shape).
- [x] 2.2 Added `storedHookItemSchema = z.union([z.string()...transform(...), hookItemSchema])` for the *stored* document only (`premiseDocumentSchema.hooks`) — a bare legacy string upgrades to `{ description, gate: '' }`; a genuinely malformed hook still fails to parse (union's other branch), preserving the existing all-or-nothing discipline.
- [x] 2.3 `fromGenerated`'s hooks line needed no change — `generated.hooks` is already `HookItem[]`, which satisfies `storedHookItemSchema`.
- [x] 2.4 Tests: hook with description+gate parses; legacy bare-string hook upgrades to `{ description, gate: '' }` on read via `premiseDocumentSchema.parse`; `fromGenerated` produces the new shape.

## 3. Prompt: structure question + gate-shaped hooks + operable cast instructions

- [x] 3.1 Added a structure paragraph to `SYSTEM_PROMPT_BODY`: decide one-thread vs. several independently-acting threads from the GM's intent, name a convergence point if several, fold into `setting`/`openingSituation` rather than a new field. Genre-neutral by construction.
- [x] 3.2 Updated the `hooks` bullet: description + gate, with a worked contrast ("a debt comes due" is not a gate; "the creditor arrives in person and asks for payment" is).
- [x] 3.3 Updated the `cast` bullet: capabilities-with-limits (bounded, "leave empty rather than inventing"), optional refusal (concrete circumstance, not a trait), optional tell, optional privateTrigger (summary + trigger, "only include when it earns its place").
- [x] 3.4 `pinnedSections` renders settled hooks as `description (fires when: gate)` (bare description when gate is empty) via a small `renderPinnedCastMember` helper for cast, and inline hook rendering.
- [x] 3.5 Tests in `premise-prompt.test.ts`: system prompt contains the structure instruction with no genre/format token; contains the gate/capabilities/refusal/tell/privateTrigger instructions; `pinnedSections` renders a settled cast member's capabilities/refusal/tell/privateTrigger when present and omits lines cleanly when absent; renders a settled hook's gate, and omits "fires when:" when the gate is empty.

## 4. Approval: schedule a kept cast member's private trigger as a beat

- [x] 4.1 In `premise.ts`, imported `addPrivateArmedBeat`. In `approvePremise`'s per-kept-member loop (after the `createEntity` try/catch, same iteration), if `member.privateTrigger` is present, calls `addPrivateArmedBeat(story.id, userId, member.name, { summary, trigger, note: 'Scheduled at character creation.' })` in its own try/catch — a failure is `console.error`'d and does not affect `failedCast` or block the rest of the loop.
- [x] 4.2 Confirmed by construction (`keptCast(document)` already filters) plus a regression test.
- [x] 4.3 Tests in `premise.test.ts`: a kept member's private trigger is scheduled with the right arc name/summary/trigger; a member with no trigger schedules nothing; a cut member (even with a trigger) schedules nothing; a thrown scheduling error doesn't affect `failedCast`/`storyId`/the entity itself.

## 5. Starter arc-plan seed: thread hook gates through

- [x] 5.1 `seedStarterArcPlan` now renders each hook as `${description} (fires when: ${gate})` when a gate is present, bare `description` otherwise (an empty gate reads better as "no known gate" than a literal "unspecified").
- [x] 5.2 Tests in `premise.test.ts`: seed text includes a hook's rendered gate; degrades to description-only with no "fires when:" text when the gate is empty.

## 6. Pre-review schema check against a pinned universe

- [x] 6.1 Added `checkCastAgainstSchema(universeId, cast)` to `premise.ts` (exported) — empty map for no universe; else `getLatestUniverseVersion`, flags an unrecognized `entity_types[member.type]`, flags capabilities with no `capability_list`/`resource` field on the type. Fails soft (empty map) on any universe-lookup error, same discipline as `canonContextFor`.
- [x] 6.2 Went with read-time computation, no persistence: `page.tsx` calls it directly per page load (skipped entirely when the cast section is rejected). No `PremiseDraft`/`premise-drafts.ts` shape change, no migration.
- [x] 6.3 Wired into `page.tsx` (computed once, passed to `SectionReview` only for the `cast` key via conditional spread for `exactOptionalPropertyTypes`) and `CastList` (renders each warning as an amber ⚠ line under the flagged member; Keep/Cut/Edit unchanged).
- [x] 6.4 Tests in `premise.test.ts`: empty for no universe; flags an unrecognized type; flags a capability with no matching field; clean for a recognized type with a `capability_list` field; empty (not thrown) on a universe-lookup failure.

## 7. Review UI: `HookList` component

- [x] 7.1 Added `HookList` in `premise-review.tsx`: renders each hook's description + gate (or "No gate set yet."), per-hook edit form (both fields). `SectionReview` gained `isHooks`/`isStructuredList` and routes `hooks` to `HookList`, hiding the generic Edit button for both structured sections.
- [x] 7.2 Added `updateHook(draftId, userId, index, patch)` in `premise.ts` (mirrors `setCastMemberKept`'s shape — writes through `editedContent`, `status: 'edited'`) and `updateHookAction` in `actions.ts`.
- [x] 7.3 `CastList` renders capabilities/refusal/tell/privateTrigger (marked "Hidden from players") plus any schema warnings; no new interaction beyond display.
- [x] 7.4 Tests at the `premise.ts` level (consistent with the sibling change's deferral of component-level UI tests): `updateHook` edits one hook, leaves others untouched, sets status `edited`, rejects an out-of-range index. Render path covered by typecheck + `npm run build`.

## 8. Docs

- [x] 8.1 `story-creation.md` — added "The premise reasons about structure", "Cast members carry operable state, not just description", "Hooks carry a gate, not just a mood" under "Keeping what works"; added "A kept cast member's private trigger becomes a scheduled beat" and "A pinned universe's schema is checked before you ever see the review page" under "Approval seeds real state"; updated the starter-arc-plan paragraph to mention gate-rendering.
- [x] 8.2 `schema-system.md` — added a bullet under "The World tab" documenting `addPrivateArmedBeat` as the premise-approval caller.
- [x] 8.3 `npm run build` in `docs/` — `[SUCCESS]`.

## 9. Verification

- [x] 9.1 From `apps/web`: `npm test` (965 passed, +28), `npm run typecheck`/`npx tsc --noEmit` (clean), `npm run build`/`npx next build` (Compiled successfully) all pass.
- [x] 9.2 `openspec validate premise-structure-and-operable-cast` passes.
- [x] 9.3 `genre-agnosticism.test.ts` passes (2/2). No new enum or fixed vocabulary: `capabilities`/`refusal`/`tell`/`privateTrigger`/hook `gate` are all free-text (Zod `z.string()`, no `z.enum`); `checkCastAgainstSchema` dispatches only on `schema.ts`'s existing bounded field-type primitives (`capability_list`/`resource`); the structure-question prompt was checked against a forbidden-token list (anime/ninja/novel/movie/RPG/video game) in `premise-prompt.test.ts`.
- [ ] 9.4 Manual/local smoke — deferred (needs local Supabase + Ollama + an imported universe with a known entity schema, same discipline as the sibling change's 12.4): generate a premise against a pinned universe and confirm the pre-review warning fires for a deliberately mismatched cast member's type. Run before archiving.
