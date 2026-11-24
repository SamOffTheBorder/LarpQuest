# Done note: dice Phase B3a turn panel review

**By:** Codex, Reviewer lane (session dispatched as Sol; author dispatched as Terra per Manager handoff)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-dice-phase-b3a-turn-panel.md`

## Result

Done: independent source review and all three requested checks completed; changes are needed for request recovery and the public audit display. No implementation was changed.

**Verdict: CHANGES NEEDED.**

## What was done

- Read the project/shared rules, Builder brief and amendment, Builder return, D6 and Manager design amendments, dice delta requirements/tasks, accepted B2a signatures and prior findings, scoped production files and tests. Traced action authorization, receipt projection, form lifecycle and page integration against the current services.
- Read the installed Next.js server/client composition and `use server` documentation. Inspected the existing turn-panel behavior and entity-control boundary.
- Wrote only this review note. The narrower handoff permits only this note, so no STATUS claim, task checkmark or separate history-log edit was made. No source mutation tests were performed.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Focused tests, from `apps/web` | pass | `npx vitest run "src/app/stories/[storyId]" src/components/dice-roll-log.test.ts src/lib/engine/dice.test.ts src/lib/engine/resolution-models.test.ts src/lib/rate-limit.test.ts --configLoader native --pool threads`: exit 0; **Test Files 22 passed (22); Tests 204 passed (204)**; duration 1.02s. |
| Full suite, from `apps/web` | pass | `npm test -- --configLoader native --pool threads`: exit 0; **Test Files 152 passed (152); Tests 1910 passed (1910)**; duration 4.63s. |
| Typecheck, from `apps/web` | pass | `npm run typecheck`: `> tsc --noEmit`; exit 0, no diagnostics. |
| Model/tier literal search | pass | `rg -n 'single_die\|dice_pool\|critical_failure\|critical_success\|\beasy\b\|\bstandard\b\|\bhard\b\|\bextreme\b' -g 'dice-actions.ts' -g 'dice-controls.tsx' -g 'dice-panel-data.ts' -g 'dice-roll-view.ts' -g 'dice-roll-log.tsx' apps/web/src`: no matches. Also read the files for embedded check/stat names; none found. |
| Form lifecycle, disclosure boundary, status matrix | read | Findings and question answers below. No browser or real database reproduction claimed. |

The full-suite count is one higher than the Builder return; concurrent test work was declared in the handoff. No requested check failed and no concurrent-work failure required a rerun.

## Failed or skipped

- Browser checks, production build, dev server, database commands, model/network calls and source mutations were not run, as scoped. Passing Vitest/typecheck does not establish browser recovery, screen-reader announcements or production bundling.
- A diagnostic `rg` initially used a wildcard as a Windows file argument and returned `The filename, directory name, or volume label syntax is incorrect. (os error 123)`. Reading/searching the two explicitly named B2a notes succeeded afterward. This was a search invocation failure, not an application/check failure.
- No git mutations, deletes, promotion, live writes or environment-file reads were performed.

## Questions for the owner

- None newly required by this review. The fixes below implement the existing retry/audit requirements. Previously recorded service owner decisions remain with the Manager; this review does not clear them.

## Review

**Reviewer:** Codex Reviewer, independently reviewing the Builder output identified in the handoff.

### Ranked findings

1. **P1 — fix-now: a reload loses an unresolved roll's identity.** `apps/web/src/app/stories/[storyId]/dice-controls.tsx:14` and `:17`. The UUID exists only in component state and every mount generates a fresh UUID. Reproduction by code trace: submit A; the server commits but the response is lost; reload; re-enter/resubmit the same intended roll; the new mount submits B. The service correctly treats B as a new request and can commit a second roll/event. Nothing recovers A or its original inputs after reload. Root cause: idempotency is modeled as the lifetime of a mounted form rather than the lifetime of the unresolved intent. Preserve/recover the pending UUID and submitted input across reload/remount, scoped to actor/story/turn/form, and distinguish retrying that intent from explicitly starting another roll. Add a lifecycle regression for a committed lost response followed by reload and retry. A plain page load currently sends no roll itself; the defect occurs when the unresolved intent is resubmitted.

2. **P1 — fix-now: a throttled retry discards the identity of an earlier possibly committed request.** `apps/web/src/app/stories/[storyId]/dice-actions.ts:48`, `apps/web/src/app/stories/[storyId]/dice-controls.tsx:27`, and `dice-request-id.ts:2`. Sequence: A commits and its response is lost; retry A hits the 60/minute action limit before the service can replay its receipt; the action returns `refused`; the form rotates to B; after the window expires, retrying creates another roll. The action budget can be consumed by invalid requests or overrides without exhausting the 20-roll turn limit, so the database count bound does not prevent this case. Root cause: a refusal of the latest HTTP attempt is treated as proof that the whole unresolved intent never committed. Keep the unresolved identity through pre-service retry refusals until the prior request has been reconciled, or provide an equivalent safe recovery flow. Preserve the mandated rate limit before service work. Cover `unknown -> rate-limit refusal -> retry` in tests; the current pure helper has no history with which to distinguish it.

3. **P2 — fix-now: projection removes the public audit actor and time.** `apps/web/src/components/dice-roll-view.ts:3`, `:6`, and `:20`. Hidden events become reason strings only; full overrides become grade/reason strings only. Receipt creation time is also discarded. Consequently members cannot see who overrode a roll or when, and the hidden marker no longer includes the time/public-event metadata named by the review brief. Root cause: converting audit records to strings erases safe metadata before rendering. The delta requirement "Visible audited overrides and visibility settings" requires a member-visible event with actor, time and public reason, and "Readable and accessible reveal" requires the override audit. Preserve and render those explicitly allowlisted public fields for both projections without exposing hidden grades/faces. Add assertions for distinct actors/timestamps and protected-field exclusion before sharing this projection with chapter readers.

### Answers to the handoff questions

1. **Actions and authorization.** All three derive the actor exclusively from `requireUser()`. For a valid story UUID, each calls `assertWithinRateLimit('dice_request', actorId + ':' + storyId)` before membership, payload parsing and services. Authentication and story-ID validation precede it; malformed story IDs return immediately. Policy is 60/60 seconds, fail-open. Free permits owner/GM/player; check and override permit owner/GM. These role sets match the current service rules. The extra membership read cannot grant authority after removal because services recheck it; it does not add a turn-status restriction that would block a failed-turn override or replay after lock. Nonmember error wording differs safely (`forbidden` here versus service `not_found`).

   Each schema receives a manually constructed allowlist, and each service receives an explicitly reconstructed request: free `{turnId, requestId, entityId, notation}`; check `{turnId, requestId, entityId, checkKey, difficulty, objective, submissionId, hidden:boolean}`; override `{rollId, expectedHead, outcome:replacement, reason}`. Session actor is the second service argument. Arbitrary actor/seed/faces/outcome/target/modifier/binding inputs are not forwarded; free never forwards hidden/objective/submission. Override intentionally accepts only a registry replacement grade. Responses contain only status, fixed messages and a stored receipt ID, never faces, database error text or other members' payloads. `requireUser` is outside the try; authentication/transport rejection reaches the client's catch, which retains the ID.

2. **Request identities/results.** Browser UUID generation uses `crypto.randomUUID`; server validation uses Zod UUID. Within one mounted form, transport errors preserve the ID; `unavailable` and unexpected action errors return `unknown` and preserve it. Success rotates it; validation/role/rate-limit and other service refusals rotate it; free/check conflict is a refusal. Override conflict uses its expected head, not a request UUID. Repeated submissions before a response carry the same ID; the button is disabled while pending. Reload recovery and a refusal after uncertainty remain incorrect (findings 1–2). The helper test alone cannot verify either lifecycle.

3. **Role/status controls.** Server loader: owner/GM open gets free and nonempty-catalog configured controls; player open gets free; spectator/nonmember gets no forms. Locked/generating/validating/published gets no forms; failed gives owner/GM override only. Override additionally requires a full receipt with non-null original outcome. `none` has an empty catalog, so no slug conditional is needed. Player options contain only entities with `controlledBy === userId`, as the current project's character-control model does; services again check story ownership/control and current open status on forged new requests, while replay precedes status checks. Real loader calls deny nonmembers at service boundaries. Tests mock those boundaries and do not prove the entire status matrix.

4. **Registry/constraints.** Keys/labels derive from `model.checks` (there is no separate label field); tier and grade options derive from exported tuples. The notation placeholder `1d20` is a free-notation example, not a model-specific check/stat/dispatch branch. Tuple values and order match the prior documented four tiers and five outcomes; types derive from the tuples. The two dice schemas use the same enum domains, preserving their surrounding validation. Grader agreement test compares observed grades with `OUTCOMES`. With no committed baseline for these new files, this is a current-source/contract comparison, not a historical proof of every byte changed.

5. **Browser projection.** `loadDicePanelData` maps `rollView` over already-authorized receipts. Both branches construct new objects field by field; future protected properties added to a hidden service object are not spread through. Hidden data is currently ID/kind/public-reason strings, with the metadata omission in finding 3. Players receive no check catalog, difficulty/outcome choices, submissions or other controllers' entity options. Full config and field data remain server-side. Raw service-object leakage is not covered by the loader tests (see below).

6. **Log/reveal.** Full receipts show notation, ordered stored faces, modifier source/contribution, total, optional hits/target/difficulty, original grade, effective grade when overridden, and every override reason. Hidden receipts show the marker/public reasons only. Public-reason warning appears on the override form, including hidden receipts. `revealId` starts null and is set only from the viewer's successful roll action; CSS affects stored face text for 500ms, with reduced-motion disabling animation. Final text is immediately present in a polite live region. Neither page loading nor log rendering invokes a roll action; roll calls occur only inside submit handlers. Actual animation/announcement behavior needs a browser. Public audit completeness needs finding 3 fixed.

7. **Override conflict.** Correct by source: a service conflict returns `status:'conflict'` and "The roll changed..."; the form displays it in `role="status"`, refreshes, and reads the next `expectedHead` from refreshed `roll.head`. No error styling is used. Tests assert the action status, but do not exercise the form refresh/head update.

8. **Turn-panel boundary.** The server page loads data and constructs the DiceControls node; TurnPanel accepts a ReactNode slot and renders it. DiceControls imports only type information from the server-only loader and imports actions from a top-level `use server` file, an allowed Next.js boundary. Its log/view imports have no runtime server-service import. No added secret/service client is reachable through ordinary client imports. The slot pattern is valid per installed docs; a production build was explicitly excluded from this review. The turn panel's submission/generation branches and entity-field random-fill controls were not altered by the dice integration; existing tests passed.

9. **Which tests detect the named regressions (read, not mutated):**

   | Regression | Expected detection |
   |---|---|
   | Action forwards client `outcome` | `dice-actions.test.ts`, `authorizes each action for %s`: exact service argument equality rejects extra fields on free/configured requests and checks the override uses `replacement`. |
   | Player may run a configured check | Same action role test, player case; asserts refusal and no check-service call. |
   | Hidden view branch renders receipt | `dice-roll-log.test.ts`, `projects and renders the supplied %s receipt without hidden fields`: planted `PROTECTED` faces must be absent (or mutation causes a receipt-shape error). Named role cases reuse identical supplied projections; service tests separately exercise role projection. |
   | Pure helper rotates on `unknown` | `dice-request-id.test.ts`, `retains uncertain requests and replaces definite results`, fails. |
   | Form rotates in its transport catch, remount loses UUID, or rate refusal follows uncertainty | **No test.** The helper is tested in isolation, not the form/action lifecycle. |
   | Loader forwards raw service objects | **No test.** `dice-panel-data.test.ts:2` always returns `[]` from `listDiceRolls`; all its assertions concern permissions/entities. Direct view tests cannot detect bypassing the view inside the loader. Add nonempty hidden/full loader fixtures with planted protected properties and exact client-projection assertions. |

   Action tests also mock auth and the limiter (necessary unit boundaries), while running the real action. They check the rate key but not call ordering or a thrown rate-limit result. Error-map tests assert statuses; their no-SECRET assertion supplies no secret error text in that parameterized case. No new mutation was run in this review.

10. **Task ticks and part 3b.** 3.1/3.2 describe code now present, but they are not acceptance-ready while these findings remain; 3.2's retry requirement is unmet. Leave Manager acceptance pending rather than treating the ticks as approval. 3.3 is correctly open because chapter wiring is absent. Part 3b can reuse the log and service API after restoring safe audit metadata and adding loader projection coverage; it should not copy the current retry lifecycle. Load chapter rolls by chapter `turn_id` on the server, pass explicit projections and no action callbacks for ordinary chapter display. Settings work should use current owner/GM services, pinned read-only state and verified saved audience; future settings must not rewrite stored receipts. Browser verification remains a separate authorized step.

## Next

Manager: hand off the three fixes and meaningful lifecycle/projection regression coverage to the Builder, then return for independent review. Hold acceptance of 3.1/3.2 and reuse of the incomplete audit shape in part 3b. Browser follow-up should exercise all role/status forms, entity/submission targeting, lost-response reload and throttled retry, stale override head refresh, hidden audit metadata/reasons, reduced-motion reveal and a screen-reader announcement. No owner gate was cleared.

## Re-review 1

**Date:** 2026-11-22  **Reviewer:** Codex, Reviewer lane  **Brief:** `handoffs/2026-11-22-builder-dice-phase-b3a-round2.md`, its seven binding Manager decisions, the Builder note's Round 2 section, and the Manager's re-review request.

**Result:** Done. All three original findings are CLOSED against the amended requirements. No new fix-now or owner-decision findings. **Tasks 3.1 and 3.2 can be accepted** for this scoped implementation; task 3.3 remains open for chapter integration. Browser verification remains outstanding and is not represented as completed acceptance of task 3.6.

### Status per finding

1. **Finding 1 — CLOSED.** `dice-controls.tsx` now captures the submitted strings and creates an intent containing `form`, `requestId` and `values`. `send` synchronously calls `saveIntent` before invoking the action. The storage key includes the current user, story, turn and form. `saveIntent`/`readIntent` wrap storage access and JSON parsing in try/catch. Mount reads a saved intent, replaces the editable form with `PendingIntentView` and performs reconciliation. A retry reconstructs FormData from the saved values and saved ID via `intentForm`; it does not read an editable form. Pending inputs render as a definition list, with no inputs/selects; new forms are not offered until resolution. Readiness/pending disables initial form submission while mount recovery is being established.

   Reconciliation `found` clears the intent, refreshes the log and does not set `revealId`. `missing` keeps it and enables the explicitly named discard button. A failed check keeps it and disables discard until a successful missing check. The lifecycle regression drives the storage functions and real action with the service mocked, ending with one committed in-memory receipt, identical first/retry service arguments, and the original returned roll ID. This is a meaningful regression for the original bug, but does not execute the React mount effect or browser storage.

   The additive `dice.ts:getOwnDiceRollByRequest` validates the request UUID, checks membership through `viewerRole`, then filters by story, `${actorId}:${requestId}` and `requested_by = actorId`. It uses `projectStored`, including its fresh membership and visibility checks. An ID used only by another actor has the same null result as an unused ID under the caller's scope. Current service tests cover own receipt, another member's ID returning null, nonmember refusal and a caller demoted to player receiving a hidden projection. The action derives its actor from `requireUser`, applies the same actor/story rate limit and returns only `found`, `missing` or `unknown`, with no receipt payload. Mount and Check invoke only this read. There is no random source, recording RPC or roll action on that path.

2. **Finding 2 — CLOSED.** Production controls use the new pure `intentResolved`, not the old request-ID rotation helper. Its complete table is:

   | Action status | Resolves the pending intent? |
   |---|---|
   | `ok` | Yes, including receipt replay. |
   | `refused` | Yes: a typed dice-service refusal other than unavailable, including forbidden, not_found, invalid, turn/binding conflict and turn count limit. |
   | `conflict` | Yes in the pure table; the actual action emits this distinct status for override head conflicts, whose form uses head/refresh rather than the pending-roll lifecycle. Free/check service conflicts return `refused`. |
   | `pre_refused` | No. Invalid story/form input, disallowed membership role and the action's rate limit all use this status before a roll service is called. |
   | `unknown` | No. Unexpected errors and service unavailable results retain the request. |

   Transport or sign-in/session failures throw into the controls' catch and leave the saved intent intact; `requireUser` is outside the action try. A thrown membership lookup error also becomes unknown. Reconcile finding the roll and explicit discard after a missing check resolve the intent separately. The table-driven pure test pins every status, and the lifecycle test explicitly covers unknown followed by a throttled retry and then successful replay of the same fields/ID.

   A pre-service validation refusal can indeed freeze permanently invalid inputs: for example, an objective containing only spaces passes browser `required` but fails the trimmed server schema. Retry will correctly resend the same invalid values. This is recoverable through Check: the valid generated request UUID has no recorded roll, so `missing` enables discard and a new editable form. Failed/rate-limited/session-failed checks retain the request until checking is possible; that follows the binding decision. No silent discard or UUID rotation occurs. Corrupted/tampered browser storage is not treated as trusted by the server actions.

3. **Finding 3 — CLOSED.** The page supplies the existing server-loaded member list to `loadDicePanelData`. Its server-only name map uses username or role. The view replaces event/override actor IDs with those labels; unavailable/deleted actors fall back to `Member` rather than a raw ID. Full receipts retain creation time, public events and overrides with actor/time/reason, plus grades only on the visible override branch. Hidden views are constructed only from ID, kind and explicit event actor/time/reason fields. They do not spread receipt/event objects, include an override grade, or pass hidden faces, total, target or objective. The public rolled event provides the hidden marker's occurrence time. No raw audit actor ID is in the client view shape.

   `DiceRollLog` renders every public event and visible override with actor, time and reason, using `<time dateTime=...>` and visible timestamp text. Visible receipts also show their creation timestamp. The formatter includes these audit details in immediate accessible result text. The two-author/two-time test asserts order and both time elements; the hidden fixture checks public reason/time and planted secret exclusion. The new nonempty loader test plants fields on both full and hidden service receipts and verifies neither enters client props, closing the prior loader test gap. Explicit field construction also excludes the other protected hidden mechanics by inspection.

### New behavior and limitations checked

- **Storage contents:** only the current viewer's exact submitted form strings, form kind and generated request UUID are saved. Free intents contain story/turn/entity IDs and notation; configured intents also contain check/difficulty, objective, submission and hidden selection. No service receipt, other member's form, results, member-name map, grades, faces, tokens or credentials is copied into storage. A GM's own hidden-check objective and selections can be private campaign information and are intentionally retained locally as part of that GM's request; this is not a player-visible roll projection. Keys scope restoration to actor/story/turn/form. Storage is not an authorization boundary: the action/session/service checks still apply to altered values.
- **Storage unavailable:** failure is swallowed as explicitly required, and current-mount state/retry still works. Persistence across reload cannot be guaranteed when browser storage is blocked or full. This is the Manager's specified optional-storage behavior, not evidence of durable recovery in that environment. Browser verification should include it.
- **Override and boundaries:** the server/client slot and type-only loader import remain sound. A refreshed override form reads `roll.head`; the new static test pins the hidden expected-head value. It does not simulate router refresh. Reconciliation does not animate a recovered receipt as new; ordinary successful roll actions still reveal only stored faces after refresh. No new model-specific dispatch or client authority was introduced.
- **Tests not claimed:** this review did not repeat the Builder's temporary mutations, add tests, or run a browser/database/build. Session failure handling, mount behavior and the exact write-before-network order were checked in source; the existing lifecycle test exercises the helper/action sequence rather than the full component. Named role log tests still reuse supplied projections; real role projection is separately covered in the service tests.
- The concurrent export functions and export-specific formatter changes are outside this review. Their presence was preserved; none of the requested checks failed in those files.

### Real check output

All commands ran from `apps/web`, with no registry/network invocation requested:

| Command | Result and actual output |
|---|---|
| `npx vitest run "src/app/stories/[storyId]" src/components/dice-roll-log.test.ts src/lib/engine/dice.test.ts src/lib/engine/resolution-models.test.ts src/lib/rate-limit.test.ts --configLoader native --pool threads` | Exit 0: **Test Files 26 passed (26); Tests 229 passed (229)**; start 20:13:10, duration 962ms. |
| `npm test -- --configLoader native --pool threads` | Exit 0: **Test Files 156 passed (156); Tests 1940 passed (1940)**; start 20:13:28, duration 4.80s. |
| `npm run typecheck` | Exit 0: `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. |

No requested check failed; no concurrent-work rerun was necessary. OpenSpec validation was reported by the Builder but was not a requested re-review command and was not rerun. Only this review note was changed.

### Browser follow-up and next

Verify reload restoration and frozen input display; automatic Check never makes a roll; lost-response recovery and throttled retries keep the ID; a whitespace-only objective can be checked/discarded and corrected; storage-disabled behavior; no recovered-result animation; two actors' audit names/role fallback and timestamps on full/hidden rolls; stale override refresh sends the new head; role/status controls, reduced motion and screen-reader announcement. These checks remain unperformed. No new owner questions or gates were introduced. Manager may accept 3.1/3.2 and proceed with part 3b, retaining 3.3 and browser verification as outstanding work.

**Verdict: APPROVE.**
