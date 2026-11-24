## Context

Revision 2 follows the independent review and binding revision handoff. Moderator runs at lock; Gatekeeper at generation. A transport error can leave a locked turn without moderation and generateTurn currently accepts it. Continuations directly insert locked turns. Publication queues memory/extraction but no image work. These are existing gaps, not assumed infrastructure.

## Goals / Non-Goals

Prevent unreviewed generation, keep moderator contract intact, batch action adjudication only, preserve dice/audits and safely consolidate summary/beats. No implementation, provider calls, deletion, image features here, or private model text in member-readable reasons.

## Decisions

### D1. One tier table and explicit precedence

`MODEL_TIER_ROLES` in `roles.ts` is the only source for reverse lookup, UI groups and profile application:

| Tier | Roles |
|---|---|
| writer | narrator |
| judge | moderator, gatekeeper, validator, beat_checker |
| bookkeeper | extractor, summarizer |
| author | premise, character_designer, world_builder, arc_planner, researcher |
| artist | illustrator |

Embedder stays outside tier controls; preserve existing programmatic overrides. Videographer stays in registry/data but is parked. No new role or usage enum is needed.

Extend strict partial `modelConfigSchema` with optional nested objects, not an enum-keyed fully required `z.record`:

```json
{
  "narrator": "existing/override",
  "tiers": {"writer": "chosen/writer", "judge": "chosen/judge"},
  "defaults_version": "legacy",
  "passes": {"gatekeeper": "per_action", "chapter": "separate", "canon": "separate"}
}
```

All added keys are optional. Tiers accept only five known names/nonempty ids; gatekeeper accepts `per_action|batch`, chapter/canon accept `separate|merged`; absent selects legacy. Phase A adds no pass switches. Previously serialized lock keys are inert compatibility data. Resolution order: explicit role override, configured tier, versioned per-role default. `usedFallback` is false for overrides/tiers and true for defaults; attribution always keeps the requested role. Blank forms clear only their field; unknown keys/versions or incompatible image/text choices fail before a paid call.

Freeze `LEGACY_DEFAULT_MODELS` at current values. Phase A leaves `DEFAULT_MODELS` unchanged. Phase E can refresh it and introduce immutable `2026-11-bakeoff-v1`, but absent/legacy `defaults_version` MUST continue resolving through the frozen legacy table, including null/empty/partial configs. New profile seeds pin choices. This reconciles refreshed defaults with unchanged untouched stories; blindly replacing the global fallback would violate Manager decision 12.

Story and creation UI show five selectors and collapsed advanced overrides with inherited/effective models and override counts. A tier change preserves explicit overrides and identifies which still win; clearing overrides requires a distinct scope-labelled form action. Preserve hidden embedder/video values. Creation applies a base preset beneath tiers and sparse explicit overrides, never a full role map above tiers that shadows them all. Existing local/free presets keep their ids and transport fallback policies. No new hosted fallback is introduced for local models.

Existing owner/GM actions and stories RLS protect JSON writes. Reject pipeline/profile edits during locked/generating/validating turns; snapshot choices per lock/job. Storyless premise/canon paths thread an explicit validated config into both create/version functions. No new JSON-column migration is needed. Alternative: rewrite existing maps into tiers, rejected because unequal overrides would be lost. Alternative: tier wins over role, rejected because advanced settings would stop working.

### D2. Completed moderation and recoverable locking first

Keep existing moderator rating plus fenced submission-content inputs, moderationResultSchema, moderator role, one Zod retry, parse-exhaustion degraded flag and transport/auth/timeout/budget propagation. No rules, canon or entity context is added. Preserve current output shape; error-derived degraded reasons use a fixed safe diagnostic, not raw provider output. Each attempt keeps its own usage row.

Add protected turns metadata: moderation_input_hash, moderation_source_turn_id (nullable same-story lineage) and captured moderation_config. Completion requires recorded pass/flag/block plus a canonical hash of the submission multiset of content, proposals and take_as_fact; null means pending. Author/entity attribution, row ids and timestamps are excluded. Attribution-only SET NULL maintenance preserves the entire turn row, including active claims and completed proof, in every status. Ordinary failed-turn edits/additions invalidate proof under the turn row lock. A detached author cannot authorize an unaudited take_as_fact bypass; if the author disappears after context loading and the audit foreign key fails, the action goes through the Gatekeeper. Existing matching hashes are translated to the new definition by changing only moderation_input_hash; unmatched hashes remain untouched for normal retry moderation. Existing outcomes may be adopted only after verifying frozen intent; missing legacy outcomes never become synthetic pass.

On lock transport/persistence failure, CAS locked -> failed with moderation_pending and unchanged submissions. Add locked -> failed and locked -> open to turn-state and authoritative SQL paths; open is only for a committed block. Recover already-stuck locked turns through the same authorized CAS. A stale moderator cannot overwrite a newer state/hash. Failed/moderation_pending retry exclusively claims moderation while remaining failed, persists outcome and only then may claim generating. Repeated error stays failed. Generation CAS checks pass/flag (including degraded flag) and hash atomically before context, Gatekeeper, dice or narrator spend; failed-to-generating without proof is also refused. A block reopens and stops all downstream effects.

Continuation RPC copies parent outcome and provenance atomically, verifying same-story lineage and unchanged copied content via canonical content hash independent of copied row ids. No extra moderator call for unchanged content. Missing/mismatched proof leaves failed/moderation_pending for normal recovery; no exemption. Failure never reverses parent publication.

Additive migration, story_members RLS in creation transaction, fixed-search_path service-only RPCs with revoked public/anon/authenticated execute and explicit actor/worker authorization. Completion metadata is not client-writable. Existing moderation_status/reason remain public and contain no private source material. Alternative of moving Gatekeeper to lock is rejected for coupled failures and extra lock spend.

### D3a. Gatekeeper batch at generation and stable retry

At existing evaluateTurnProposals after context assembly, capture mode/config, submission hash, pinned universe, entity/rule context revision and canon-exception version. Fenced adjudication claim prevents concurrent retries spending. Settings changes do not repurpose captured turns; reopened edited submissions create a new immutable adjudication revision.

```ts
const action = z.object({
  submission_id: z.enum(eligibleSubmissionIds),
  verdict: z.enum(['allow', 'allow_with_limits', 'reject']),
  reasoning: z.string().min(1).max(600),
  imposed_limits: z.string().max(600).optional(),
  suggested_alternative: z.string().max(600).optional(),
  narrative_cost: z.string().max(600).optional(),
  uncertain: z.boolean().optional(),
  check_key: z.enum(checkKeys).nullable().optional(),
  difficulty_tier: z.enum(difficultyTiers).nullable().optional(),
}).strict();
const gatekeeperBatchSchema = z.object({
  actions: z.array(action).length(eligibleSubmissionIds.length),
}).strict().superRefine(exactUniqueCoverageAndPerEntityCheckValidation);
```

Empty catalogs use null-only fields; zero eligible actions means zero calls. Keep exception/take-as-fact bypass and audits; independently moderate all submissions. Dice D5 permits at most one optional check per action, false cannot carry fields, and model never chooses target/modifier/faces/grade. Committed dice plans, including empty plans, win: no rejudge/reroll.

Each physical batch attempt logs gatekeeper, not moderator, and maps to per-action contracts. One Zod retry; after two invalid batches persist per_action_fallback and run only uncached actions through existing gatekeeper calls. Config per_action starts there. Each action retains one retry then visible FALLBACK allow_with_limits with no check and bounded unresolved objectives. Transport/auth/timeout/budget fails retryably without parse fallback. Batch failure cannot weaken moderation. Persist validated rulings before public projections, repairing projection writes without new calls.

Internal Gatekeeper may receive full private rules/canon/entities. With any private context, every player-readable model-written field is replaced: persist only verdict and fixed generic reason, omit limits/alternative/cost/check details. Full internal ruling stays service-only for narrator/dice, never raw member SELECT/SSR/export/Realtime. Public-only context permits validated bounded reasons. SQL unique key (turn_id, submission_id, adjudication_revision) makes batch/per-action/fallback/bypass proposal persistence idempotent. Narrator regenerations and failed-turn retries reuse snapshots. Lost submitted calls remain uncertain for reconciliation, not invisible duplicate spending. No raw prompts/rejected outputs in public data; applicable state changes append entity_history.

### D3. Compact validator with server-owned severity

Independent compact-validator opt-in, not activated by batching:

```ts
const validatorDecisionSchema = z.object({
  violations: z.array(z.object({
    rule_id: z.enum(ruleIds),
    violated: z.boolean(),
    reason_code: z.enum(['no_violation','contradiction','unsupported_change',
      'tone_drift','binding_outcome','secret_disclosure','other']),
    entity_id: z.enum(entityIds).nullable(),
    capability_id: z.enum(capabilityIds).nullable(),
    detail: z.string().max(600).optional(),
  }).strict()).length(ruleIds.length),
}).strict().superRefine(validateUniqueRuleCoverageAndKnownReferences);
```

Empty id sets use z.null(); zero rules skip the call. Reject duplicate/missing/foreign ids and contradictory reason/verdict pairs. Map choices into existing descriptions, attaching severity/suppression from actual rules, never model-supplied severity. Keep role validator, one Zod retry, typed ValidatorOutputError, maximum two narrator regenerations and one actual usage_log row per attempt. Timeout/auth/budget errors fail the turn retaining partial prose/submissions; no validator fail-open. Dice binding/secret rules join supplied ids through its proposal, without broad suppression bypass. Compact validation is a separate opt-in; preserve public/private validator isolation and legacy contracts by default.

### D4. Summary plus beat digest only

Role summarizer (bookkeeper), independent extractor. Shared input is GM-stripped chapter prose and member-visible summary context only, no private canon/rules/entity fields. Retain summary context limit and explicit last-16k beat subsection. Public-safe eligible beat conditions use stable opaque keys. Private trigger evaluation runs separately under beat_checker with protected results, never in a call writing public summary. No digest output goes to image providers.

```ts
const beatPart = z.object({
  fired: z.array(z.object({
    beat_id: z.enum(eligibleBeatKeys),
    why: z.string().min(1).max(600),
  }).strict()).max(50),
}).strict().superRefine(rejectDuplicateBeatKeys);
const chapterDigestSchema = z.object({
  summary: chapterSummarySchema,
  beats: beatPart, // factory omits key if no eligible public-safe beats
}).strict();
```

Existing summary semantics/format and separate embedder call remain. Recheck snapshotted plan/trigger identity before idempotent arm; never automatically confirm fired. One digest Zod retry, then typed exhaustion and persisted fallback_mode. Summary fallback uses summarizer; eligible beats use beat_checker with existing schemas/retries, including private isolated work when necessary. Every actual attempt logs usage. Transport/budget postpones work without extra fallback spending. Completed summary/beat/embedding is never regenerated because another component failed.

### D5. Fenced ownership, checkpoints, revisions and readiness

chapter_digest_jobs: unique (chapter_id, prose_revision), story_id, input hash/snapshot, captured config/mode/schema, status/retry_after/attempt_count, claim_token/lease_until, validated_result, summary/embedding/beats checkpoints and component attempt intents. Owner/GM story_members SELECT only, no client writes; service-only fixed-search_path RPCs check actor/story/chapter identity. No raw snapshots in public reads/errors/exports/Realtime. Public outputs stay in existing safe chapter fields.

Publish RPC queues digest OR legacy memory owner plus independent extraction; no model work and no image ownership. Existing authenticated memory worker dispatches captured mode. Save validated whole result before component effects. Before each paid fallback, CAS-check/renew lease beyond bounded provider timeout and persist component attempt intent. Commit each result/checkpoint under the same fence. Stale workers cannot write, arm beats or start another paid request. Reclaim resumes only unfinished components. An expired submitted attempt stays uncertain until provider-result/billing reconciliation or explicit repair; no automatic duplicate paid call. Completed text survives embedding/DB/beat failure.

Next turn can open and accept submissions before digest completion. Generation/context retrieval checks prior active revision summary AND eligible beat checkpoints; if pending, return retryable memory_pending before Gatekeeper/narrator spend, rather than holding an HTTP stream. Then retrieve existing summary and snapshot ready beat state. Missing summary is never treated as ready. Embedding keeps documented lexical fallback. Budget/worker outages can postpone next narration but never previous publication. Legacy paths keep existing summary/beat availability; report any extra private beat call explicitly in costs.

Edit creates a new digest revision, invalidates summary/embedding/beat readiness for future context and requeues current owner. Preserve old results/audits; stale commits cannot arm beats. Already armed decisions are revalidated with revision provenance; required reversal is an authorized compensating history entry. Archive/rollback excludes old revisions from readiness/arming; restore reuses only exact revision checkpoints. Config toggles never mutate in-flight snapshots or create duplicate legacy owners.

### D6. Universe compression can share one schema

The two calls at universes.ts:149/160 read the same bible and return `{summary: string}` and `{rules: string[]}`. Opted-in canon mode declares summarizer and uses:

```ts
const canonCompressionSchema = z.object({
  summary: z.string().min(1),
  rules: z.array(z.string().min(1)),
}).strict();
```

Adapt into current storage `{summary: data.summary}` and `{rules: data.rules}` without changing version column shape. One error-appended retry; one actual summarizer usage_log per attempt with storyId null/current caller/key. Twice-invalid => two existing independent summarizer calls with their current schemas/retries; each preserves StructuredOutputError-to-null behavior so a failed variant does not erase the other. Transport/timeout/auth/budget errors propagate and abort universe publication as today, without fallback spending. No canon bible => both null, zero calls. Universe compression remains synchronous; chapter publication is a different boundary.

Alternative: separate always, retained for legacy but unnecessary for opted-in compatible output shapes. Main context-policy spec overpromises always-populated variants despite code permitting parse-null; delta documents actual behavior without adding new failure policy.


Compress public and private canon in separate audience calls under gm-only-rule-visibility. Combined summary/rules never combines audiences; preserve private storage in universe_version_private.

### D7. Real-gateway evaluation without database effects

New `apps/web/scripts/model-bakeoff.ts` and `apps/web/scripts/bakeoff/fixtures/` contain candidates.json, synthetic fixtures, known answers and fixed references. Reuse streamNarration, callStructured, generateImage and pure prompt builders; inject file-only UsageRecorder and in-memory BudgetGuard. Never invoke live turn/publish/worker entry points, Supabase or key persistence. Read dedicated run credentials only from process environment; never print them or load .env files. If builders need extraction into pure exports, preserve production prompt bytes with contract tests.

Round 1 uses the dated offline prices.snapshot.json under its overriding handoff, never network or real model/image calls. Final runner without spend flags validates fixtures, may refresh the free catalog only when authorized, prints plan/estimates and exits before model requests. Paid generation requires BOTH `--confirm-spend` and finite positive `--max-usd N` for that invocation. No cached approval/default ceiling. Support `--candidates`, `--fixtures`, `--out`, `--seed` and mode filters. Use new run directories; never overwrite/delete prior artifacts. Free catalog GET verifies exact ids, modality, context/output limits and rates; missing/incompatible ids fail preflight rather than substitute.

Candidate file starts with all research section 4.1's 13 writer ids, 4.2's 9 structured ids plus experimental typesafe/jev-router for judge, and 4.4's 7 image ids. Owner edits it. Bookkeeper includes extraction/digest cases and excludes Jev prose/diffs; judge includes moderation/Gatekeeper/validator/beat cases. Existing local Qwen/Dolphin ids are optional baselines, not preset changes. Snapshot pricing/quality claims are labels only.

Writer context supplies fixed database-free AssembleContextInput to the real assembleContext and turn-mode builders, with fixed canon/state/history/submissions/rulings and fixed retrieval (no embedding call). Assemble ONCE per fixture and freeze prompt hash/bytes for every candidate. At least three fixtures: dialogue continuity, bounded action, constrained-knowledge investigation. No campaign/private data. Save chapters under randomized letters, same letter per candidate within run, without model metadata in filenames/header. Organizer-only mapping/metrics live outside blind reading bundle; flag/remove explicit model self-identification from reading copies while retaining raw original separately. Owner rates prose/characterization/continuity/pacing before unblinding. Record first nonempty prose-token TTFT (null if none), total time, tokens, actual USD, finish/failure, prompt hash/settings and actual routed model/fallback. Distinguish client-observed TTFT from server inference time.

Structured known answers cover expected ids/verdicts, forbidden diffs, required summary facts, prompt constraints, injection, blocks/flags, bypass/suppression, no beats, duplicates and dice tuples. Score first-attempt and eventual Zod pass, label/semantic agreement, p50/p95 latency, refusal/degraded/timeout rate, tokens and actual cost. Repeat decision fixtures at least three times with count in preflight. Do not use exact prose equality to score summaries. Test retry exhaustion with mocks rather than paying for induced bad calls.

Artist matrix: three fixed prompts, each text-only and with identical fixed local reference bytes/ordering, six images per candidate. Pass identical supported resolution/aspect settings. Add optional reference images to generateImage request content in media gateway, reusing image-expansion support if already landed; no engine media-type branch. Validate limits first; unsupported reference cases are marked unsupported, never silently sent text-only. Save image bytes/content type, prompt/reference hashes, requested/actual size, actual usage/cost per image.

Cost enforcement is stricter than production recorded-spend caps: sequential attempts reserve conservative input/output/image upper bounds before sending; reconcile actual usage afterward. Preflight includes repeats and one possible structured retry. Ceiling must cover the requested plan's upper bound or execution stops before spending. Current callStructured checks budget only before its retry loop: add an optional per-physical-attempt guard hook for evaluation, preserving default production behavior, covering retries/provider fallback. Never rely on a once-per-logical-call guard for the bake-off ceiling.

Unknown/dynamic/negative prices (Jev router) or unknown image maximum => candidate cannot run paid until owner supplies documented conservative maxCostPerAttemptUsd plus provider-side limit in run config, recorded in manifest/reservation. Print UNKNOWN, never zero. If billed cost exceeds supplied bound or is missing, mark uncertain and stop subsequent calls; do not promise to control billing a provider does not bound. Reject implicit provider fallback for fair comparison, or disqualify with actual routing recorded. No hidden retries beyond budgeted structured retry. Every attempt, including billed failures, writes local JSONL usage only. This explicit evaluation sink exception does not weaken application database usage_log requirements.


Round 1 uses current contracts and never imports nonexistent schemas. Supplemental fixtures after contracts land cover P=1,4,8 batch, summary/beat digest and compact validator. Artist six-case human rubric scores identity/clothing continuity, reference adherence, scene correctness and rating compliance on 1-5; retain failed/unsupported cases, no guaranteed consistency claim.

### D8. Experimental Jev and promotion evidence

Expose only listed `typesafe/jev-router` as experimental, with router-versus-System-One identity uncertainty and unknown routed pricing. Do not assume direct vendor prices apply or route it to prose/extraction. Free catalog availability is not proof of identity, policy or schema fitness.

Recommended promotion thresholds: confirmed intended System One endpoint/identity; documented usable rate limits and intended-fiction policy; 100% eventual Zod pass on required judge fixtures; >=95% known-answer agreement; zero missed mandatory moderation blocks or dice binding/secret violations; competitive measured latency/cost over three repeats. Finite tests are not universal guarantees. Identity ambiguity or failed criteria retains experimental status and selects best cheap eligible structured candidate by reliability, agreement, latency then cost. Bookkeeper needs 100% eventual parse and zero forbidden diffs on fixtures. Writer/artist defaults require owner's blind/visual choice. Proposal lists provisional normal/fast values and prices.

Phase E publishes only owner-approved catalog-verified defaults, including researcher advanced override and unchanged embedder. New profile activation never rewrites old configs or enables passes. Park video in normal controls/docs, retaining a short owner-maintenance entry, code/tables/placeholder and explicitly configured legacy behavior. Revival requires separate owner decision. No video bake-off calls.


Record intended System One identity from response metadata/provider headers, actual billed routed price and p95 latency, first/eventual parse and agreement at P=1,4,8 with three repeats, plus injection/block/flag accuracy. Require 100% eventual parse, >=95% agreement and zero mandatory-block misses on fixtures before owner promotion. Digest is evaluated on bookkeeper candidates, not Jev. Configure explicit eligible non-router judge fallback for router-unavailable/auth errors before Jev default; preserve actual-model usage and moderation completion. Strict bake-off routing disqualifies substitutions; production fallback is explicit and tested.

## Risks / Trade-offs

Local batch reliability uses automatic per-action fallback and P=1,4,8 evidence. Digest readiness can postpone next narration to preserve memory/beat correctness. SQL cannot guarantee external exactly-once billing: fenced intents and uncertain-attempt reconciliation avoid automatic duplicates. Existing text recorded-spend caps permit concurrent overshoot; document that limitation and provider caps, not an image-reservation guarantee.

## Migration Plan

A/D continue. Safety 7 before batch/idempotency 8; digest/canon 9; supplemental evaluation 10; gated E/default fallback 11; F docs. Add metadata/jobs/uniqueness with same-migration RLS, collision-checked timestamps and latest lifecycle RPC signatures. Implementation checks use authorized local SQL/RLS/advisors, web tests/typecheck/build and docs build. Revert future mode to per_action/separate; drain captured work and retain history. Safety fixes remain enabled for all stories.

## Open Questions

Owner chooses run spend, candidates, writer/artist winners, Jev/fallback and profile promotion. Image sibling owns enqueue repair independently. No question blocks revision.

## Model complexity and checkpoint

High-risk contract allocation follows proposal; independent Manager review required. Revision 2 pending validation/review; resume CLI status, revision handoff, done note and next task. Preserve A/D progress. No auto-apply.

## Manager review of revision 2 (2026-11-22): binding amendments

Revision 2 is accepted for Phases A, D, 7 and 8 with the amendments below. Where an amendment and the text above disagree, the amendment wins.

1. **Build order.** Group 7 (moderation recovery and the fail-open fix) is built first and alone. Group 8 (Gatekeeper batched once per turn) follows. Each is its own handoff with its own independent review. Both wait for the `gm-only-rule-visibility` review to pass, because they edit the same files.
2. **The chapter digest (tasks 9.1 to 9.5) is deferred, not cancelled.** Reason: the beat check already costs nothing for a story with no pending beats (`turns.ts`, post-publish beat check), so merging it with the summary saves at most one call per chapter, while the design needs a new job table, fenced claims, revision invalidation and a readiness barrier. The saving does not yet justify that risk. It is reconsidered after the bake-off reports real per-call costs. Task 9.6 (canon summary and rules in one call per audience) is independent of the digest and may be built after group 8. Task 9.7 applies to whatever of group 9 is built.
3. **If the digest is built later, play must never wait on a scheduled worker.** Today the summary is written by the memory worker on a schedule, the beat check runs inline after publication, and the next turn narrates from recent chapter prose whether or not the summary exists. The requirement "Next narration requires ready prior memory and beats" as written would make the next turn wait for a worker that runs on a best-effort 15-minute schedule. It is replaced by: (a) the digest is started right after publication, off the response path and never awaited by publication; (b) when generation finds the prior chapter's digest unfinished it claims and runs it inline under the same fenced claim before any Gatekeeper or narrator spend; (c) `memory_pending` is returned only while another worker holds a live lease, and for no longer than that lease; (d) when the digest has failed its retries, generation proceeds as it does today (recent prose in context, beats checked by the existing beat checker) and records that it did. The scheduled worker is the repair path only.
4. **Private beat conditions.** The note that an isolated private beat check "may add a call" stands, and the call-count table must show it, so the digest is not presented as a saving where it is not one.
5. **Nothing in groups 7 to 11 changes a default model.** Phase E (defaults, Jev for the judge tier) stays behind the owner's bake-off decision.

## Manager amendments made during the build of groups 7 and 8 (2026-11-22)

These record what was built and independently reviewed. Where they and the text above (D2, D3a) or the task wording disagree, these win. Evidence: `handoffs/history/done-notes-log.md`, the three Manager close entries of 2026-11-22 for group 7 and group 8 parts 1 and 2.

1. **What the moderation record covers (D2).** The recorded hash covers each submission's `content`, `proposals` and `take_as_fact`, not `entity_id` or `user_id`. Detaching attribution (account or entity deletion) never touches the turn, in any status. A `take_as_fact` action whose author is gone, or whose audit row cannot be written, is ruled by the Gatekeeper.
2. **Failed turns stay editable (D2).** An ordinary edit or addition on a `failed` turn with no live moderation claim is accepted and clears the recorded result, so the next attempt moderates the edited set. Every other non-open status refuses ordinary writes.
3. **Lineage is not ownership (D2).** A continuation turn's reference to its parent's result is set to null when the parent is removed; the child keeps its own recorded result, submissions and chapter.
4. **No separate adjudication lease (D3a).** The turn's generation claim is the only claim. A second generator after a stale recovery may pay for an action twice; one ruling is saved and both narrate it.
5. **Identity of a ruling (D3a).** A ruling is identified per action by a hash of its stable inputs before fencing (system prompt, proposal, progression model, universe rules text, the entity as serialized, the private-context and suppression flags). The model id, fence ids, sibling actions and the batch instruction are not part of it. There is no captured mode or config per turn and no stored fallback mode: the mode is read once per generation.
6. **All actions settle before a failure is exposed (D3a).** The Gatekeeper step waits for every admitted action, saves the successes, then throws the first failure in submission order.
7. **Batch contract (D3a).** Opt-in through `passes.gatekeeper = 'batch'`, default `per_action`. Two or more unruled actions are sent in batches of at most 8; one unruled action uses the per-action call. Each action is ruled independently, as in per-action mode, and the batch-only instruction says so; how actions combine is the narrator's job. Twice-invalid batch output falls back to per-action calls for that batch only; other errors fail the turn retryably with no fallback spend.
8. **No dice fields yet (D3a).** `uncertain`, `check_key` and `difficulty_tier` are not in any Gatekeeper schema. They are added with dice Phase C, when the check catalogs exist.
9. **File names.** The Gatekeeper migration and test are `20261123000013_gatekeeper_rulings.sql` and `supabase/tests/gatekeeper_rulings.sql`; the moderation follow-ups are `20261123000011` and `20261123000012`.
