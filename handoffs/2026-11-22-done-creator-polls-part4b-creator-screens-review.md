# Done note: creator polls part 4b creator screens review

**By:** Codex, GPT-6 (Reviewer; implementation author Claude Sonnet 5.5)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-creator-polls-part4b-creator-screens.md`

## Result

Done: scoped correctness review completed; **CHANGES NEEDED**. Passing tests do not cover the UI/service integration defects below. No source, tests, specs, configuration, database or live target changed.

## What was done

- Read project/shared rules, both part 4b handoffs, specified design sections and amendments, three delta specs and tasks 2.3/2.4/3.8.
- Reviewed all named creator screen modules, their tests, the story page additions and user-menu link; traced the called settings, link, poll and profile services. Read relevant SQL function definitions as source only to establish authorization and outcomes; no database commands ran.
- Read installed Next.js guides `01-app/02-guides/server-actions.md` and `data-security.md`, including public action endpoints, serialized returns, client props, closures and refresh behavior.
- Only file written: this review note. Review claim/scope: the creator screens named in the handoff; complete. The handoff restricts writes to the review note, so the shared status board and history log were left unchanged for the Manager.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads` from `apps/web` | pass, exit 0 | `Test Files 138 passed (138)`; `Tests 1770 passed (1770)`; `Start at 19:16:11`; `Duration 4.06s (transform 7.33s, setup 0ms, import 20.99s, tests 8.88s, environment 14ms)` |
| `npm run typecheck` from `apps/web` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics |
| Scoped authorization, data flow, rendering and requirement review | completed by reading | Detailed findings and question-by-question assessment below; no browser or database execution claimed |
| Registry slug boundary test | pass within full suite | Test recursively walks `src/lib/creator` and `src/app`, excludes tests and registry, checks `.ts` and `.tsx` for each registered literal; includes the new creator modules |

## Review

**Reviewer:** Codex, GPT-6, different from the implementation author Claude Sonnet 5.5.

All paths below are repository-relative. Findings are established by reading the actual form/action/service paths; no new reproduction tests were written under this read-only review scope.

### F1 — P1, fix-now: owner/GM cannot approve their own plugins through the screen

`apps/web/src/app/stories/[storyId]/creator-panel-data.ts:128` filters out `member.userId === userId` before building every approval form. `creator-forms.tsx:21` edits only own preferences, and `creator-panel.tsx:22` explicitly directs an owner/GM to approve themselves below. There is no self row below. For a new story with only its owner, all approvals default false, the approval list says "No other members yet", and the owner has no UI path to enable any usable link or poll. Root cause: the approval roster is built as an *other members* roster even though privileged self-approval is authorized. Include the current eligible member or provide a separate self-approval form, still calling only `saveApprovalsAction`. Add a loader/render regression for a sole owner and a GM self row.

### F2 — P2, fix-now: tie/no-vote selection fails when the advertised optional text is left blank

`apps/web/src/app/stories/[storyId]/creator-polls.tsx:133` says the action text defaults to the selected option. The named textarea at line 135 starts empty for a tie/no votes, so a normal form posts `content: ''`. `creator-actions.ts:252` forwards that value because it is defined. `lib/creator/polls.ts:400` validates every defined content value and returns `invalid_content` for empty text; only an omitted value defaults to the selected option. Selecting a radio and pressing Confirm therefore fails until the creator manually copies/types an action. Root cause: optional HTML field semantics and the service's optional property semantics disagree. Omit blank optional content (with a deliberate policy for whitespace), or populate it from the selected option. Test a form containing both a valid option id and an empty content value against the real action/service behavior.

### F3 — P2, fix-now: switching a plugin off removes the control to revoke its existing link

`apps/web/src/app/stories/[storyId]/creator-links.tsx:46` returns early when access is unusable, hiding both rotation and "Switch off". A creator who disables their link plugin, or loses approval while retaining panel access, cannot revoke the credential through the UI. Re-enabling/reapproving can make that same old credential work again. The approved `revokeLink` intentionally needs no plugin access so creators can withdraw links after access loss. Root cause: creation and revocation controls share the creation access gate. Keep revocation available for the user's own link even when creation is unavailable; preserve the access gate for rotation. The account-switch-off case also hides the whole panel by design and is separate from this fix.

### F4 — P2, fix-now: a failed current-poll read is presented as absence and offers creation

`apps/web/src/app/stories/[storyId]/creator-panel-data.ts:78` destructures only `data` and ignores the Supabase `error`. A read failure returns null at line 88, which becomes `pollView(null, 'open')` and displays NewPollForm. If a poll already exists, the UI has hidden its close/cancel/result controls and invites another draft/start attempt, potentially creating a draft followed by an open-poll conflict. Root cause: "could not load" and "no poll" share the same result. Represent unavailable separately and suppress creation until a successful read establishes absence; show a fixed retry message. Cover a query error and a refused/failed settled read. The query's story/creator/turn/entity scope itself is correct.

### F5 — P2, fix-now: known idempotent close outcome receives a generic failure

`apps/web/src/app/stories/[storyId]/creator-messages.ts:100` (`closeMessage`) has no `repeat` mapping, and `creator-actions.ts:216` treats every outcome except `success` as an error. The current `close_creator_poll` in migration `20261123000019_creator_poll_service_fixes.sql:170` returns `repeat` when already closed, including when its initial lazy settlement closes a poll whose deadline has just elapsed. A normal Close click near the deadline, or a second tab's close, therefore reports "Something went wrong and nothing was changed" despite the valid closed result. Map `repeat` explicitly to an already-closed result and an appropriate status. Add a test for that documented outcome. `revokeLinkAction` likewise maps `repeat` text correctly but labels it error; consider consistent idempotent statuses in this fix.

### D1 — P2, owner-decision: first-character-only poll controls are an unapproved functional limit

`apps/web/src/app/stories/[storyId]/creator-panel-data.ts:148` selects only `myCharacters[0]`. Other controlled characters have no poll controls or selector, even if they have an existing poll. `creator-polls.tsx:166` names the displayed character, but does not explain that other controlled characters are unsupported or offer a choice. This is safe with respect to control authorization, but the Builder explicitly left the limitation as an owner question; it is not an approved requirement reduction. Recommend a controlled-character selector. If the owner accepts the first version, state the limit on screen and record acceptance before closing task 2.4/3.8.

## Assessment of the handoff questions

1. **Identity and crafted direct calls:** all ten exported actions (the account switch plus nine story actions) call `requireUser()` themselves. The actor is always `user.id`; there are no identity-bearing bound arguments or inline action closures. Unknown identity/role fields are rejected by strict form schemas. Story/member/poll/entity/turn identifiers remain untrusted. Account action targets only the session profile. Own-settings action reaches only `saveOwnPluginSettings`; approval action reaches only `saveCreatorApprovals`, whose service-only RPC requires current owner/GM membership and a target in that story. A player cannot approve themselves or another member. Draft/start/close/confirm check plugin access and scoped ownership/control through services/RPCs. Cross-story or other-creator poll ids are refused with the same poll answer. Cancel/revoke deliberately permit withdrawing one's own resources after loss of access; they cannot target another creator.

2. **Settings versus approvals:** separation is correct, with F1 making authorized self-approval inaccessible. The screen's `usable` and reasons come directly from `getCreatorAccess`; `approved` is read from parsed protected settings, not inferred from role or preferences. `getCreatorAccess` returns only an allowed flag/reasons, not a separate approved field. Owner/GM see others' requested and approved booleans, names, roles and user ids needed to target approvals; no defaults or arbitrary member JSON are sent for those rows. Nonprivileged users get `members: null`.

3. **Panel data:** session-client lookup has four explicit scope filters and selects only the poll id; the subsequent creator service rechecks story and actor. It cannot select another member's poll through this code. RLS helper execution was asserted by the Manager, not rerun here. Query error behavior is F4; other loader service exceptions propagate to Next's error handling rather than becoming a panel message. Current poll JSON is explicitly built in SQL without hashes/GM text. However `poll = read.poll` passes the full creator object at runtime: TypeScript's narrower `PollViewPoll` annotation does not strip `creator_id`, `story_id`, `turn_id`, `entity_id`, `require_sign_in` or `server_time`. These are the creator's own fields and do not demonstrate a private-data leak; an explicit projection plus sentinel test would make the intended client boundary durable, since the service schema is passthrough.

4. **Link token:** `rotateLink` returns raw token once; `creator-link-calls.ts` converts it to a fixed-prefix relative path; the action returns that path only for successful creation. The client holds it in hook state and renders plain code text/copies to clipboard. Subsequent calls post fresh FormData containing only story/kind; previous results are never arguments. No token-bearing hidden input, internal-page navigation, log, error forwarding or server-rendered token prop was found. A full reload loses local state; a router refresh preserves the ongoing first display. Browser origin plus a server-constructed `/viewers/…` or `/overlay/…` path is appropriate and involves no user-supplied redirect. Tokens in the intended viewer/overlay credential URLs are necessary to those routes. No retrieval action exists.

5. **Poll behavior:** services receive story and actor correctly; draft/start/close/cancel/confirm calls match signatures. Locked/generating/validating/published turn UI blocks start/confirm and services remain authoritative. A confirmed submission pointer makes controls read-only; cancelled polls have no confirm. Edited text is forwarded. Tie/no-vote needs radio selection, but F2 breaks its default-text path. Both honest notices are present in creation and confirmation forms; confirmation also warns it is final. The 5-second interval invokes only `router.refresh()`, never resubmits an action. The ensuing server read can intentionally lazy-close an expired poll or cancel one after lifecycle/access loss, so refresh is not literally write-free, but cannot create, start or confirm a poll. D1 covers multiple characters.

6. **Validation/messages:** each action uses strict Zod form shape validation before services, rejects files and duplicate scalar fields, and ignores Next `$ACTION_` metadata. Actual content limits, option uniqueness and duration bounds are also validated in the approved services. The action schemas themselves are looser (e.g. up to 1000 title/content characters); therefore "before any service call" describes shape validation, not all semantic constraints. Internal error strings are replaced with fixed messages; unknown normal outcomes use generic failure. F5 identifies a known outcome that is not actually mapped. No returned message reveals another member's private settings or distinguishes another creator's poll from an unknown poll.

7. **Visibility:** the actual server page calls `showCreatorPanel(getCreatorEnabled(user.id), myRole)` before loading/rendering panel data. Owner/GM/player require account-on; spectators/nonmembers are excluded. Resource use is checked server-side, not just by hidden UI. One explicit service-contract exception: `saveOwnPluginSettings` allows **any current member, including a spectator and an account-off member**, to save inert preferences. A crafted call to `saveOwnSettingsAction` succeeds for them; it grants no usable plugin or approval. This matches the already-approved service's documented behavior but conflicts with the delta spec's blanket "direct mutation requests are denied" spectator scenario. Manager should reconcile the wording/expected boundary; do not claim all spectator writes are denied. Privileged approval writes likewise require role, not the account creator flag. Withdrawals after access loss are intentional exceptions.

8. **Constraint 1:** no new plugin slug literal outside registry, genre/universe/media branch, model call or submission mutation was found in the scoped source. Registry iteration/constants are used. Slug scan covers the new files and passed. Generation outcomes never alter a submission in this change (constraint 4).

9. **Rendering:** titles, option text, character/member names, reasons and URLs render as React text. No scoped `dangerouslySetInnerHTML` or link destination assembled from creator/viewer free text. App navigation is fixed; copied URLs come from generated tokens.

10. **Tests and limits:** actions tests import the real exported functions and mock `requireUser`/services. `uses the signed-in user as actor even if the form carries another id` protects close identity and extra-field rejection. `own settings call only the own-settings service` and `approvals call only the approval service, with the signed-in user as actor` protect service separation. `rejects malformed ids and extra fields before any service call` exercises a mixed selection of actions, but not every action/schema. The link creation test and `never returns the token in a refusal or an error` protect creation and refusal/throw serialization. **No test calls another noncreation result after successful rotation to assert the previous token cannot return; no client-state/postback test exists.** Actor argument assertions exist for close/own settings/approvals/rotation/create+start/confirm and account toggle; standalone start, cancel and revoke are not all independently protected. Sign-out tests cover close/rotate and account toggle, not every action. Role denial is mocked for approvals; no action test proves spectator/cross-story/other-character denial through real services. Outcome mapping is sampled, not exhaustive, hence F5. Pure `pollView` tests protect UI flags and `winnerText`, but never submit the actual confirmation form, hence F2. No `loadCreatorPanelData` tests detect F1/F4 or the runtime DTO surplus. Existing tests also do not render link controls after access withdrawal. Add these regressions with the fix round, not blanket mirror tests.

11. **Task checkboxes:** 2.3 is implemented with passing action tests. 2.4 and 3.8 are checked in `tasks.md` but cannot be considered accepted while F1–F5 and D1 remain. Their checked state records implementation, not review approval. Do not count clipboard, responsive layout, actual server-action serialization or browser lifecycle as walked; acceptance task 4.3 remains unchecked.

## Failed or skipped

- No required executable check failed. Full suite and typecheck passed with the real output above.
- Browser walkthrough skipped: explicitly prohibited dev server in this handoff, no existing browser walkthrough evidence. Clipboard permission/failure behavior, origin composition in a deployed browser, phone layout, details interaction, actual action requests, preservation/reset of uncontrolled inputs across refreshes, token state lifecycle and 5-second refresh timing still require a browser.
- Database/RLS/concurrency execution, build, spec validation, network and model calls not run, as outside or prohibited by this review scope. Database enforcement above is a source trace, not a fresh local proof. Builder's spec-valid claim was not independently rerun.
- No existing `graphify-out/graph.json`; no graph generated because the handoff authorizes only review-note writes. Source review used direct reads.
- Two initial `rg` commands used Windows literal wildcard paths and returned `The filename, directory name, or volume label syntax is incorrect. (os error 123)`; repeated successfully using a directory plus `-g` filters. No review check was abandoned as a result.
- Shared claim/status/history writes skipped to honor the handoff's "Write only the review note under handoffs/" scope. Manager can append the history entry and close the review job.

## Questions for the owner

- D1: accept first-controlled-character-only polling for the initial version (with explicit UI wording), or require a character selector? Recommendation: selector.
- For the Manager to reconcile with the approved service/spec: may spectators/account-off members continue saving inert own plugin preferences, or must the new actions deny them? Current code permits preferences and denies actual plugin use; no approval bypass found.
- The direct RLS current-poll query can remain if F4 is fixed; a list service is not required for correctness. Treat replacing it as a later refactor rather than an owner gate.

## Next

Manager should dispatch a scoped Builder fix round for F1–F5 and regression tests, resolve D1 and the spectator-preference wording, then return the changes for independent review. Browser acceptance remains outstanding. No promotion or gate was cleared by this review.

**Verdict: CHANGES NEEDED.**

## Re-review 1

**By:** Codex, GPT-6 (Reviewer)  **Date:** 2026-11-22. Reviewed Round 2 authored by a different builder model, Codex Terra, as identified by the dispatch. Read the Round 2 builder handoff, the appended Round 2 report, the separate Round 2 done note, current source and new tests. The builder reports label themselves generically GPT-6; this review relies on the Manager's model identification. Only this review note was written.

### Status per finding and Manager decision

| Item | Status | Source and evidence |
|---|---|---|
| F1: privileged self-approval | CLOSED | `creator-panel-data.ts:133` includes self among eligible members; `isSelf` is explicitly set, and `creator-forms.tsx` labels the row `(you)`. A player still receives `members: null`. |
| F2: blank result text | CLOSED | `creator-actions.ts:271` omits empty/whitespace-only content, retaining option id; nonblank content is forwarded without trimming or modification by the action. The existing service defaults omitted content to the chosen option and applies its existing normalization to provided content. |
| F3: revoke after lost approval/plugin-off | CLOSED | `creator-links.tsx` gates only creation on `usable`; switch-off remains rendered regardless of access whenever the panel exists. |
| F4: failed read looks absent | CLOSED | `creator-panel-data.ts:91` detects query errors; the loader catches exceptions and treats refused/null settled reads as `loadFailed`. `creator-polls.tsx` suppresses both creation and existing-poll controls on failure and offers a fixed message/Retry. A successful lookup returning no id still permits creation. |
| F5: idempotent outcomes | CLOSED | `closeMessage` maps `repeat` to already-closed text. Close and revoke actions return `status: 'ok'` for `repeat`. |
| D1 / decision 6: character selector | CLOSED | The server page awaits searchParams and accepts only a scalar candidate. `creator-panel-data.ts:154` resolves that candidate against the current user's controlled list, falling back to its first entry. The selector lists only this list and appears for multiple characters when poll controls exist. |
| Spectator/account-off / decision 7 | CLOSED | All seven nonwithdrawal story actions call private `panelAvailable` with validated story id and session user id before invoking the mutation service. It reads current account capability and membership role, allows exactly owner/GM/player, and fails closed on an exception. Revoke/cancel remain deliberate exceptions. The account settings toggle remains available to signed-in accounts so they can opt in. |
| Decision 8: explicit client projection | PARTLY CLOSED | Top-level and nested poll data are explicitly reconstructed and no arbitrary service fields are spread. One unused allowlisted field remains; see N1. |
| Decision 9: registry-only slugs | CLOSED | Registry-boundary test passed in the full run; it recursively scans the scoped `.ts`/`.tsx` production files under `src/app` and `src/lib/creator`. No new slug literal or genre/universe/media conditional found. |

The sole-owner path is now complete by source trace, assuming the ordinary prerequisites of an enabled account, an existing live open turn and a controlled character: save own plugin preferences, approve the same user's requested plugins in the labelled self row, create the viewer/overlay link once dependencies are approved, then draft/start a poll. Defaults supply a valid duration. No other owner/GM or crafted request is needed. This is a source verification, not an executed end-to-end/browser walk; the new owner test alone does not prove that whole journey.

A player passing the new general panel gate cannot self-approve: `saveApprovalsAction` still calls only the protected approval service with the session actor. Its service-only RPC checks that actor's actual owner/GM role, independently of the target `memberId`. Extra user/creator/role fields remain rejected. No caller-supplied identity enters `panelAvailable`. It is not exported as a server action. The general gate intentionally permits players; it does not replace the approval service's stricter role gate.

Withdrawal exceptions cannot target another creator. Revoke accepts only story/kind, supplies session identity as both creator and actor, and the RPC restricts the selected row accordingly. Cancel accepts story/poll, passes the session actor and the RPC requires matching story and creator before settling/cancelling. Both still authenticate and strictly parse input. These conclusions include reading the existing services/SQL definitions, not new database execution.

The `creatorCharacter` candidate never becomes a poll action argument directly. The server derives the controlled list from `entity.controlledBy === user.id`, validates the selection against that list, and queries with the resolved character id plus story/user/turn filters. New-poll hidden entity/turn fields come from that resolved panel. Start/close/cancel/confirm take the displayed poll id rather than a character parameter; their service/RPC scope and control checks determine the owning entity. A crafted action can target another **owned and currently authorized** poll, independently of the page selection, but cannot gain control by changing a query parameter. The search parameter is not an authorization credential. The selector is a native GET form, so it navigates with the selected scalar value; other current query parameters such as `q` are not preserved by its present form.

### New finding

**N1 — P3, fix-now: projection still sends an unused poll deadline, contrary to decision 8.** `apps/web/src/app/stories/[storyId]/creator-panel-data.ts:170` copies `closes_at` into the client poll object. No creator component or view function reads it: the only other production creator occurrence is its type declaration in `creator-poll-view.ts:15`. The screen shows neither deadline nor countdown. Thus the requested "only what the components render" boundary is not fully met, although arbitrary private/service fields are now excluded. This is a small requirement/data-minimization defect, not a demonstrated credential or other-member data leak. Remove it from the client projection/type, or actually use it in an approved deadline display. Prefer removing it for this scope. Strengthen `projects only rendered poll fields` to assert exact top-level and nested key sets; its current assertion only excludes the string `secret`, so it passes with this surplus field. No other new correctness or authorization finding was established.

### Which regressions protect each fix, and which do not

These statements are based on reading assertions and the passing full run. The Builder reports eight temporary mutation failures and byte-for-byte restorations; this read-only re-review did not independently mutate any source.

| Fix | Test(s) that would fail if its implementation were removed | Limits / removals not detected |
|---|---|---|
| F1 | `includes owner self approval`, `includes gm self approval` fail if self is filtered out again. `hides approval rows from players` fails if player roster hiding is removed. | These loader tests mock settings as null and access as always allowed. They do not render the `(you)` label, exercise the approval action/service end to end, or establish a sole owner's progression from disabled/unapproved to usable. A removed self label would pass them. |
| F2 | `omits blank confirmation text while retaining the selected option` fails if blank/whitespace is forwarded or option id is dropped. Existing `confirm passes the edited text and chosen option` protects a normal nonempty edit. | No new test submits nonempty text with leading/trailing whitespace. Trimming nonempty input in the action would pass the current examples, though source currently preserves it correctly. The service remains mocked, so the new test checks omission at the required boundary, not actual database acceptance. |
| F3 | `retains switch off while creation is unavailable` fails if the early return is restored, or if create is exposed while unusable. | Static rendering, viewer kind only; no actual withdrawal click, overlay case, post-access-change state lifecycle or browser request is exercised. |
| F4 | `distinguishes failed reads from absence` fails if query error handling or refused-read handling is removed; it also checks successful absence. `offers retry instead of poll creation after a read failure` fails if Retry/message or the creation suppression is removed. | No test makes the settled service throw, or tests `outcome: ok, poll: null`; these paths are handled in source. Retry's onClick behavior is not exercised by static markup. The loader tests do not spy on query filters. |
| F5 | `treats repeated close and revoke as normal` fails if either action resumes returning error for repeat; its close message assertion also detects removal of the repeat message mapping. | It checks only status for revoke, not its repeat wording. |
| D1 / decision 6 | `selects controlled characters only` fails if selection always takes the first, or accepts an unknown candidate as the panel character. | Query mock's `eq` methods ignore arguments, so changing the actual query to use the raw candidate would NOT fail this test. No new test renders selector cardinality, tests duplicate query keys/array candidates through the page, or asserts every poll action's entity/poll association. Source trace establishes current correct wiring. |
| Decision 7 | Both cases of `refuses gated actions for %s but permits withdrawals` exercise every gated action and both exceptions; removing the common gate or one action's check makes a valid request reach its mocked service and fails the assertions. | `holdsRole`/`getCreatorEnabled` mocks ignore their arguments. Wrong story/user arguments or an incorrect role allowlist passed to those helpers would NOT be caught. Withdrawal cases assert success but not actor arguments, and do not attempt another creator's resource through real services. Existing identity/service tests plus source trace cover current behavior, not a complete crafted-call integration proof. |
| Decision 8 | `projects only rendered poll fields` fails if the original raw service object is assigned, or planted `secret` keys in option/tally objects are copied. | It is not an exact-shape test, does not plant the usual surplus service identity fields, and misses `closes_at` (N1). |
| Registry constraint | Existing `no file under src/lib/creator or src/app other than registry.ts contains a plugin slug literal` fails on a registered slug literal added to any scanned production file. | Tests are deliberately excluded. This is a literal boundary test, not a full AST proof of all possible dispatch patterns. |

The new loader tests also share mutable state without a beforeEach reset; their present order passes. Avoid claiming isolated state coverage or broader mutation coverage than these assertions establish. None of the missing integration/browser cases above demonstrates an additional current authorization bug.

### Real check output

`npm test -- --configLoader native --pool threads` from `apps/web`: **PASS, exit 0**.

```text
> web@0.1.0 test
> vitest run --configLoader native --pool threads

RUN v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web
Test Files 141 passed (141)
Tests 1789 passed (1789)
Start at 19:25:52
Duration 4.35s (transform 7.54s, setup 0ms, import 23.43s, tests 8.64s, environment 17ms)
```

`npm run typecheck` from `apps/web`: **FAIL, exit 1**, entirely in concurrent out-of-scope files; no creator-screen diagnostic. Exact diagnostic output:

```text
> web@0.1.0 typecheck
> tsc --noEmit

src/lib/engine/dice.ts(90,34): error TS2345: Argument of type '{ id: string; story_id: string; roll_id: string; prior_override_id: string | null; replacement_outcome: string; created_by: string | null; public_reason: string; created_at: string; }[] | null' is not assignable to parameter of type '{ id: string; story_id: string; roll_id: string; prior_override_id: string | null; replacement_outcome: string; created_by: string | null; public_reason: string; created_at: string; }[]'.
  Type 'null' is not assignable to type '{ id: string; story_id: string; roll_id: string; prior_override_id: string | null; replacement_outcome: string; created_by: string | null; public_reason: string; created_at: string; }[]'.
src/lib/engine/dice.ts(108,24): error TS18047: 'rolls' is possibly 'null'.
src/lib/engine/dice.ts(135,88): error TS2345: Argument of type '(this: undefined, [key, value]: [string, unknown]) => { key: string; type: "number"; }[] | { key: string; type: "resource"; max: number; }[]' is not assignable to parameter of type '(this: undefined, value: [string, unknown], index: number, array: [string, unknown][]) => { key: string; type: "number"; } | readonly { key: string; type: "number"; }[]'.
  Type '{ key: string; type: "number"; }[] | { key: string; type: "resource"; max: number; }[]' is not assignable to type '{ key: string; type: "number"; } | readonly { key: string; type: "number"; }[]'.
    Type '{ key: string; type: "resource"; max: number; }[]' is not assignable to type '{ key: string; type: "number"; } | readonly { key: string; type: "number"; }[]'.
      Type '{ key: string; type: "resource"; max: number; }[]' is not assignable to type 'readonly { key: string; type: "number"; }[]'.
        Type '{ key: string; type: "resource"; max: number; }' is not assignable to type '{ key: string; type: "number"; }'.
          Types of property 'type' are incompatible.
            Type '"resource"' is not assignable to type '"number"'.
src/lib/engine/schema-editing-publish.test.ts(56,12): error TS2532: Object is possibly 'undefined'.
src/lib/engine/schema-editing-publish.test.ts(57,12): error TS2532: Object is possibly 'undefined'.
src/lib/engine/schema-editing-publish.test.ts(64,12): error TS2532: Object is possibly 'undefined'.
src/lib/engine/schema-editing-publish.test.ts(65,12): error TS2532: Object is possibly 'undefined'.
src/lib/engine/schema-editing-publish.test.ts(71,12): error TS2532: Object is possibly 'undefined'.
```

No public-route test failed, so the requested conditional rerun was unnecessary. No out-of-scope source was changed. An initial read guessed `creator-render.test.tsx`; the actual file is `creator-render.test.ts` and was subsequently read in full. One silent read probed a nonexistent docs filename; the installed `page.md` was located and its promised searchParams/scalar-or-array contract checked instead. These read-path mistakes did not leave a review item unchecked.

Browser/clipboard/layout/selector navigation/refresh and actual serialized action requests remain **not run**. No database execution, build, spec validation, network/model calls or mutation experiments ran in this re-review. Original scope and promotion limits remain. No remaining owner decision is needed for F1–F5/D1 or spectator/account-off behavior: the nine Manager decisions settle those issues.

**Next:** a small Builder follow-up can remove the unused projected deadline and add exact-key assertions for N1, then return for review. Concurrent jobs own the reported typecheck errors.

**Verdict: CHANGES NEEDED.**

## Re-review 2

**By:** Codex, GPT-6 (Reviewer)  **Date:** 2026-11-22. Read the Round 3 report and inspected its projection, client type and tests.

**N1: CLOSED.** `creator-panel-data.ts` no longer projects `closes_at`, and `creator-poll-view.ts` no longer declares it. The only remaining creator-module occurrence is the deliberately surplus service-response fixture in `creator-panel-data.test.ts`. No new finding.

`projects only rendered poll fields` now compares sorted `Object.keys` arrays with exact expected arrays at all three levels: poll (`id`, `options`, `status`, `submission_id`, `tallies`, `title`, `winning_option`), option (`id`, `text`), and tally (`count`, `optionId`). Any extra enumerable string key on these asserted objects, including one valued undefined, changes the array and fails equality. The fixture contains one option and one tally, both with planted extra fields; the projection uses the same explicit map for every element. This verifies the serialized object-key boundary, not symbol/nonenumerable properties. No source mutation was performed by this reviewer. The Builder's reported temporary deadline restoration failure is consistent with these assertions.

Round 3's inspected changes are the two production files and projection test above, **plus the necessary removal of `closes_at` from the typed fixture in `creator-view.test.ts`**, explicitly reported in Round 3. Compared with the source previously read, no other behavior change was found. The four files have the latest creator-module modification times; the other creator files predate them. An exhaustive historical attribution of every workspace write is unavailable: these creator files are untracked and concurrent unrelated work shares the tree, with no saved Round 2 file snapshot. Thus this confirms the narrow inspected changes and report, not a byte-for-byte workspace-wide historical diff. Only this review note was written during this re-review.

### Checks

Both commands ran from `apps/web` and exited **0**.

```text
> web@0.1.0 test
> vitest run --configLoader native --pool threads

RUN v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web
Test Files 142 passed (142)
Tests 1847 passed (1847)
Start at 19:31:00
Duration 4.35s (transform 8.26s, setup 0ms, import 24.52s, tests 8.83s, environment 16ms)

> web@0.1.0 typecheck
> tsc --noEmit
```

No failures or diagnostics. Browser walkthrough, database commands, build and mutation experiments were not run; they are outside this short review. Previous browser acceptance limitations remain. No owner question, source edit or promotion approval.

**Verdict: APPROVE.**
