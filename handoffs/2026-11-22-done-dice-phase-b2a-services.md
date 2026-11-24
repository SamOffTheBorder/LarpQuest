# Done note: dice Phase B2a services

**By:** Codex, Builder (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-dice-phase-b2-services.md` (B2a split note), with Manager redispatch corrections in this session.

## Result
Done: tasks 2.7 and 2.8 implemented and checked; independent review and Manager acceptance remain pending.

Earlier blockers resolved: migration 021 removed the binding-without-submission refusal (independent review APPROVE; local application reported by Manager). The Manager corrected objective length to 1..200, matching the table/RPC; override reasons remain 1..500. No Builder database command was run.

## What was done
- `apps/web/src/lib/engine/dice.ts` (new): free rolls, configured binding checks with optional submission, exact-head outcome overrides, effective resolution settings, single-roll and list reads, typed safe errors, and one receipt projection boundary. Reuses the existing `dice-random.server.ts` adapter without modifying it.
- `apps/web/src/lib/engine/dice.test.ts` (new): validation-before-crypto, actor/seed/result spoofing, role/entity authorization, bounds and limits, canonical requests, lost responses, concurrent candidates, conflict/error handling, immutable field/config snapshots, pinned settings, and hidden/override projection across all four roles.
- `apps/web/src/lib/engine/stories.ts`: additive `getStoryDiceSettings`, `setStoryResolution`, and `setStoryDiceHiddenAudience`. Registry validation precedes resolution writes. The resolution RPC checks role, pin, and turn state atomically. Audience updates use the existing settings read/merge/write pattern with owner/GM authorization.
- `apps/web/src/lib/engine/stories.test.ts`: additive settings tests and RPC mock support. Covers validation before RPC, normalized config, clearing, pinned/read-only settings, older/default none, active-turn refusal, owner/GM audience updates, rejected player/spectator/nonmember writes, and preserved unrelated turn_config keys.
- `apps/web/src/app/stories/[storyId]/settings-actions.ts` and its test: additive resolution/audience actions using `requireUser().id`; safe action errors; revalidation; malformed JSON and spoofed actor form-field coverage.
- `openspec/changes/dice-roll-system/tasks.md`: checked only 2.7 and 2.8. These checkmarks mean implemented, not independently approved. Did not change 2.4 or 2.6.
- `handoffs/STATUS.md`: updated this worker's claim. This note replaces the earlier blocker note; the history log retains the chronological entries.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Focused B2a tests | pass | `npm test -- --configLoader native --pool threads src/lib/engine/dice.test.ts src/lib/engine/stories.test.ts "src/app/stories/[storyId]/settings-actions.test.ts"`: Test Files **3 passed (3)**; Tests **96 passed (96)**; exit 0, 19:30:39. |
| Full suite, final run | pass | `npm test -- --configLoader native --pool threads`: Test Files **142 passed (142)**; Tests **1847 passed (1847)**; Duration 4.76s; exit 0, 19:31:10. |
| TypeScript, final run | pass | `npm run typecheck`: `> tsc --noEmit`, no diagnostics, exit 0, final run alongside the full suite. |
| OpenSpec, after task checkmarks | pass | `npx --no-install openspec validate dice-roll-system`: `Change 'dice-roll-system' is valid`, exit 0. `--no-install` prevents registry access. |
| Database/SQL integration | skipped | Explicitly prohibited for B2a. Service tests use a fake Supabase client; prior SQL evidence belongs to the schema author/reviewer and Manager. |
| App build | skipped | Explicitly prohibited by this handoff. |
| Independent review | pending | Builder did not self-review, self-approve, or spawn a reviewer. Return to Manager for a different author/model. |

### Named coverage highlights
- `requires objective within 1..200`; missing objective, unknown check, missing field, none model, pool overflow, oversized modifier JSON, and missing pinned schema field all refuse before crypto draws.
- `rejects actor, seed, modifier and outcome request injection`; free rolls cannot carry an objective.
- `records server-computed binding check with no submission`; `refuses a second attached binding check before drawing if already visible`; `discards candidates when RPC reports a binding conflict`.
- `recovers a committed lost response with no new draws despite changed fields and turn state`; canonical notation replay and changed-input conflicts; current-role denial after demotion.
- `returns only the stored receipt when concurrent requests both prepare candidates`: candidates [3] and [17], one stored receipt, both responses [3], two candidate draws. This is a mock of the established RPC replay contract, not a live database concurrency test.
- `projects hidden roll and public reason for owner/gm/player/spectator`: exact hidden projection keys are kind/id/createdAt/events; protected fields absent. Full receipts show original and effective outcome with override history. `all_members` uses the stored audience.
- Resource-component pool snapshots, numeric standalone snapshots, exact pinned-version reads, defaults for an older missing model/config, Unicode objective limits, safe DR403/404/409/422/429 and unexpected database errors.

## Public function signatures and next-page calls
All service functions are server-only. A future server action must call `requireUser()` and pass that verified ID as `actorId`; request data never supplies actor identity or a random source.

```ts
// dice.ts
freeDiceRoll(storyId: string, actorId: string, input: FreeRollRequest): Promise<DiceReceipt>
configuredDiceCheck(storyId: string, actorId: string, input: ConfiguredCheckRequest): Promise<DiceReceipt>
overrideDiceRoll(storyId: string, actorId: string, input: DiceOverrideRequest): Promise<DiceReceipt>
getDiceRoll(storyId: string, actorId: string, rollId: string): Promise<DiceReceipt>
listDiceRolls(storyId: string, actorId: string, turnId?: string): Promise<DiceReceipt[]>
getDiceResolutionSettings(storyId: string, actorId: string)
// -> { model, config, readOnly }

// stories.ts
getStoryDiceSettings(storyId: string, actorId: string)
// -> { model, config, readOnly, hiddenAudience }
setStoryResolution(storyId: string, actorId: string, model: string | null, config: unknown): Promise<void>
setStoryDiceHiddenAudience(storyId: string, actorId: string, audience: string): Promise<void>

// settings-actions.ts; same signatures as existing form actions
updateStoryResolutionAction(storyId, previousState, formData): Promise<SettingsActionState>
updateStoryDiceAudienceAction(storyId, previousState, formData): Promise<SettingsActionState>
```

Request shapes:
- Free: `{ turnId, requestId, notation, entityId? }`; entityId defaults to null. No check, outcome, modifier, binding, hidden flag, submission, seed, actor or objective is accepted.
- Configured: `{ turnId, requestId, entityId, checkKey, difficulty, objective, submissionId?, hidden? }`; submission defaults null, hidden defaults false, binding always true. `difficulty` is easy/standard/hard/extreme. Only the registry supplies numeric target, field snapshot, modifier, faces, hits and grade.
- Override: `{ rollId, expectedHead, outcome, reason }`; expectedHead is the currently displayed `overrideHead` or null. Outcome is one of the five generic registry grades. A stale head receives a typed conflict from the RPC.
- Settings form fields: `resolutionModel` and JSON `resolutionConfig`, or `hiddenAudience`. Selecting `none` with `{}` disables resolution; the service also supports clearing standalone columns with `(null, null)`.

For tasks 3.1–3.5, use `getStoryDiceSettings` to populate model/catalog configuration, `listDiceRolls(..., turnId)` for the turn panel and chapter's turn, the three mutation services from authenticated server actions, and the two settings actions above. Narrow on `DiceReceipt.kind` before reading receipt fields. Persist one client UUID per intended roll request and reuse it after transport uncertainty; reloads/read animation must not request another roll. Override reasons are public even when the roll is hidden.

## Implementation choices and limits
1. **Idempotency:** server key is actor ID + colon + normalized client UUID. SHA-256 covers a recursively key-sorted encoding of normalized request fields, story ID and operation kind; faces and mutable field/config values are excluded. Free notation is canonicalized, optional defaults made explicit, objectives trimmed, and request UUIDs lowercased. This lets a replay recover the original receipt after sheet/config/turn changes. Replays still require current membership and the appropriate role. Internal request keys/hashes are not serialized in receipts.
2. **Concurrent/unknown commits:** a committed replay found by lookup consumes zero new draws, including when the prior response was lost. Two in-flight requests can both miss the lookup and draw candidates; the existing RPC's turn lock/replay contract selects the durable receipt. Conflicting/refused candidates are discarded without returning or logging faces. A zero-draw guarantee across concurrent misses or an invisible in-flight commit would require a reservation API, outside B2a. Transport errors instruct reuse of the same request ID.
3. **Registry dispatch:** no model-slug branch. A pure dry preparation using minimum valid faces validates registry pool bounds and snapshot JSON size before crypto; only the second registry invocation uses `secureRandomSource`. Neither source nor seed is request-controlled. The dry source is not a seeded production RNG and no dry receipt is persisted/returned. Modifier byte measurement includes JSONB-style separator spaces for the SQL 8192-byte bound.
4. **Schema authority:** the private `effectiveSettings` helper inside dice.ts reads the exact pinned version's model/config/schema through the service client; it never follows latest. For standalone entities, which have opaque data and no universe entity schema in the existing storage model, a small private helper infers only number and `{current,max}` resource definitions from server-loaded entity values. The registry still resolves the exact configured entity type/key/component and rejects missing/wrong/nonfinite values. This is an implementation choice for independent review, not a new persistent schema format; no client-supplied schema is accepted.
5. **Projection/errors:** one private `projectRoll` constructs all client receipts using an explicit allowlist, including public event and override allowlists. Hidden gm_only viewers receive event-only markers and no override payload. Every roll-returning operation uses this boundary and rechecks membership; unexpected/SQL errors become safe DiceServiceError messages with no database text/cause attached.
6. **Settings:** resolution writes rely on the existing atomic RPC for permissions/pinning/live-turn rules. Audience writes intentionally follow the existing owner/GM settings read/merge/write path, preserve other dice/turn_config keys, and affect only future database snapshots. Like the existing settings path, simultaneous writes to turn_config can overwrite each other's merged copy; no new atomic settings RPC was added.
7. **Bounds/differences:** objectives are trimmed, nonempty 1..200; reasons trimmed, nonempty 1..500. Unicode code points are counted as PostgreSQL does; NUL is refused before crypto. The superseded instruction's objective maximum 500 was corrected by the Manager to 200. No other numeric/enum instruction mismatch was found requiring a different applied-database bound. SQL permits a generic lowercase outcome slug, whereas this generic service accepts the five design/registry outcome grades; callers cannot invent a replacement grade. SQL does not require an objective or binding=true for every configured check, but this service requires both as directed. SQL checks submission story/turn; the service additionally checks the attached entity matches. These are deliberate server responsibilities, not changes to the database.
8. **Integration boundary:** no UI, narrator/validator/turn pipeline wiring, automatic plans, universe writes, migration, or database type edits. The existing crypto adapter is reused. B2b owns universe create/version/fork validation/copy tests and future helper replacement.

## Failed or skipped
Final required application/spec checks pass. Earlier attempts are reported rather than erased:
- Two test invocations were accidentally run from the repository root after appending files; both exited 1 before running tests: `npm error code ENOENT`, `Could not read package.json ... C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest\package.json`. Both were rerun from apps/web successfully. No package file was created.
- Initial typecheck exited 1 on this new dice module's nullable query arrays and mixed number/resource flatMap inference (`TS2345`, `TS18047`). Root causes were generic query data retaining null and TypeScript inferring only the first field variant. Fixed with explicit empty-list handling and the existing `Field` union generic. That run also reported concurrent `schema-editing-publish.test.ts` TS2532 diagnostics; those files were not edited here.
- A later intermediate typecheck exited 1 only on concurrent Sentry work: `src/lib/sentry-scrub.test.ts(3,41): error TS2305: Module '"./sentry-scrub"' has no exported member 'withSentryScrubbing'.` and `(55,56): error TS7006: Parameter 'event' implicitly has an 'any' type.` Left untouched; final typecheck exits 0.
- No Docker, database commands, database reset/push, build, network/model calls, deletes, branch/commit steps or live/hosted writes were performed in this resumed implementation. No independent review is claimed. Shared pre-existing/concurrent changes were preserved; only this job's additive lines and task checkmarks were changed.

## Questions for the owner
- None blocking. Manager should have an independent reviewer check the standalone-schema inference and existing-settings concurrency limitation described above, plus security/replay behavior, before acceptance.

## Review
**Reviewer:** Pending a different author/model, assigned by Manager.
- No Builder self-review or approval. Final tests are implementation verification, not independent acceptance.

## Next
Manager: dispatch independent B2a review against this handoff and the service/tests. B2b proceeds independently; universe files/types and SQL were not touched. After acceptance, hand off pages/controls/tasks 3.1–3.5 using the public calls above. Do not promote/deploy or alter automatic turn generation as part of this return.
