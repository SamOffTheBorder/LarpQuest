# Done note: Claude subscription settings and local deployment review

**By:** Codex, Reviewer lane (independent of the Builder)  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-reviewer-claude-route-3a-settings.md`

## Result
Done: completed the scoped review; **CHANGES NEEDED** for preservation of the artist tier and preset input validation.

## What was done
- Read the project/shared rules, both builder handoffs, both rounds of the builder's done note, design D1/D3a/D5/D6, the choosing-models requirement, the named source files and their diffs.
- Traced picker submission, preset application, engine authorization, preflight and documentation claims. Read adjacent engine/helper code only to verify those paths.
- Ran all three authorized checks. Wrote only this review note; no implementation edits, database commands, builds, network/model calls or mutating git commands.
- No existing graph at `graphify-out/graph.json`; generating one was outside the handoff's write scope. Used direct source inspection. No claim/log/handoff edits because the handoff expressly permits only the review note. This note marks the review task complete; Manager closure remains separate.

## Checks
| Check | Result | Real output |
|---|---|---|
| `npm test -- --configLoader native --pool threads "src/app/stories/[storyId]/settings-actions.test.ts"` from `apps/web` | pass, exit 0 | `Test Files 1 passed (1)`; `Tests 44 passed (44)`; duration `480ms`. |
| `npm test -- --configLoader native --pool threads` from `apps/web` | fail, exit 1 | `Test Files 3 failed \u007c 168 passed (171)`; `Tests 8 failed \u007c 2195 passed (2203)`; duration `5.80s`. Details below. |
| `npm run typecheck` from `apps/web` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. |

## Review
**Reviewer:** Codex, Reviewer lane, reviewing the separately authored Builder output.

1. **P2, fix-now — Preset changes the effective picture model when it was selected through the artist tier.** `apps/web/src/app/stories/[storyId]/settings-actions.ts:45` and `:46`. Root cause: `preserveMedia` copies only the three explicit media-role keys and then replaces the entire configuration, dropping `tiers.artist`. Reproduction by source trace: start with `{ tiers: { artist: 'custom/image' } }` and no explicit illustrator, then apply either subscription preset. Before, `resolveModelChoice('illustrator', ...)` selects `custom/image` (`roles.ts:425`); afterwards it selects the legacy illustrator default. This is outside the text-only preset's promised preservation of media settings. Preserve the artist tier (or deliberately materialize its effective selection without changing it) while replacing text choices. Add a regression covering both forms with an artist tier and no explicit illustrator. Existing media-preservation tests seed only explicit media keys and miss this case.

2. **P2, fix-now — Recommended-mix requests bypass effort validation.** `apps/web/src/app/stories/[storyId]/settings-actions.ts:209`. Root cause: the blank/missing-model branch calls `claudeSubscriptionModelConfig()` before inspecting effort. A direct request `{ model: '', effort: 'turbo' }`, or `{ effort: 'turbo' }`, succeeds and replaces the configuration with the recommended mix. It does not store `@turbo`, but it also does not refuse an invalid preset input as requested by review question 4. Validate submitted model/effort values before choosing a branch, including non-string effort fields; define/reject an effort supplied without a model consistently with the disabled UI. Add server-action regressions. For a listed model plus `turbo`, formatting already throws the parser's `Invalid Claude subscription model.` message; an unlisted model returns `Choose a Claude subscription model and effort.`.

3. **P3, fix-later — Picker interaction coverage is incomplete.** `apps/web/src/app/stories/[storyId]/settings-actions.test.ts:92` and `:118`. Root cause: static rendering verifies initialization, and action tests receive already-composed strings; neither executes selecting a model, changing effort or switching providers. A regression dropping effort only in the picker's event/composition path could evade the action tests. Add meaningful interaction coverage or extract and test the actual pure composition helper, including tier fields, Default, clearing, malformed stored strings and switching to OpenRouter/Ollama. This is distinct from the correct currently inspected hidden-value expression.

### Answers to the handoff questions

**1. Exact stored values and composition.** `RoleModelPicker` computes the hidden value at `role-model-picker.tsx:58`; option and effort handlers use the same exported formatter. For narrator the key is `narrator`; for a writer tier the hidden field is `tier.writer`, saved as `tiers.writer` by `settings-actions.ts:155` onward.

| Choice | Value after a successful save |
|---|---|
| Opus, high | `claude-code/opus@high` |
| Opus, Default | `claude-code/opus` |
| Custom full ID `claude-code/claude-opus-5-5` | Exactly `claude-code/claude-opus-5-5` |
| Custom full ID with effort `claude-code/claude-opus-5-5@high` | Exactly that string |
| Switch to an OpenRouter option | That option's ID, with no appended subscription effort |
| Switch to an Ollama option | That option's `ollama/...` ID, with no appended subscription effort |
| Clear / Project default | Hidden value `''`; the action removes that explicit role/tier key, restoring inheritance |

Effort state can remain in React while another provider is selected, but the hidden value ignores it for non-subscription modes. There is no separate submitted effort field for role/tier pickers, so they cannot send effort without a model. Custom strings are submitted unchanged except for server trimming and explicit parsing. Switching back from custom to a recommended subscription model calls `onValueChange(mode)` without composing effort (`:128`), so the parent's unsaved preview state can temporarily differ from the hidden value; the submitted hidden value still includes effort.

**2. Restoring stored values.** `role-model-picker.tsx:43` onward parses subscription IDs defensively. `claude-code/opus@high` selects the Opus option and high effort; its hidden value stays identical. `claude-code/claude-opus-5-5` opens the custom input with the exact full ID; unchanged save preserves it. A malformed stored string such as `claude-code/sonnet@turbo` opens as custom, shows `Invalid Claude subscription model.`, and keeps that hidden value. Submitting it unchanged fails server-side rather than silently repairing or overwriting it; no configuration write occurs. Inspection of `stories.ts:119` confirms stored configuration is returned by cast, so the malformed value can reach this defensive picker path.

**3. Preset write/preservation and authorization.** The preset sets all twelve keys: `premise`, `researcher`, `arc_planner`, `beat_checker`, `character_designer`, `world_builder`, `narrator`, `validator`, `extractor`, `summarizer`, `gatekeeper`, `moderator`. Recommended mix is `claude-code/sonnet@medium` for writer/author roles and `claude-code/haiku@low` for judge/bookkeeper roles (`roles.ts:490`). A listed model plus effort sets the same formatted value for every one; Default omits the suffix. Earlier explicit text overrides are replaced. All tiers and `defaults_version` are removed; removing the artist tier is finding 1. Explicit `embedder`, `illustrator`, `videographer` and the complete `passes` object are preserved, including canon. Absent media keys remain absent. The OpenRouter account key is untouched: only `stories.model_config` is updated.

There is one `updateStoryModelConfig` invocation and one stories UPDATE, with separate reads for configuration and live turn. `stories.ts:241` calls `requireRole(..., ['owner', 'gm'])` before its service-role write; `membership.ts:179` refuses both a missing membership and a disallowed role. `getStory` also checks access. Thus a player or non-member is refused on the server regardless of screen visibility. Tests mock that engine authorization; they are not an integration test of real membership/RLS. The precheck/write turn-lock race is acknowledged in existing comments and is outside this job.

**4. Server model-string validation.** Newly submitted subscription strings for editable text roles and tiers are explicitly parsed before saving (`settings-actions.ts:142`, `:156`); malformed values return the parser message. A valid subscription illustrator is rejected by known text modality or the schema's text-only rule; artist tiers are rejected by the schema. `embedder`/`videographer` are not editable fields in this action, so extra form fields cannot set them. Schema checks reject retained subscription media values as well. Preset inputs have the gap in finding 2; listed-model invalid effort is refused, and out-of-list model input is refused with the selection message rather than the parser message. The fallback action only assigns the exported free-router constant. Other profile/reset actions assign exported preset results. All use the engine schema before their write.

Important concurrent limitation: at the inspected state `modelConfigSchema` did not parse malformed reserved strings for ordinary text keys. The suite's new `roles.test.ts:9` regression failed. Consequently a malformed *retained* hidden/absent form-field value is not guaranteed to be rejected by the global schema. The newly submitted editable-field parser checks above do work. Per the handoff, the concurrent roles implementation is reported rather than judged or edited.

**5. Preflight.** `settings/page.tsx:26` checks effective text roles plus premise, including inherited tier selections, then lazily imports preflight only if at least one resolves to subscription. It awaits `/health` on the server and passes an unavailable step into `ModelSettings`; the browser makes no health request. `deployment-preflight.ts:119` onward catches unreachable/invalid responses with a two-second abort and returns unavailable. Missing bridge variables use URL `http://127.0.0.1:8791` and optional token (`env.ts:62`); health needs no token. Therefore bridge-down and missing-bridge-variable cases still render with an alert, assuming the app's other required environment variables are valid. A story with no subscription text role skips both import and health check. The lazy import avoids the earlier eager client-environment parsing failure described in Round 2. These conclusions are static inspection; this review made no health/network call and no live page-render probe.

**6. Constants and engine constraint.** New subscription option labels/IDs and effort levels come from `CLAUDE_CODE_MODELS`/`CLAUDE_CODE_EFFORTS`; composition and prefix detection use exported helpers. No new inline subscription grammar or effort/model list appears in these screens. The screen still contains a pre-existing custom example `anthropic/claude-sonnet-4.5` in `model-settings.tsx`; it is not newly introduced by this job. The inspected logic branches on roles, tiers, providers and modality for picker eligibility; no genre/universe/media-type engine dispatch branch was introduced by the settings work.

**7. Documentation claim audit (`local-deployment.md:69`–`:75`).**
- Local subscription, installed/signed-in Claude program, helper and session token: launcher token/setup at `storyforge-local.bat:123` onward; helper program execution/allow-listed environment at `claude-bridge.mjs:48` onward; design D3a supplies the recorded subscription sign-in evidence. At this inspection the launcher contains a token-generation line and a no-token guard; its separate repair is concurrent. The docs sentence remains correct after a fix that generates and propagates a token and makes tokenless startup fail. Merely refusing tokenless startup would not by itself prove the launcher passes a token. No launch was run here.
- Choosing Recommended mix or model/effort and individual text tiers/roles: `model-settings.tsx:186` onward, `RoleModelPicker`, `roles.ts:490`. Default omits `--effort` (`claude-bridge.mjs:49`), leaving the program default; explicit roles precede tiers (`roles.ts:423` onward).
- Usage-limit message and retry/submissions: helper maps recognized limit errors to 429 (`claude-bridge.mjs:83`); gateway maps 429 to the clear subscription message (`gateway.ts:233`). `turns.ts:1030`–`:1073` implements failure and retry while retaining submissions. This is conditional on the helper recognizing a usage-limit response, not a live demonstration.
- Zero cost/spend accounting: helper usage contains token counts and no cost (`claude-bridge.mjs:59`–`:66`); gateway defaults absent cost to zero (`gateway.ts:140`). Caps therefore do not measure subscription consumption; existing accumulated spend can still cause budget admission to reject a call (`gateway.ts:529`, `:811`). The sentence does not promise bypass of all caps.
- Embeddings/images/video exclusions: schema's text-only subscription checks (`roles.ts:216`) and OpenRouter embedding call (`gateway.ts:681` onward). These providers still need their separate configuration.
- Memory search skipped without an OpenRouter key: `turns.ts:1439` onward and `memory/retrieval-policy.ts:3` implement this for an embedder requiring OpenRouter. **The docs sentence is broader than the predicate:** an embedder identified as a local route does not take this skip. Current embeddings are OpenRouter-based, and this implementation is another builder's scope; qualify the sentence as applying to an OpenRouter embedder if local embedding configurations are supported. No new scoped blocker assigned for that caveat.
- Residual folder/date/model/email context and possible repetition: design D3a's measured evidence; helper `HOST_INSTRUCTION` (`claude-bridge.mjs:12`) is appended at `:44`. The warning accurately admits the model can still repeat the details. This review did not repeat the paid probe.

**8. What the current tests catch.**
- Dropping effort from an already-stored listed value: `renders a saved listed model with its effort selected and keeps unlisted IDs custom` checks the hidden full string and selected effort. `saves %s only for narrator` catches the action dropping `@high` from submitted text. Neither exercises the user's select/change sequence; a composition-only interaction regression can escape (finding 3). Tier subscription effort is not specifically covered.
- Overwriting an explicit illustrator: both `preserves media and switches with preset %o` cases fail. They do not catch dropping `tiers.artist`.
- Allowing a player to apply the preset: `refuses a player` fails if the action bypasses the mocked engine authorization. A real-engine authorization regression is outside what that mock proves; non-member and GM subscription-preset cases are not explicitly tested here.
- Storing narrator `claude-code/sonnet@turbo`: `rejects an invalid custom Claude value with the parser message` fails. It does not cover invalid tier, preset model/effort, retained malformed values, or malformed stored rendering. Broader roles validation currently has the separate failing test reported below.

## Failed or skipped
Full suite failures at the time of the run (concurrent jobs named by the handoff; no fixes attempted here):

```text
FAIL src/lib/ai/api-key.test.ts > resolveStoryApiKey > throws a fixed error when stories lookup fails
AssertionError: promise resolved "{ key: 'platform-key', …(1) }" instead of rejecting
at api-key.test.ts:124:48

FAIL src/lib/ai/api-key.test.ts > resolveStoryApiKey > throws a fixed error when story_members lookup fails
AssertionError: promise resolved "{ key: 'owner-secret', source: 'owner' }" instead of rejecting
at api-key.test.ts:124:48

FAIL src/lib/ai/claude-bridge.test.ts > Round 3 review regressions > requires a token unless tokenless use is explicitly allowed
TypeError: startupPolicy is not a function
at claude-bridge.test.ts:145:28

FAIL ... > settles and cleans up even if a child never closes
AssertionError: expected false to be true // Object.is equality
at claude-bridge.test.ts:157:21

FAIL ... > pauses the child on backpressure until drain
AssertionError: expected "Mock" to be called at least once
at claude-bridge.test.ts:166:19

FAIL ... > retains failed result usage
AssertionError: expected undefined to deeply equal { prompt_tokens: 7, …(2) }
Expected: { completion_tokens: 3, prompt_tokens: 7, total_tokens: 10 }
Received: undefined
at claude-bridge.test.ts:176:40

FAIL ... > fails when an earlier stream result is an error
AssertionError: expected 200 to be 502 // Object.is equality
at claude-bridge.test.ts:182:24

FAIL src/lib/ai/roles.test.ts > Claude subscription model configuration > rejects malformed reserved role and tier values at their field paths
AssertionError: expected true to be false // Object.is equality
at roles.test.ts:9:30

Test Files  3 failed | 168 passed (171)
Tests       8 failed | 2195 passed (2203)
```

Files were changing concurrently: later helper inspection already showed changes corresponding to some failing regressions. These results describe the actual single run, not the final state of other builders' jobs. No speculative reruns of their work were performed. Docs/web builds, database checks, UI interaction and live launcher/helper/model probes were skipped as prohibited/outside scope. Builder-reported before-change failures and docs build were read, not independently reproduced. No paid calls were made.

## Questions for the owner
- None. Both fix-now findings can return to the Builder through the Manager without a new design decision.

## Next
Manager should hand findings 1–2 and their regression cases to the Builder, then request independent re-review. Add picker interaction coverage when practical. Reconcile and rerun the full suite after the concurrent roles/API-key/helper jobs finish; do not cite the earlier Builder green suite as this review's result.

**Verdict: CHANGES NEEDED.**

## Re-review 1

**By:** Codex, Reviewer lane  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-reviewer-claude-route-3a-rereview.md`

**Result:** Done. All three earlier findings and the documentation correction are fixed as the Manager decided. No new scoped findings. This section supersedes the earlier CHANGES NEEDED verdict for the settings work.

The re-review handoff was absent on initial reads and appeared during inspection; it was then read in full. The missing-file question is resolved and requires no reply. Reviewed against the round 3 builder handoff and done note; wrote only this appended section.

### 1. Earlier findings and documentation

| Item | State | Evidence |
|---|---|---|
| Finding 1: artist-tier preservation | Fixed as decided | `settings-actions.ts:46` constructs only `{ tiers: { artist: storedArtist } }` when media preservation is requested. `:47` merges this into the replacement configuration alongside explicit media and passes. No illustrator override is manufactured. |
| Finding 2: preset validation | Fixed as decided | `settings-actions.ts:207`–`:209` reads and validates both inputs before either preset branch or `applyProfile`. Invalid fields return the specified selection message. |
| Finding 3: composition coverage | Fixed as decided | `role-model-value.ts:5` composes submitted strings; `:11` restores picker state. The picker uses these helpers at `role-model-picker.tsx:47`, `:54`, `:73`, `:99`, `:124`. Table tests exercise the Manager's requested cases. |
| Memory-search sentence | Fixed as decided | `docs/docs/architecture/local-deployment.md:73` now limits the missing-key skip to a memory-search model using OpenRouter and says all current memory-search models do. The earlier unconditional claim is gone. |

### 2. Composition and restoration

The moved logic preserves every row of the original stored-value table for both role and tier callers:

- Listed Opus with high composes `claude-code/opus@high`; Default composes `claude-code/opus`.
- Custom full IDs, including an effort suffix, remain exact custom text. Switching to an OpenRouter or Ollama option returns that option's ID without appending the retained subscription effort. Clearing returns `''`, which the action removes from the relevant role/tier key.
- Restoring `claude-code/opus@high` selects the listed Opus model and high effort. Restoring `claude-code/claude-opus-5-5` uses the custom input unchanged. A malformed stored subscription string remains custom text unchanged and is still rejected when submitted to the server.

The hidden value and all handlers that combine model and effort now call `composeRoleModelValue`; no second model/effort composition remains in a picker handler. Custom typing/toggling passes custom text directly, which is exactly the helper's custom branch. Option generation still calls the exported formatter for model-only option IDs; that is not a duplicate submitted-value implementation. The earlier custom-to-recommended callback mismatch is fixed at `role-model-picker.tsx:124`: both the callback and hidden value include the current effort. `TierModelPicker` continues to delegate to this same picker, so the helper is used for tier fields too.

### 3. Preset validation and successful requests

At `settings-actions.ts:209`, the checks reject non-string/non-null values, non-empty model IDs outside `CLAUDE_CODE_MODELS`, non-empty effort values outside `CLAUDE_CODE_EFFORTS`, and effort with an empty/missing model. Validation occurs before configuration construction, reads of the target story, or the engine write. The caught error is exactly `Choose a Claude subscription model and effort.`. Each refused case therefore writes nothing; the tests assert `state.saved` remains null.

A missing/blank model with missing/blank effort still selects the recommended mix. A listed model with high still sets all text roles to that model with `@high`; both success paths are covered by the media-preservation and artist-tier cases. A listed model with blank/missing effort omits the `effort` property at `:214`; formatting produces no suffix, and the preset applies it unchanged to every text role. There is no dedicated action test for this last Default-preset case; the inspected implementation and helper's Default test support the result. This is not a remaining violation of the round 3 decisions.

### 4. Artist tier, other configuration, and invalid stored data

Both subscription preset forms pass `preserveMedia = true`. They retain `tiers.artist` exactly as stored, discard every other tier, retain an explicit illustrator if present, and preserve embedder, videographer and all pass switches. The artist-tier tests also assert no explicit illustrator appears. Explicit illustrator continues to take precedence when both it and the artist tier exist.

An invalid subscription string in `tiers.artist` is copied into the candidate configuration but cannot be written successfully: the real `updateStoryModelConfig` validates with `modelConfigSchema` before constructing the database UPDATE (`stories.ts:249`). The current schema rejects subscription artist tiers by modality/prefix (`roles.ts:245`–`:249`) and malformed subscription values by parser (`:219`–`:224`). The action catches that refusal. This is a static trace through the real engine; the action test's engine mock does not perform schema validation. The earlier concurrent global-schema parsing gap is now fixed in source as well, and its suite passes in the final full run. No database call was made to demonstrate this.

### 5. Regression coverage and actual checks

| Fix | Test that detects removal |
|---|---|
| Preserve artist tier in both forms; remove text tier; keep effective picture model | `preserves artist tier for preset %o`, `settings-actions.test.ts:92`; two cases. |
| Validate blank-model effort, missing-model effort, unknown model/effort | `rejects invalid preset fields %o`, `settings-actions.test.ts:100`; four cases, each asserting the exact refusal and no save. |
| Refuse non-string model/effort | `rejects non-string %s`, `settings-actions.test.ts:104`; both fields. |
| Keep explicit media and pass switches; preserve successful forms | `preserves media and switches with preset %o`, `settings-actions.test.ts:117`. |
| Restore and compose every effort/Default | `composes and restores a listed model with effort %s`, `role-model-value.test.ts:6`; six cases. |
| Same composition for tier value | `composes a writer tier through the same stored value`, `role-model-value.test.ts:12`. |
| Preserve full custom IDs and malformed stored text | `preserves custom or malformed value %s`, `role-model-value.test.ts:16`; three cases. |
| Provider switches/clearing have no subscription suffix | `does not append effort to %s`, `role-model-value.test.ts:22`; OpenRouter, Ollama and empty. |

The pure tests detect helper behavior regressions and static rendering still checks initialization. They do not execute the React callback sequence, so removing only a helper call from a handler could evade them; direct inspection confirms all required call sites currently use it. The Manager explicitly chose the pure-helper approach for this round, which has been delivered. The docs wording was checked by reading it, not a new automated test. No mutation testing or implementation edits were performed.

| Command from `apps/web` | Result | Real output |
|---|---|---|
| `npm test -- --configLoader native --pool threads "src/app/stories/[storyId]/settings-actions.test.ts" "src/app/stories/[storyId]/role-model-value.test.ts"` | Pass, exit 0 | `Test Files 2 passed (2)`; `Tests 65 passed (65)`; duration `3.39s`. |
| `npm run typecheck` | Pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. |
| Full suite, initial run alongside the other verification commands | Fail, exit 1 | `Test Files 1 failed \u007c 172 passed (173)`; `Tests 1 failed \u007c 2236 passed (2237)`; duration `9.32s`. Exact failure below. |
| `npm test -- --configLoader native --pool threads`, repeated alone after that failure | Pass, exit 0 | `Test Files 173 passed (173)`; `Tests 2237 passed (2237)`; duration `5.77s`. |

```text
FAIL src/lib/ai/claude-bridge.test.ts > Round 3 review regressions > settles and cleans up even if a child never closes
Error: Timed out waiting for fake process
  at eventually src/lib/ai/claude-bridge.test.ts:35:9
  at src/lib/ai/claude-bridge.test.ts:159:74
```

The repeat was justified by this failure. It passed without edits from this Reviewer. Running verification concurrently may have affected timing, but the root cause of the first timeout is not established; it is reported, not silently reclassified as passing. The bridge test is outside the settings fix scope. The Builder's before-fix failures and docs build were read as recorded evidence, not rerun. Builds, live UI, network/model calls and database commands were skipped as the re-review brief directs.

### 6. Acceptance and next step

No remaining scoped blocker prevents acceptance of task 2.4's settings half and task 2.5 across these rounds. The initial timeout is a reported broader-suite reliability observation; the final full suite is green. This verdict does not accept the separate story-creation half, other route implementation jobs, or live promotion. No gates or task checkboxes were cleared. Manager can record acceptance and reconcile those separate jobs. No owner questions remain.

**Verdict: APPROVE.**
