# Done note: docs touch-up usage, validator and video review

**By:** Codex (Reviewer; GPT-6)  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-reviewer-docs-touchup-usage-validator-video.md`

## Result

Done: independent review completed; CHANGES NEEDED for two documentation overstatements. Docs build passed.

## What was done

- Read the shared/project rules, both Builder notes, current scoped pages and their git diffs, and the implementation evidence. The Builder done note distinguished this touch-up from earlier accepted edits in the same diff.
- Checked validator counts in `turn-loop.md` only, as scoped.
- Searched source and scripts for video request/event callers and searched all three pages for stale accounting and switch claims.
- Wrote only this review note. No source, page, spec, task or project log was edited. The authorized docs build generated its normal local artifacts.

## Checked statements

Paths in the code column are relative to `apps/web/src/` unless stated otherwise. Verdicts apply to the sentence in its surrounding paragraph, including stated limits.

| Page and line; sentence checked | Code location | Verdict |
|---|---|---|
| `spend-caps.md:8`: “`usage_log` records available usage, subject to the gaps below” | `lib/ai/usage.ts:19`; `lib/ai/gateway.ts:121` | True. |
| `spend-caps.md:25`: “Structured calls, embeddings and narration record each submitted attempt, including transport rejection, non-2xx responses, undecodable or non-object bodies and interrupted streams.” | `lib/ai/gateway.ts:529–602`, `:680–708`, `:814–850`, `:944–974` | True as an accounting attempt, subject to the following best-effort qualification. Structured non-object responses fall through to output validation or the provider-error catch and still attempt recording. |
| `spend-caps.md:25`: “They use reported usage when readable and zero otherwise; only the top-level `usage` field is read.” | `lib/ai/gateway.ts:121–135`, `:564`, `:572`, `:693–697`, `:846`, `:882–883` | True for the three text gateway contracts described. |
| `spend-caps.md:25`: “Reported token and cost values are sanitized to finite, nonnegative numbers, with no upper bound.” | `lib/ai/gateway.ts:126–135` | True for structured/embedding/narration; tokens are also floored. Current string-cost parsing accepts trimmed decimal digits with optional fractional and exponent parts, rejecting hex and non-finite values. The page does not promise a broader string grammar. Media does not use this sanitizer. |
| `spend-caps.md:25`: “A response without a reported cost records zero, so spending and caps can be understated; the missing-cost policy remains an owner decision.” | `lib/ai/gateway.ts:128–135`; `lib/ai/media-gateway.ts:134`, `:227` | True; policy status is retained from the handoff, not inferred from runtime code. |
| `spend-caps.md:25`: “Image and video gateway failures also record an attempt and preserve usage decoded before failure.” | `lib/ai/media-gateway.ts:123–149`, `:224–245` | True subject to recorder failure; billing variables survive asset validation/download failures. |
| `spend-caps.md:25`: “Calls refused before submission do not record a submitted attempt.” | `lib/ai/gateway.ts:528–535`, `:574–578`, `:675–678`, `:809–819`; `lib/ai/media-gateway.ts:99–109`, `:199–211` | True. |
| `spend-caps.md:27`: “Failed-attempt recording cannot replace the call's error: it waits at most two seconds, then the write continues independently.” | `lib/ai/gateway.ts:139–150` versus `:589–602`; `lib/ai/media-gateway.ts:143–149`, `:239–245` | **False as an unqualified guarantee. Finding 1.** |
| `spend-caps.md:27`: “Recording is best effort: insert errors are logged, and a write continuing after the bound can be cut off on a Worker-style runtime.” | `lib/ai/usage.ts:22–40`; `lib/ai/gateway.ts:141–150` | True for returned insert errors and the bounded helper. Runtime cutoff is a lifecycle risk inferred from the unawaited write, not a locally measured result. |
| `spend-caps.md:27`: “An excessive reported value can also cause an insert to fail.” | `lib/ai/gateway.ts:126–135`; `lib/ai/usage.ts:22–40` | True: finite application numbers are not bounded to database representation limits; returned insert errors are logged. |
| `spend-caps.md:29`: “The owner-only baseline comparison records and checks spending against the story and acting user.” | `lib/engine/baseline.ts:46`, `:118–123` | True. |
| `spend-caps.md:29`: “Guided world pitches record and check spending against the acting user without a story.” | `app/stories/new/guided-actions.ts:74–81` | True: both dependencies receive `(null, user.id)`. |
| `spend-caps.md:29`: “A test guards against production code naming the no-op recorder or guard outside three allowed files; the bake-off script uses its own accounting.” | `lib/ai/null-dependencies.test.ts:6–26`; repository `apps/web/scripts/model-bakeoff.ts:237`, `:294–313` | True. Test checks identifier mentions in non-test JS/TS under `src`, not every possible semantic no-op. The wording accurately describes that lexical guard. |
| `model-roles.md:63`: “The independent pass switches are” Gatekeeper, canon, and validator, with standard validator default | `lib/ai/roles.ts:204–208`; `lib/ai/validator-call.ts:192` | True: three optional independent keys; absence selects standard. Compact is off by default. |
| `model-roles.md:65`: “Compact validation asks for one answer per unique rule ID, using closed IDs and a reason code.” | `lib/ai/validator-call.ts:107–130`, `:156–163` | True: deduplicated rule IDs, closed ID enums/null, exact count, uniqueness/completeness refinement and reason enum. |
| `model-roles.md:65`: “The rule engine still decides severity and suppression.” | `lib/engine/validator.ts:116–120`; `lib/engine/rule-engine.ts:45–83` | True. |
| `model-roles.md:65`: “Capability IDs come from the story?s entity schema; a standalone story without a schema has none.” | `lib/engine/validator.ts:57–72`, `:105`; `lib/ai/validator-call.ts:110`, `:117` | True in context: IDs are extracted from entity data using the schema's capability-list fields. Missing schema yields an empty ID set. Minor punctuation typo `story?s` does not change the technical meaning. |
| `model-roles.md:65`: “This contract does not change validator call counts.” | `lib/engine/validator.ts:99–115`; `lib/ai/validator-call.ts:186–203` | True for logical batches/successful first attempts. Either contract can independently incur structured-output retries; the turn-loop table explicitly excludes these. |
| `model-roles.md:65`: “Whether it helps a cheap model or providers accept it for stories with hundreds of entities remains a bake-off question.” | `lib/ai/validator-call.ts:107–130`, `:192–200` | Correctly presented as unresolved, with no measured benefit or recommendation to enable compact. No benchmark was run in this review. |
| `model-roles.md:82`: “Applying a profile or resetting defaults ... preserves all three pass switches”; Standard reverts compact | `app/stories/[storyId]/settings-actions.ts:37–44`, `:176–183`, `:308–317`; `app/stories/[storyId]/model-settings.tsx:184–188`; `app/stories/[storyId]/settings/page.tsx:23` | True; owner/GM settings expose the selector, and profile/reset preserves the entire existing passes object. |
| `model-roles.md:103`: “Every submitted model attempt records usage, subject to best-effort recording and missing provider costs” | `lib/ai/gateway.ts:575`, `:594`, `:624`, `:704`, `:708`, `:836`, `:849`, `:949`, `:973–974`; `lib/ai/media-gateway.ts:144`, `:152`, `:240`, `:247` | True with its explicit best-effort qualification. |
| `model-roles.md:107`: “Image rendering uses `media-gateway.ts` and the illustrator role. Video generation is parked; its role and configuration are retained.” | `lib/ai/media-gateway.ts:95–101`, `:195–203`; `lib/ai/roles.ts`; normal model settings | True. |
| `model-roles.md:128`: “Story-less calls ... use the platform key for remote calls. Reported costs can appear in `usage_log` regardless of which key was used, subject to the recording limits” | `app/stories/new/guided-actions.ts:76–78`; `lib/ai/gateway.ts:297–318`; `lib/ai/usage.ts:22–31` | True for the scoped accounting claim: usage recording does not depend on the key source and local routing uses its placeholder key. |
| `media-generation.md:8`: “Video is parked. Normal settings do not offer video controls.” Retained role/configuration/tables/request/worker and separate owner revival decision | `app/stories/[storyId]/model-settings.tsx:174–194`; `lib/engine/chapter-video.ts`; `inngest/functions/generate-chapter-video.ts`; repository `openspec/changes/model-tiers-and-pass-consolidation/design.md:177` | True; owner revival requirement is supported by the design. |
| `media-generation.md:8`: “An existing enabled flag alone does not dispatch a job: the retained owner/GM request path requires a completed image and a configured provider key.” | `lib/engine/chapter-video.ts:104–154`; production caller search below | True. Flag alone starts nothing. Existing worker registration still processes an explicitly delivered event; parking is not a worker kill switch. |
| `media-generation.md:8`, `:30`: “Its default provider URL is a placeholder”; direct-provider wiring retained | `lib/ai/media-gateway.ts:201–223` | True: default `https://api.video-provider.example/v1`. |
| `media-generation.md:18`: “Illustration is opt-in per story and defaults off. The retained video flag also defaults off.” | `lib/engine/chapter-video.ts:51–53`; `lib/engine/chapter-illustration.ts` flag handling | True: video requires literal `true`; no preference means disabled. |
| `media-generation.md:24`: “write a `usage_log` row on every attempt including failures” | `lib/ai/media-gateway.ts:99`, `:144–154`, `:199`, `:240–249`; `lib/ai/usage.ts:22–40` | **True but misleading as a guaranteed persisted row. Finding 2.** |
| `media-generation.md:61`: “Illustration and the retained video preference are independent boolean flags” | `lib/engine/chapter-video.ts:51–53`, `:72–79`, `:128–141` | True. A completed image, rather than the current illustration flag, is the video request prerequisite. |
| `turn-loop.md:118`, `:124`: one request per nonempty public/private rule batch per draft, retries excluded | `lib/engine/validator.ts:92–115`; `lib/ai/validator-call.ts:186–203`; `lib/ai/gateway.ts:527–621` | True for standard and compact. No turn-loop correction needed. |

## Review

**Reviewer:** Codex (GPT-6), independent of the Builder identified by the Manager as Codex Terra.

1. **P2 — fix-now — `docs/docs/architecture/spend-caps.md:27`: narrow the two-second/error-preservation guarantee to the paths that use it.** The sentence says: “Failed-attempt recording cannot replace the call's error: it waits at most two seconds, then the write continues independently.” `recordFailedUsage` implements that guarantee (`gateway.ts:139–150`), but a structured-output parse/Zod failure directly awaits `deps.usage.record` (`gateway.ts:589–602`), as do image/video failure handlers (`media-gateway.ts:143–149`, `:239–245`). A recorder that stalls on those paths stalls error/retry propagation without a two-second bound; a rejection can replace the original error. The production recorder logs returned Supabase insert errors, but does not catch promise rejection/client-construction exceptions (`usage.ts:19–40`). Root cause: the documentation generalized the new provider-failure helper to all failed attempts. Document its actual scope and the remaining exception; implementation changes require a separate Manager handoff.
2. **P2 — fix-now — `docs/docs/architecture/media-generation.md:24`: qualify the retained “row on every attempt” promise.** The sentence says the media gateway keeps the contract “write a `usage_log` row on every attempt including failures”. Media makes a recording attempt after submission, but its recorder logs and swallows returned insert errors (`usage.ts:22–40`), so a persisted row is not guaranteed. Pre-submission budget/model refusals also bypass recording (`media-gateway.ts:99–109`, `:199–211`). Root cause: the old absolute accounting promise remains on this page while the other two pages were corrected to describe best-effort submitted-attempt recording. Use the same qualification and link to Spend caps.

The video diagram at `media-generation.md:50–51` should be read with the explicit retained-path notice at line 8: there is no automatic illustration-to-video dispatch. Adding an explicit owner/GM request node would make that maintenance diagram clearer, but the notice already states that an enabled flag alone does not dispatch; this is not an additional blocking finding.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Changed passages against current source | fail | Two documentation overstatements above; other touch-up statements supported. Earlier accepted diff edits were not re-reviewed wholesale. |
| Search for embedding/narration failures without usage, a queued fix, or two switches | pass | Read all search matches. Broad stale-pattern `rg` exited 0 because `spend-caps.md:25` contains both “embeddings” and the valid “without a reported cost”; that match does not claim a missing row. Other targeted searches found no stale two-switch or queued-fix claim. |
| All five remaining spend limits present and accurate | fail | Missing cost zero, best-effort row writes, no application upper bound, and top-level-only usage are stated. The two-second claim is present but overbroad: Finding 1. |
| Compact validator defaults, contract, severity, capabilities, switch preservation and counts | pass | Locations in table; no recommendation to turn compact on and no compact benefit presented as measured. |
| Video request production caller search | pass | `rg -n 'requestChapterVideo|retryChapterVideo|chapter/video.requested|setVideoEnabled|isVideoEnabled|generateChapterVideo' apps/web/src apps/web/scripts -g '!*.test.ts' -g '!*.test.tsx'` found only declarations/internal calls/event sends in `lib/engine/chapter-video.ts`, the worker event/type and function declaration in `inngest/functions/generate-chapter-video.ts`, and import/registration in `app/api/inngest/route.ts:4,15`. No production caller of request or retry; no automatic production event producer outside those functions. |
| Docs source formatting and links | pass | `DOC_RULES: PASS; 3 pages; no prose braces, custom heading IDs, /docs links or non-root-relative Markdown links.` Checked outside fenced blocks and inline code. |
| Docs build, from `docs` with `NO_UPDATE_NOTIFIER=1` | pass | Real process exit 0; trailing output below. |

```text
> docs@0.0.0 build
> docusaurus build

[INFO] [en] Creating an optimized production build...
[SUCCESS] Generated static files in "build".
[INFO] Use `npm run serve` command to test your build locally.
DOCS_BUILD_EXIT_CODE=0
```

## Failed or skipped

- Documentation accuracy failed on the two findings; no edits were made to fix them in this read-only review.
- Web app tests/build, database commands, model calls, external network calls, git mutations and graph generation were not run, per scope. Existing graph presence check returned `False`; generating an index would violate the handoff's write scope.
- No claim/task/log updates were made: the handoff expressly permits only this review note. This overrides the general template's log-append instruction.
- Runtime recorder-stall/rejection behavior was traced statically, not exercised with new tests, because web tests are forbidden by this handoff.

## Questions for the owner

- None needed for the documentation corrections. Missing-cost policy, compact enablement after evidence, and video revival remain existing decisions; this review clears none of them.

## Next

Manager: dispatch a narrow documentation correction for Findings 1 and 2, then have a different author review it. No source change is required to describe current behavior accurately.

**Verdict: CHANGES NEEDED.**
