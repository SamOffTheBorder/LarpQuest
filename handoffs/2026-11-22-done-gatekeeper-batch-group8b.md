# Done note: Gatekeeper batch group 8b

**By:** Codex, Builder lane (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-gatekeeper-batch-group8b.md`

## Result
Done within the build scope; all required automated checks pass, with independent review and Manager acceptance pending.

## What was done
- Added the optional strict `passes: { gatekeeper: 'per_action' | 'batch' }` config key, with absence retaining per-action behavior. One labelled advanced settings control lets owners/GM set or clear it through the existing authorized write. Profiles and clearing tier overrides preserve it; legacy configs round-trip without insertion.
- Split Gatekeeper preparation and atomic persistence into shared helpers. Per-action prompts, schema, hash inputs, fallback, role/model resolution, saved-winner adoption and projection repair retain the part 1 behavior. Existing test expectations were not changed.
- Added an exact-coverage batch schema: 1-8 unique server-selected submission ids, exactly one strict entry per id, the existing verdict fields, strings bounded to 600 characters, at most eight string limits, and no dice fields. Output entries are mapped and parsed through the existing per-action schema before saving.
- Batch prompt sections come directly from the same stable per-action parts that are hashed. Identity covers each action's own inputs; the batch instruction requires independent rulings, but a model may still be influenced by neighbouring text, which is one reason batching remains opt-in. Shared progression and universe sections occur once; submission ids, proposals, compact entities and universe text use the existing fencing helper. Each physical call gets fresh fences; ids/fences/mode/model settings do not change action identity.
- In `evaluateTurnProposals`, the optional path drains authorized take-as-fact audits first, handles suppression/saved rulings before counting, uses no call for zero unfinished actions, the existing per-action call for one, and batches of at most eight for two or more. A ninth action occupies a second batch. Narrator lines retain submission order and exact existing formatting.
- Batch parse exhaustion falls back only for that batch with saved mode `per_action_fallback`; per-action parse exhaustion retains the visible FALLBACK ruling. Transport/auth/timeout/budget errors propagate without fallback. Every admitted operation drains before failure is exposed, and committed siblings remain reusable.
- Updated only the two authorized task checkboxes (8.2 and 8.4) and scoped architecture/call-count documentation. Binding handoff amendments govern the historical dice/lease language in the task descriptions; those descriptions were not rewritten.
- Added a claim on the status board; it remains pending Manager close. Work stayed in the existing local sandbox branch `docs/interview-showcase`; no commit or promotion. Before-images of touched implementation/test/docs/task files are retained under `handoffs/logs/group8b-before/` to isolate this delta from the pre-existing dirty workspace.

### Files changed
- `apps/web/src/lib/ai/gatekeeper-batch-schema.ts` (new)
- `apps/web/src/lib/ai/gatekeeper-batch-schema.test.ts` (new)
- `apps/web/src/lib/ai/roles.ts`, `roles.test.ts`
- `apps/web/src/lib/engine/gatekeeper.ts`, `gatekeeper.test.ts`
- `apps/web/src/lib/engine/turns.ts` (Gatekeeper import and `evaluateTurnProposals` only), `turns.test.ts`
- `apps/web/src/app/stories/[storyId]/settings-actions.ts`, `settings-actions.test.ts`, `model-settings.tsx`
- `docs/docs/architecture/validation-gatekeeping.md`
- `docs/docs/reference/model-roles.md` (call-count discussion only)
- `openspec/changes/model-tiers-and-pass-consolidation/tasks.md` (8.2, 8.4 checkboxes only)
- `handoffs/STATUS.md`, this done note, appended done-notes log, and evidence/before-images under `handoffs/logs/`.

### Gatekeeper calls per turn
Successful first attempts for new unruled actions only; excludes moderation and every other role.

| Unruled actions | Before / switch absent or off | Batch switch on |
|---|---|---|
| 1 | 1 | 1, existing per-action call |
| 2 | 2 | 1 batch |
| 4 | 4 | 1 batch |
| 9 | 9 | 2 batches (8 + 1) |

Unchanged saved actions add no calls in either mode. No default was changed.

### Retry and usage bound
`callStructured` owns the single Zod retry and the usage row for each physical attempt under role `gatekeeper`; no per-action charges are synthesized for batch results. Only `StructuredOutputError` selects per-action fallback. The fallback choice is not stored on the turn. On each turn retry, only still-unruled actions are selected again: **at most two extra batch attempts per retry of each selected batch**, followed, on parse exhaustion, by that batch's existing per-action calls, each with its own retry. With nine entirely unfinished actions there are two batches, so the batch-attempt bound across the whole retry is four. Saved siblings are never re-called merely because another batch failed. This retains the part 1 stale-recovery duplicate-spend tolerance; it adds no lease or cancellation promise.

## Checks
All model/database boundaries were faked; no real provider or database was invoked. Existing gateway tests run unchanged in the full suite and cover its physical-attempt retry/usage policy. Batch adapter/generation tests exercise the real Gatekeeper module with faked gateway/database boundaries; the generation fake parses its supplied Zod schema twice for malformed batches and records each simulated physical attempt. The privacy fake models the unchanged SQL projection; this run does not independently re-execute SQL privacy enforcement.

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Exact-coverage schema | pass | `Gatekeeper exact batch coverage`: accepts 1, 2, 4, 8 in any order; `rejects missing`, `duplicate`, `foreign`, `extra`, `unknown entry`, `unknown root`, `dice`, `limits count`, all four long-string cases; rejects invalid server id sets. |
| Real Gatekeeper batch calls/reuse | pass | `rules %i unfinished actions with %i calls and reuses on retry` covers 0/1/2/4/8/9; `batches only two unsaved actions of four, and shares reuse across modes`; generation equivalents cover 0/1/4/9, same-mode retry and both cross-mode directions. |
| Exactly one failed batch falls back | pass | `falls back for exactly the invalid eight-action chunk and preserves the other batch`: 9 actions, 3 simulated physical batch attempts, 8 per-action fallback calls, 8 fallback-mode rows and 1 batch row, 11 usage records. |
| Parse exhaustion and visible FALLBACK | pass | `falls back after exactly two invalid batch attempts, preserving the per-action soft failure`; `falls back for exactly the invalid batch and keeps visible per-action FALLBACK`. |
| Transport retry, sibling drain/checkpoint | pass | `propagates batch transport without fallback or saves`; `transport fails retryably without fallback or saves, then batches again on retry`; `drains a deferred batch sibling before failure, retains its ruling, and batches only unfinished actions on retry` asserts original error identity and generating status until sibling release. |
| Privacy and narrator order | pass | `keeps private projections fixed and full batch rulings in submission order for narration`: shuffled response order restored by id, full ruling/limits in narrator lines, all 4 public explanations fixed and generated optional fields null. |
| Bypasses/suppression and captured config | pass | `excludes suppression before counting the single remaining action`; `handles take-as-fact before batching only remaining actions`; `makes no calls when every action is suppressed`; `makes no Gatekeeper call when all batch-mode actions are authorized facts`; `keeps the loaded mode for every chunk despite a settings change during generation`. |
| Switch off / absent retains part 1 | pass | All pre-existing Gatekeeper/turn tests and expectations pass unchanged, including `keeps first-generation role, prompts, schema and one usage record per physical call`, saved hash, projection repair, fallback, suppression, bypass and failure-drain checks. Existing mocks were extended to support new batch requests; no existing assertion was changed. |
| Settings/schema | pass | `lets %s set and clear the switch` (owner/GM); `refuses a player and rejects unknown switch values`; `keeps the switch when applying any profile or clearing tier overrides` (all-free, local, reset, fast-free); `preserves a config without passes when the switch field is absent or off`; role config round-trip/resolution and unknown-value/key tests. |
| Hash/prompt coupling and fresh fences | pass | Existing `renders exactly the hashed pre-fence parts, preserving all fields and fresh physical fence ids` plus new `renders all batch content from the individually hashed parts with fresh fences`: expected batch sections derive only from hashed parts and ids; actual rendered prompt/system and each saved input hash must match. |
| Focused files | pass | `npm test -- --configLoader native --pool threads src/lib/ai/gatekeeper-batch-schema.test.ts src/lib/engine/gatekeeper.test.ts src/lib/engine/turns.test.ts src/lib/ai/roles.test.ts "src/app/stories/[storyId]/settings-actions.test.ts"`; exit 0; `Test Files 5 passed (5)`; `Tests 214 passed (214)`; 790ms. |
| Full suite | pass | `npm test -- --configLoader native --pool threads`; exit 0; `Test Files 125 passed (125)`; `Tests 1487 passed (1487)`; 4.05s. No failing files. |
| Typecheck | pass | `npm run typecheck`; exit 0; `tsc --noEmit`; no diagnostics. |
| OpenSpec | pass | `npx --no-install openspec validate model-tiers-and-pass-consolidation`; exit 0; `Change 'model-tiers-and-pass-consolidation' is valid`. |

Final real outputs: `handoffs/logs/group8b-focused.txt`, `group8b-full.txt`, `group8b-typecheck.txt`, `group8b-openspec.txt`.

## Failed or skipped
- Initial focused run: **1 failed / 4 passed files; 3 failed / 208 passed tests (211)**, all in `src/lib/engine/turns.test.ts`. Two cross-mode comparisons reported the new narrator separator as `?` instead of the existing em dash; root cause was PowerShell/Python legacy encoding while inserting the new text. Corrected the affected bytes to UTF-8 without changing existing narrator formatting. A second run still had **2 failed / 209 passed**, because the first correction wrote a Windows code-page byte; the final UTF-8 correction resolved both. The third failure was `handles take-as-fact before batching only remaining actions`: `expected [] to have a length of 1 but got +0`; root cause was a new fixture using an unclaimed action, which is ineligible for authoritative bypass. Gave that fixture an entity id and regenerated its moderation proof. Production bypass eligibility was unchanged.
- An initial local-doc read used `use-server.mdx`, which does not exist. Located and read the installed `use-server.md` instead.
- Builds (web/docs), database/SQL/advisor commands, network, paid/model calls, commits, deployment and default activation were skipped as the handoff directs. No migration, SQL test, gateway, untrusted helper or other excluded source was edited; no files were deleted.
- Browser exercise was not run in this unattended task; the labelled control is implemented, and server-action/schema behavior is tested.
- Independent code review is pending; the Builder has not approved its own work.

## Questions for the owner
- None required for this build. Making batch mode the default remains the owner's later bake-off decision.

## Review
**Reviewer:** Pending a different agent (Codex B) assigned by the Manager.
- No self-review verdict. Review the scoped delta against the handoff and retained before-images; enter ranked findings here or in a linked review note.

## Next
Manager dispatches independent review of tasks 8.2/8.4, then records acceptance and releases the claim. Any desired builds/browser exercise remain Manager/owner follow-up. No default activation is authorized by this build.


## Round 2

**By:** Codex, Builder lane (GPT-6)  **Date:** 2026-11-22  
**Handoff:** `handoffs/2026-11-22-builder-gatekeeper-batch-group8b-round2.md`  
**Finding:** R1 in `handoffs/2026-11-22-done-gatekeeper-batch-group8b-review.md`.

### Result and decision implemented
Done within the fix scope; focused/full tests and typecheck pass. Independent re-review remains pending; this is a Builder return, not review approval.

Root cause of R1: the batch prompt showed sibling proposals without explicitly requiring independent adjudication, while saved identity intentionally covered only each action's own inputs. Implemented the Manager's independent-action contract in the batch-only instruction. Rulings remain independent against the rules, canon and their own entity; combining actions is the narrator's job. No sibling input was added to any hash. A sibling's edit, removal or separate adjudication does not invalidate an unchanged action's ruling. Cross-mode reuse remains unchanged.

The exact added batch-only text is:

> Rule on each action independently, as if it were the only action submitted, against the rules, canon and its own entity. Do not let one action's proposal change another action's verdict, limits or reasoning. Do not refer to other actions in an action's reasoning. How the actions combine is the narrator's job.

Code comments, the architecture docs and this note now distinguish identity from possible model influence. The hash covers only the action's own inputs and shared per-action prompt. Neighbouring text may still influence a model despite the instruction, which is one reason batch mode remains opt-in. Structural tests do not prove real-model semantic independence.

### Files changed in this round
- `apps/web/src/lib/engine/gatekeeper.ts`: batch-only instruction text and its explanatory comment only.
- `apps/web/src/lib/engine/gatekeeper.test.ts`: literal-instruction and frozen per-action prompt regression.
- `apps/web/src/lib/engine/turns.test.ts`: four-action failed-generation/edit/retry regression.
- `docs/docs/architecture/validation-gatekeeping.md`: own-input identity and batch-independence limitation.
- This done note; check output retained in the three `group8b-round2-*.txt` evidence files below.

Hash computation, shared/per-action system prompt, per-action user prompt, schemas, fallback, settings and all other runtime logic are unchanged. The reviewer's files were not edited.

### Tests and real output

| Check | Result | Real output / evidence |
|---|---|---|
| `requires independent batch rulings without changing the per-action request bytes` | pass | Asserts the complete literal independence text in the real batch request, its absence from the per-action request, literal expected per-action user bytes after normalizing fence ids, and the per-action system SHA-256 frozen from the part 1 before-image: `7a1dc1b76c786ed97b584dd3af2d1e6c31144e5974db6afc84546811c2ac6049`. Expected independence text is not produced by the prompt helper. |
| `keeps three independent batch rulings when one sibling action is edited after a failed turn` | pass | Four actions save one batch each at revision 1, then narrator failure leaves the turn failed. Editing one action causes exactly one additional per-action call on retry; its revision 2 has a new hash. Other three saved rows remain exactly equal to their originals with a single revision each, and their narrator lines remain identical. Five total ruling/projection rows. |
| Focused five files | pass | `npm test -- --configLoader native --pool threads src/lib/ai/gatekeeper-batch-schema.test.ts src/lib/engine/gatekeeper.test.ts src/lib/engine/turns.test.ts src/lib/ai/roles.test.ts "src/app/stories/[storyId]/settings-actions.test.ts"`; exit 0; `Test Files 5 passed (5)`; `Tests 216 passed (216)`; 857ms. Output: `handoffs/logs/group8b-round2-focused.txt`. |
| Full suite | pass | `npm test -- --configLoader native --pool threads`; exit 0; `Test Files 125 passed (125)`; `Tests 1489 passed (1489)`; 3.68s. No failing test files. Output: `handoffs/logs/group8b-round2-full.txt`. |
| Typecheck | pass | `npm run typecheck`; exit 0; `tsc --noEmit`; no diagnostics. Output: `handoffs/logs/group8b-round2-typecheck.txt`. |

### Failed or skipped
No test or typecheck failure in Round 2. An initial read-only script extracting the frozen system-prompt digest failed with `SyntaxError: Unexpected token 'export'`: its LF delimiter did not match the retained CRLF before-image. Normalizing source line endings in memory corrected the extraction; no source or reviewer file was changed by that script. All file-editing scripts ran from the project root.

No model/provider calls, network, database commands, builds, commits, deletes or promotion. The reviewer's stronger sibling-sensitive reproducer was left intact and was not rerun: the Manager explicitly chose per-action identity, so its expectation of invalidating an unchanged sibling is superseded by this contract. The new regression asserts the approved reuse behavior through generation instead.

### Questions / next
No owner question or gate. Manager should request independent R1 re-review against this Round 2 handoff and record the resulting acceptance; no Builder self-approval.
