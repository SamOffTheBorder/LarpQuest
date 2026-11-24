# Done note: spec revision, model tiers and images

**By:** Codex, Worker / spec author (GPT-6 session)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-spec-revision-model-tiers-and-images.md`

## Result
Done: both revision-2 spec packages are revised and validate; application implementation and independent Manager review remain outside this authoring dispatch.

## What was done

- Revised proposal, design, tasks and all eight delta specs in `openspec/changes/model-tiers-and-pass-consolidation/` (11 files).
- Revised proposal, design, tasks and all five delta specs in `openspec/changes/image-generation-expansion/` (8 files).
- Moderator remains separate at lock with current model contract/failure behavior. Early recovery closes the existing missing-outcome generation gap; continuations inherit verified proof. Gatekeeper batching stays at generation, with per-action fallback, privacy-safe public projections and idempotent proposal persistence.
- Digest is summary plus eligible beats only, with fenced component attempts/checkpoints, edit/lifecycle invalidation and next-narration readiness. Image prompts are an independent public-only summarizer call.
- Image first slice repairs existing leak and absent producer, uses approved uploaded references, real owner payer and caps, and gallery only. Producer is a durable post-publication repair scan, never awaited by publication. Larger image features are retained under Later phases with reasons to defer and no tasks.
- Model tasks: **17 new tasks** in groups 7-11; **37 total existing/new task ids** including the concurrent 4.5a/4.5b split. A/D's **13 task lines** retained, with original ids/text/checkboxes; A 1.1-1.4 were already checked by concurrent builder, 1.5 unchecked; D remains unchecked. No authoring completion was represented as implementation completion. Old B/C ids are explicitly reserved/superseded. E and F remain; E/default activation retains owner gates.
- Image tasks: **14 replacement first-slice tasks**, all unchecked. Every new task is under two hours and includes named files/checks. Existing D 4.5b is bound by the addendum to task 10.1 (90 minutes with its file/test scope), not duplicate/unbounded work.
- Respected the concurrent round-1 bake-off handoff: current contracts, offline price snapshot, canonical `apps/web/scripts/bakeoff/fixtures/`, no future-schema imports or paid reference comparison. Historical A/D lines are retained; explicit addenda reconcile their superseded paths/wording.
- Existing authoring claim rows in `handoffs/STATUS.md` already cover both changes and remain retained for Manager close; no competing claim or Manager status edits made.

## Finding-to-requirement/task coverage

M = `openspec/changes/model-tiers-and-pass-consolidation/`; I = `openspec/changes/image-generation-expansion/`. Requirement titles below are exact. All fix-before-build findings are covered; owner-decision and missing-task findings are included for completeness.

| Review finding | Named requirement / design | Implementation task(s) |
| --- | --- | --- |
| M1 fix-before-build: wrong Gatekeeper timing and missing moderation recovery/fail-open | M specs/room-safety: Recorded moderation gates all generation; Submission-level moderation pass. M specs/gatekeeper: Proposal evaluation against universe rules and entity state. Design D2/D3a | M 7.1-7.3, 8.4 |
| M2 fix-before-build: continuations bypass moderation | M specs/room-safety: Continuation inherits verified moderation | M 7.1, 7.3 |
| M3 fix-before-build: malformed adjudication loses moderation block | M specs/room-safety: Submission-level moderation pass; M specs/gatekeeper: Structured verdict output. Separate calls make batch parsing unable to change moderator verdict | M 7.2, 8.2-8.4 |
| M4 fix-before-build: GM-only reason leakage | M specs/consolidated-passes: Private-context public rulings are fixed projections; M specs/room-safety: Submission-level moderation pass | M 7.3, 8.1, 8.3 |
| M5 owner-decision: small-model shape/fallback | M specs/gatekeeper: Structured verdict output; M specs/model-bakeoff: Jev promotion proves identity and has a fallback; D3a/D8 | M 8.2, 8.4, 10.1 |
| M6 fix-before-build: summary/beat timing and image privacy contradiction | M specs/consolidated-passes: Digest schema is summary plus eligible beats; Next narration requires ready prior memory and beats; M specs/image-prompts: Illustrator model role | M 9.1, 9.4; I 1.1, 4.1 |
| M7 fix-before-build: fallback crash/double billing | M specs/consolidated-passes: Digest fallback is fenced and checkpointed; scenarios Worker dies mid fallback and Worker dies mid request | M 9.2-9.3 |
| M8 fix-before-build: duplicate proposals on separate-mode retry | M specs/consolidated-passes: Retry-stable adjudication and proposal identity | M 8.1, 8.3-8.4 |
| M9 owner-decision: attribution and concurrent recorded-spend overshoot | M specs/gatekeeper: Gatekeeper usage logging; M specs/ai-gateway: Cost accounting on every call; D3a/Risks | M 8.4, 11.1, 6.1 |
| M10 owner-decision: Jev identity/schema/policy/price/p95 and missing fallback | M specs/model-bakeoff: Jev promotion proves identity and has a fallback; D8 exact identity evidence, P=1/4/8, >=3 repeats, 100% eventual parse, >=95% agreement, zero mandatory misses | M 10.1, 11.1; existing 5.2-5.4 owner gates |
| M11 fix-before-build: inaccurate call table and nonexistent image producer | M proposal Call counts and evidence (current image text 0; lock1, generationG, extractor1/digest1/I); I specs/image-prompts: Post-publication prompt generation | M 9.7, 6.1; I 4.1, 4.3 |
| M contradiction: image schema size/privacy/enqueue ownership | M specs/consolidated-passes: Digest schema is summary plus eligible beats; M specs/image-prompts: Illustrator model role; both proposals Dependencies | M 9.1; I 1.1-1.2, 4.1 |
| M missing mode/config snapshot task | M specs/consolidated-passes: Retry-stable adjudication and proposal identity; Revision ownership and protected recovery | M 8.1, 8.4, 9.2 |
| M missing prose-edit recomputation task | M specs/consolidated-passes: Revision ownership and protected recovery | M 9.5 |
| I1 fix-before-build: existing raw prose/full entity leak | I specs/image-prompts: Image prompts are genre-agnostic; scenario No GM-only content in image prompt; D1 explicitly routes existing generatePrompts | I 1.1 |
| I2 fix-before-build: absent producer/worker | I specs/image-prompts: Post-publication prompt generation; D2 durable authenticated scan/cursor/repair | I 2.1, 4.1, 4.3 |
| I3 fix-before-build: sibling digest contradiction | I specs/image-prompts: Post-publication prompt generation; Bounded public scene descriptors; M specs/image-prompts: Illustrator model role; proposals Dependencies | I 1.1-1.2, 4.1; M 9.1 |
| I4 fix-before-build: wrong payer/null user/late limits/member spend | I specs/image-rendering-controls: Owner payer and real attribution; Atomic monthly and chapter admission; no paid member endpoints in slice | I 1.2, 2.2, 3.2, 5.1 |
| I5 fix-before-build: duplicate renders/lost prompts/inline bypass | I specs/image-rendering-controls: Durable claims and legacy migration; I specs/chapter-illustration: Illustration failure handling; I specs/image-prompts: Post-publication prompt generation | I 2.1, 4.1-4.2 |
| I6 fix-before-build: archive/delete/edit/rollback undefined | I specs/image-rendering-controls: Private durable accounting and lifecycle; D6 SET NULL accounting and real archive/delete compatibility | I 2.2, 2.4, 4.2, 5.2 |
| I7 fix-before-build: publication independence | I specs/chapter-illustration: Manga-panel image generation from prompts; scenario No image step delays publication. I specs/image-prompts: Publication while provider down | I 4.1-4.3 |
| I8 owner-decision: overbuild/default-on/cap20 | I proposal Owner decisions and Later phases; I specs/chapter-illustration: Per-story illustration opt-in; Manga-panel image generation from prompts. Default off/cap3, later PCs+2/max20 | I 2.4, 5.1; no deferred-feature tasks |
| I9 missing tasks/untestable consistency | I specs/story-visual-assets: One reference per depicted character; I specs/image-rendering-controls: Durable claims and legacy migration; D6 legacy migration and D7 measurable six-case 1-5 human rubric | I 1.1-1.2, 2.3-2.4, 3.1-3.2, 4.1-4.3, 5.3; M 4.6/10.1 future owner-approved evaluation |

## Checks

| Check (from handoff) | Result | Output or evidence |
| --- | --- | --- |
| npx openspec validate model-tiers-and-pass-consolidation | pass, exit 0 | `Change 'model-tiers-and-pass-consolidation' is valid` |
| npx openspec validate image-generation-expansion | pass, exit 0 | `Change 'image-generation-expansion' is valid` |
| No requirement specifies shared moderation/Gatekeeper call or image output in digest | pass | Automated spec scan plus explicit revised role/ownership contracts; lockReviewSchema absent from all revised specs |
| Every requirement has SHALL/MUST and exactly-four-hash scenarios | pass | Model: 30 requirements / 79 scenarios; image: 13 requirements / 37 scenarios |
| Every task path exists or marked new | pass | `all task paths exist or marked new` for both files; zero missing-unmarked paths |
| Unique task ids / new task counts | pass | Model 37 unique ids (17 new); image 14 unique ids |
| A/D progress preserved | pass | Existing A 1.1-1.4 checked, 1.5 unchecked; D 4.1-4.7 including 4.5a/4.5b retained unchecked; no renumber/check by revision author |
| Required privacy/publication scenarios | pass | I image-prompts: No GM-only content in image prompt; I chapter-illustration: No image step delays publication; M consolidated-passes: Workers unavailable |
| Independent review | pending, not performed | Author validation is not independent approval; Manager must review revision before new turn-loop implementation |

Final validation output:

```text
Change 'model-tiers-and-pass-consolidation' is valid
model_exit=0
Change 'image-generation-expansion' is valid
image_exit=0
```

Static acceptance output:

```text
model-tiers-and-pass-consolidation: 37 unique task ids; all task paths exist or marked new; 30 requirements/79 scenarios; contract scan PASS
image-generation-expansion: 14 unique task ids; all task paths exist or marked new; 13 requirements/37 scenarios; contract scan PASS
Model new tasks: 17 (groups 7-11). Image replacement first-slice tasks: 14.
A checkboxes retained: 1.1-1.4 complete, 1.5 unchecked. D ids retained incl. 4.5a/4.5b, all unchecked.
```

## Failed or skipped

- One initial oversized shell write invocation was rejected before execution: `CreateProcessAsUserW failed: 206 (The filename or extension is too long.)`. No files changed from that call. Split subsequent writes completed successfully. No validation failures.
- App tests/typecheck/build, docs build and local SQL/RLS/advisors were skipped: this is spec-only work, with no app/migration changes authorized. Their implementation tasks are retained.
- No model/image calls, paid API calls, live catalog requests, database commands, commits, deployment, deletion or live-target writes were made. Prices remain supplied historical estimates, not verified current prices.
- Independent Manager review and later owner gates are pending, not cleared. No paid visual consistency results are claimed.

## Bug root causes recorded for implementation

1. Moderation transport errors occur after status becomes locked; generation checked status but not completed moderation, and locked-to-failed recovery was absent. Tasks 7 close both guard and recovery gaps.
2. Failed-generation retries rerun Gatekeeper and inserts had no stable proposal identity. Tasks 8 add captured revision/result reuse and uniqueness in every mode.
3. Image privacy filtering existed at display time, while raw prose/full entity data crossed the model boundary. I 1.1 moves projection before every existing/new image text call.
4. A later publication RPC stopped enqueueing images and no image worker route exists. I 4.1/4.3 install independent post-publication producer/repair and drain.
5. Inline renders lacked claims/idempotency; prompt completion preceded persistence; null user disabled owner cap checks. I 1.2/2/4 specify owner attribution, atomic admission and fenced persistent recovery.

## Questions for the owner

No answer is required to finish this revision. Before later activation, confirm:

- First-slice cap 3 (setting 0-3); later player-characters-plus-two/max20 remains available only through future approved scope.
- Recommended default-off new stories and USD5/story/UTC-month image cap; existing explicit flags preserved.
- Writer/artist winners, candidate list, per-run spend ceiling, Jev identity/eligibility/fallback and new default profile after owner-approved evaluation.

Manager-decisions assessment: no binding decision rejected. Added conservative clarifications: (1) next narration returns memory_pending until summary/beats ready rather than silently weakening retrieval; (2) private beat conditions cannot share public-summary input, so isolated beat_checker may add a call; (3) ambiguous submitted provider attempts require reconciliation, since a SQL lease alone cannot prevent duplicate external billing; (4) post-publication repair scan owns image enqueue to avoid image-table/provider availability gating publication. These trade-offs are explicit, with tests and cost caveats.

## Review

**Reviewer:** Pending Manager assignment; must be a different agent than the author.
- No independent verdict is asserted. New turn-loop build waits for Manager review of revision 2. Existing A/D work continues under its already authorized handoffs.

## Next

Manager reviews both packages and the coverage table, assigns the shared reference-transport file claim, then hands off early moderation safety 7 separately from generation batching 8. Image first slice can start with privacy 1 independently of digest. Keep authoring claims until Manager closes them; preserve owner gates for spending/default promotion.
