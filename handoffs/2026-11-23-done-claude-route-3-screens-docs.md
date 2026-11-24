# Done note: Claude subscription route, part 3

**By:** Codex, Builder lane  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-builder-claude-route-3-screens-docs.md`

## Result
Partly done: the Cloudflare environment-variable table and model-string reference are updated; the screens, creation and research changes, and local-deployment section remain unfinished.

## What was done
- Documented `CLAUDE_BRIDGE_URL` and `CLAUDE_BRIDGE_TOKEN` as local-only in `docs/docs/architecture/cloudflare-deployment.md`. Root cause of the safety-test failure: both environment schema keys were absent from the Cloudflare variable table.
- Documented the subscription model-string form and model and effort lists in `docs/docs/reference/model-roles.md`. Evidence: `apps/web/src/lib/ai/roles.ts:466` through `roles.ts:488`; route and media handling in `roles.ts` and `apps/web/src/lib/ai/gateway.ts:681`.
- No picker or preset was implemented: there is no new click path to report.

### Preset inventory
- `apps/web/src/app/stories/new/premise-model-grid.tsx:57` submits `useLocalModelPreset`; `actions.ts:47` and `actions.ts:100` parse it and role overrides.
- `apps/web/src/lib/engine/premise-schema.ts:83` stores the boolean and `:92` the override map; `premise.ts:159` merges them for the draft and `:488` passes both to story creation. The existing override map may provide a path without changing those files; this was not implemented or tested.
- `apps/web/src/lib/engine/stories.ts:47` defines the boolean and `:302` merges its chosen preset with overrides.
- `apps/web/src/app/stories/new/guided-actions.ts:60` selects local/hosted and `:92` stores it. `apps/web/src/lib/research/schemas.ts:169` validates that stored value; `pipeline.ts:36` and `:52` select the stage configuration. `apps/web/src/inngest/functions/run-research-pipeline.ts:98` and `rerun-research-stage.ts:84` pass the stored value through. Legacy local and hosted behavior was not changed.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Cloudflare safety before documentation change | fail as expected | 1 failed, 5 passed: missing `CLAUDE_BRIDGE_URL`, `CLAUDE_BRIDGE_TOKEN`. |
| Cloudflare safety after change | pass | 1 file, 6 tests passed. |
| Full suite | fail | Exit 1; 1 failed, 168 passed files; 1 failed, 2159 passed tests. `turns.test.ts` “skips retrieval without a key and still generates”: `Error: embedding failed` at `turns.test.ts:104`, through `turns.ts:1439`. The handoff says another builder is changing `turns.ts`; it was not edited here. |
| `npm run typecheck` | pass | Exit 0, `tsc --noEmit`. |
| Docs build with `NO_UPDATE_NOTIFIER=1` | pass | Exit 0: `[SUCCESS] Generated static files in "build".` |
| OpenSpec validation | pass | Exit 0: `Change 'claude-subscription-route' is valid`. |
| New behavior tests and before-change demonstrations | skipped | The requested screen, action and creation behaviors were not implemented. |

## Failed or skipped
The screen controls, action, research preset, server-side custom validation tests, complete local-deployment documentation and remaining acceptance checks were not completed. Tasks 2.4 and 2.5 remain unchecked. No independent review was performed. No network/model calls, database commands, web build, dev server, branch or commit were performed.

## Questions for the owner
- None. The Manager should reassign or continue the unfinished scoped implementation; the premise override approach needs verification.

## Review
**Reviewer:** pending, a different agent than the author.

## Next
Complete the handoff's remaining screen, creation, research, documentation and test work; rerun the full suite after the concurrent retrieval change; request independent review.

## Round 2

**Result:** Settings and local deployment documentation implemented; task 2.5 checked, task 2.4 remains open for the separate creation job. Independent review is pending.

- In Model settings, select a Claude subscription model under each text role or tier and set Effort to Default or one of the listed levels. Existing listed selections restore model and effort; full IDs remain editable as custom values. Invalid custom subscription strings show the parser message and are rejected by the server. The artist picker does not offer the subscription group.
- The quick profile offers **Use my Claude subscription for everything**, with Recommended mix or a model and effort. It keeps media overrides and pass switches and uses the existing owner/GM engine authorization. If a configured subscription model is unavailable, the server-side preflight step appears beside the profile.
- Root causes: the picker knew only local and OpenRouter choices, the existing profiles replaced media settings, and the settings action did not explicitly parse subscription strings before its write.
- Changed `role-model-picker.tsx`, `model-settings.tsx`, `settings-actions.ts`, `settings-actions.test.ts`, `settings/page.tsx`, `docs/docs/architecture/local-deployment.md` and the task checklist. No `roles.ts` export was added. Story creation and research files were not edited in this round.
- Documentation evidence: launcher token and helper startup `storyforge-local.bat:124` and `:127`; model and effort selection `apps/web/src/lib/ai/roles.ts:467` and `:490`, and settings controls `model-settings.tsx`; usage-limit error `gateway.ts:233`; no cost in helper usage `apps/web/scripts/claude-bridge.mjs:56` and gateway zero default `gateway.ts:126`; media exclusions `roles.ts:217` and embedding path `gateway.ts:681`; memory skip `apps/web/src/lib/engine/turns.ts:1438` and `apps/web/src/lib/memory/retrieval-policy.ts:3`; instruction not to reveal host context `claude-bridge.mjs:10`, with residual email and other context verified in design D3a. Turn retry and submission persistence are specified in `CLAUDE.md` constraints 2 and 4; this round made no live model call.

| Check | Result | Output or evidence |
|---|---|---|
| New action tests before implementation | fail as expected | 4 failed, 39 passed: three lacked `applyClaudeSubscriptionProfileAction`; invalid custom input returned idle instead of the parser error. Two value-saving cases already passed before the change. |
| Changed settings tests | pass | 1 file, 44 tests passed. Static-render picker coverage was added after implementation, so it was not shown failing before. |
| Full suite, final | pass | Exit 0; 170 files, 2177 tests passed. An earlier concurrent run failed two suites: the separate creation builder's roles mock lacked `subscriptionChoiceSchema`, and this round's initial eager preflight import caused missing client environment variables in the dice page test. The latter was fixed by loading preflight only when the story resolves a subscription model; the final suite passed after concurrent changes. |
| Typecheck | pass | Exit 0, `tsc --noEmit`. |
| Docs build | pass | Exit 0 with `NO_UPDATE_NOTIFIER=1`; `[SUCCESS] Generated static files in "build".` |

No owner questions. The Manager should arrange independent review and reconcile task 2.4 after the separate creation job finishes. No network/model calls, database commands, web build, dev server, branch or commit were performed.

## Round 3

**Result:** Done for the scoped review findings; independent re-review remains pending. No tasks were ticked in this round.

- Finding 1: The profile replaced all tiers while preserving only explicit media keys, changing an illustrator inherited from the artist tier. `settings-actions.ts:46` now preserves `tiers.artist` exactly and clears other tiers for the subscription profile. `preserves artist tier for preset %o` tests both forms and effective illustrator resolution.
- Finding 2: The recommended-mix branch ran before effort validation. `settings-actions.ts:209` now validates both fields before branching, rejects a non-string, an unknown model or effort, and effort without a model with the specified message and no write. Tests: `rejects invalid preset fields %o` and `rejects non-string %s`.
- Finding 3: Picker initialization, submission and event handlers composed values independently, leaving selection changes untested and the custom-to-preset preview inconsistent. `role-model-value.ts:5` and `:11` provide pure composition and parsing; `role-model-picker.tsx:47`, `:54`, `:73`, `:99`, and `:124` use them. `role-model-value.test.ts` covers every effort and Default, a tier field, full custom IDs, malformed values, switching providers and clearing.
- Documentation: `docs/docs/architecture/local-deployment.md:73` qualifies the missing-key memory-search behavior for an OpenRouter memory-search model.

| Check | Result | Output or evidence |
|---|---|---|
| Settings tests before fixes | fail as expected | 5 failed, 47 passed. Artist tests: `expected undefined to deeply equal { artist: 'custom/image' }`; blank-model effort tests: `expected { status: 'success', … } to deeply equal { status: 'error', … }`; listed model with invalid effort returned the parser message instead of the requested selection message. Unlisted-model and non-string cases already passed. |
| Helper test before implementation | fail as expected | `Cannot find module './role-model-value'`; no tests collected. This proves the new helper was absent, rather than demonstrating an existing picker behavior failure. |
| Changed tests | pass | Exit 0; 2 files, 65 tests passed. |
| Full suite | pass | Exit 0; 173 files, 2237 tests passed. |
| Typecheck | pass | Exit 0, `tsc --noEmit`. |
| Docs build | pass | Exit 0 with `NO_UPDATE_NOTIFIER=1`; `[SUCCESS] Generated static files in "build".` |

No owner questions. No network/model calls, database commands, web build, dev server, branch or commit were performed. Manager: request independent re-review of these changes.
