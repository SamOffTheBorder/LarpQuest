## Context

Current generatePrompts reads raw chapters.prose and full entities.data, including all entities if entity_ids is empty. Media calls use null user attribution. publish_chapter currently enqueues extraction/memory only; no worker route drains image prompts. Inline queueChapterIllustration lacks claims/idempotency and prompt completion precedes chapter persistence. First slice repairs these concrete gaps.

## Goals / Non-Goals

Protect all prompt paths, produce durable post-publication work, pass owner-approved character references, bound owner spend and display a gallery. No portraits/style system, anchors, cover/place art, member requests, exports or latest-image hook. No image step in publication's critical path. Public prose may already disclose a story secret; projection protects explicit GM-only sources, not semantic secrecy of previously published fiction.

## Decisions

### D1. Fix existing privacy boundary first

image-context.ts is the only image text/render input projection. Apply existing extractGmNotes reader stripping BEFORE text model input, then select only touched/depicted same-story entities and fields explicitly member-visible under schema metadata. Unknown field visibility defaults excluded; no full data objects. Empty touched ids means chapter prose only, never every story entity. Exclude GM-only rules, private canon, private notes, unrevealed fields and exception descriptions; do not query universe_version_private. Rating is trusted policy metadata; no secret rule instructions. Entity display names/ids are projected only if member-visible.

Route existing generatePrompts and any legacy queued prompt processing through this helper before adding new producer. New and existing image text calls declare summarizer, resolve owner key/payer, Zod-validate output and log usage. Illustrator is renderer only in every migrated path, independent of digest mode. No digest input/output is reused. A free-form instruction to forget private inputs is not a projection.

Descriptor v2 is deliberately small:

```text
{ version: 2, proseHash, scenes: [
  { key: stable bounded string, prompt: string(1..1500),
    entityIds: distinct public depicted character ids, altText: string(1..300) }
] }
```

Zod plus semantic checks enforce unique keys, same-story allowed ids, no more than cap (0-3); zero scenes is valid. No location field/anchor. Prompt writers get no submissions, private rules/canon or hidden entity fields. One error-appended retry then typed retryable failure, with every billed attempt logged; transport/auth/budget backoff does not trigger renderer. Recheck current public revision before render, not just before prompt generation.

### D2. Durable producer outside publication

Use an authenticated images worker route (existing worker auth pattern), which first scans committed published eligible chapters and inserts one image_prompt_queue job per (chapter_id, prose_revision, pipeline_version). This repair scan IS the producer, not a best-effort caller callback. It runs on every scheduler tick independently of publication and repairs missed enqueues via unique insert/upsert-do-nothing. Scan is paginated with a durable per-story worker cursor in protected stories media metadata plus bounded repair scan; persist cursor only after enqueue commits. No image enqueue, model, reference read, budget admission or worker wait is inside publish_chapter or awaited by its response. If image tables/provider are down, publication is unchanged; later scan catches up.

Enablement records an enabled_since timestamp; only newly committed chapters after that point are automatically eligible. Initial rollout watermark avoids auto-generating historical chapters. Existing true flags receive rollout watermark, missing/false flags remain off. Repeated enablement affects future chapters only; old stored assets stay readable. Capture flag/cap/config/payer/prose hash at first enqueue; recheck current flag, owner and active revision before every paid call. Mode/settings changes never repurpose an in-flight job.

Extend existing prompt queue with revision/pipeline identity, lease token/deadline, captured public input/config, validated_result and prompt/render-enqueue checkpoints. Claims are atomic; stale recovery resumes from saved results. Save validated descriptors, chapter projection and child render job admissions before marking prompt work complete (one transactional finalization RPC). If DB persistence fails, reuse saved validated result. Enqueue rendering only, never call the legacy inline render loop.

image_render_jobs unique (chapter_id, prose_revision, scene_key, descriptor_version) owns one descriptor/scene. Each paid attempt records intent and claim token before spending. Reclaimed stale pre-dispatch work is safe to resume. An expired submitted attempt stays uncertain for provider-result/billing reconciliation, not automatic resubmission. Provider idempotency key uses job + attempt id when supported; lack of support never implies exactly-once provider behavior. Stale token cannot dispatch another attempt or commit. One automatic retry only for confirmed-unbilled transient failure. Refusals do not auto-retry. Keep sanitized failure codes, never raw provider/private data.

Upload immutable result bytes to deterministic attempt path with overwrite disabled; recover an existing verified object/result instead of rerendering after upload/finalization failure. Mark complete only after chapter_images projection and object metadata commit. Ambiguous returned image lost before persistence remains uncertain, not a silent new render.

### D3. Owner-approved references, one per depicted character

Add entity_reference_images.eligible boolean default false plus approved_by/approved_at; owner approval required, including when a GM uploaded it. Legacy uploads backfill false without regeneration or changing upload permissions. Owner-only approval RPC checks same-story entity, membership and public fictional-reference confirmation. Eligibility revoke stops subsequent dispatch even for snapshotted references. Upload/eligibility does not call a model.

Choose newest eligible approved upload per depicted character, tie-break id; descriptor order prioritizes first/focused character then remaining depicted characters. At most one per character, no unmentioned entity, no generated portraits/place/style references here. Validate same-story private Storage paths, MIME, byte/count limits and eligible status immediately before dispatch. Fetch server-side and pass bytes plus labels, not persistent signed URLs, to generateImage.

Use data-only image-capabilities keyed by resolved model id (evidence/date, MIME/bytes/count, sizes, conservative input/reference/output bound). No model ids at call sites and no genre branches. Unknown capability/price refuses dispatch. Truncate references deterministically to supported count/bytes, record omissions; unsupported-reference rendering is explicitly labeled text-only, not claimed consistent. Preserve optional gateway args for current callers and coordinate one transport implementation with sibling Phase D 4.6.

### D4. Money and per-chapter admission before first render

Payer of record is stories.owner_id with real verified user id for every prompt/media usage recorder and budget guard; preserve actor/worker/requester separately. Resolve the owner's API key for images, not another member/GM key silently charged as owner. No missing owner/null-user bypass. Every image-related existing call site must be updated, including legacy paths. Owner/key/config changes pause captured jobs for explicit repair/re-enqueue; never silently charge a new payer.

Story setting chapter_image_cap integer 0-3 default 3 for first slice; monthly_image_budget_usd finite >=0 default 5, UTC calendar month. Owner controls budget/cap; owner/GM can disable flag. Existing explicit flags preserved; new/missing flags off. Zero cap skips image text and render. Snapshot cap per chapter revision; edits do not reset chapter slots or create another automatic image allowance. Existing occupied scene slots count; no member/manual regeneration endpoints in this slice. Future player-characters-plus-two (max 20) is an owner decision, not current schema behavior.

A small image_attempts ledger combines reservation and attempt state; no separate image_budget_reservations table. Under story and payer advisory/row locks, admission verifies current flag/revision, cap slot, live owner, conservative price upper bound, image-month total and remaining general story/owner budgets INCLUDING outstanding image reservations. Reserve before EACH render physical attempt; concurrent final-allowance race permits only one. Text requests keep existing budget guard; image-prompt text has real owner usage/general caps, image sub-budget counts render inputs/references/output. Other text concurrency still has recorded-spend overshoot; do not claim the image reservation fixes all text spending.

Attempt fields: id/job nullable/story/payer ids, UTC month, reserved_usd, actual_usd nullable, state reserved/submitted/settled/void/uncertain, provider_request_id, usage_recorded and timestamps. usage_log has unique image_attempt_id nullable; every submitted provider call, including billed refusal/failure/invalid response, gets one actual usage row. No fabricated model call for a reservation. Cap uses settled actual charges plus outstanding reserved/uncertain upper bounds, not double-counted usage+reservations. Confirmed unbilled attempts void; unknown billing retains conservative reservation until authorized reconciliation. If actual charge exceeds bound or is missing, mark uncertain and stop further story dispatch; no claim SQL can bound an unbounded provider bill. Use provider account limits. Settlement repair is idempotent.

### D5. Minimal persistence and access

| State | Access and integrity |
| --- | --- |
| Existing story media JSON: flag, cap, budget, enabled_since and worker scan_cursor | Existing story_members reads; validating owner budget/cap and owner/GM flag RPC merges unrelated keys, no new direct writes; scan_cursor is service-only and excluded from client settings writes |
| entity_reference_images eligible/approval columns | Existing member upload/read policies retained; direct clients cannot forge approval; owner-only validating RPC, same-story entity/path |
| Existing image_prompt_queue revision/claim/result/checkpoints | Worker/service-only writes; raw snapshots owner/GM story_members reads only; safe status projection for members |
| image_render_jobs | RLS in creating migration; same-story member safe status SELECT via column grants/projection, service-only writes; no raw diagnostics/references exported |
| image_attempts | RLS in creating migration; owner/GM story_members accounting reads, service-only admission/settlement; retain payer and amounts across lifecycle |
| chapter_images additions job/prose_revision/scene_key/stale | Existing member RLS, service-only writes, same-story composite constraints, job linkage unique |
| usage_log.image_attempt_id | Existing story-member read scope; service writes, unique non-null attempt link, no client mutation |
| Existing private chapter-image and reference buckets | Preserve membership-gated reads and validated upload permissions; new output path story/chapter/job/attempt.ext inherits same policies; signing after membership check, no public bucket |

All service RPCs fixed search_path, revoked public/anon/authenticated EXECUTE and explicit worker/actor/story authorization. Use safe column grants, not row RLS alone, for raw snapshots. Audit reference-eligibility/entity-affecting changes through entity_history; rollback uses compensation. No new storage bucket/preset table.

### D6. Lifecycle and compatibility

Prose edits mark existing gallery images stale and queued jobs obsolete; no auto-rerender. Prompt producer does not treat an edit as a new publication. A later explicitly approved rerender feature needs new scope and must retain chapter slot accounting. Archive hides images from gallery and safe reads and pauses jobs; restore exposes only exact matching current revision, with stale assets labeled historical. Rollback excludes rolled-back revisions from rendering/current reads, cancels unsent reservations by void accounting and retains billed/uncertain attempts. No new latest-image hook or export path.

Chapter hard-delete (existing owner operation, not authorized in this dispatch) must not cascade billed attempts/reservations: nullable job/chapter links ON DELETE SET NULL; story/payer/month/amount remain in ledger and usage_log. Existing chapter_images cascade can remain because it is a display projection, never accounting source. Test the real delete_chapter function after archive; no RESTRICT relationship may break it. Job references used only for accounting must similarly survive as nullable links. Existing story deletion policy must preserve or anonymize billing amounts as already required, never free cap by cascade.

Legacy chapter_images remain gallery-readable. Legacy string prompts adapt only for display without invented entity ids; preexisting pending prompts with no safe provenance become review_required and cannot render. Existing unclaimed prompt jobs are regenerated through public projection once, with versioned identity; already completed/uncertain images are never bulk-resubmitted. No automatic legacy rerender. Disable legacy queueChapterIllustration inline loop and route all permitted renders through claim/admission; no bypass endpoint.

### D7. Gallery and measurable reference evidence

Member-authorized gallery shows only completed current published unarchived images by default, historical/stale assets separately labeled if exposed. Existing text readers/exports unchanged, no inline anchors or share/export expansion. Error status is sanitized and local to image job. Reference inputs and approval metadata do not enter public gallery URLs/alt text.

Consistency is evaluated, not guaranteed: sibling six artist cases use three identical prompts with/without fixed approved references and a human 1-5 rubric for identity/clothing continuity, reference adherence, scene correctness and rating compliance. Paid evaluation needs separate per-run owner consent. Unit verification intercepts actual gateway payload to prove approved bytes/labels were sent and ineligible/unmentioned bytes absent.

## Later phases

Portraits from sheets defer safely because approved uploads suffice. Style bible/presets defer because existing appearance is retained as configuration. Anchors/inline placement defer because gallery works across edits. Place art and cover are independent assets. Member requests defer until owner opt-in plus atomic all-kind user/story rate admission exists. Exports defer while existing text exports work. Latest-image/overlay projection defers because no gallery requirement needs it. No tasks implement these features.

## Risks / Trade-offs

Polling adds image latency but supplies durable repair without publication coupling. Unknown prices/capabilities stop images. External billing/result loss needs reconciliation, not automatic retries. Public prose cannot be made semantically secret by removing explicit GM blocks. Model quality/defaults remain owner choices.

## Migration Plan

Privacy/routing first; additive prompt/render/accounting/eligibility migrations with same-transaction RLS and collision checks; then producer/worker, owner controls and gallery. Activate producer only after admission and legacy bypass removal pass independent review. Existing missing flags off; old assets retained. Revert by pausing producer/dispatch, retaining jobs/reservations/images and reconciliation access. Implementation uses authorized local SQL/RLS/concurrency tests and web/docs checks; no production promotion here.

## Open Questions and checkpoint

Owner confirms default cap 3 vs later player-characters+2/max20, monthly $5, default-off stance and artist winner. Manager assigns shared reference-transport claim and reviews this revision. High-complexity proposal allocation applies; all revision artifacts complete pending validation. Resume CLI status and revision done note; no digest dependency or automatic build.

## Manager review of revision 2 (2026-11-22): binding amendments

Revision 2 is accepted as the first slice with the amendments below. Where an amendment and the text above disagree, the amendment wins.

1. **Build order.** Group 1 (public projection for image prompts, role and payer repair) closes a privacy gap that exists today and is built first, as its own handoff with an independent review, after the `gm-only-rule-visibility` review passes. Groups 2 to 5 follow only after the model-tiers groups 7 and 8, because they share `turns.ts`-adjacent publication code and the worker routes.
2. **Images must not wait for the schedule.** The post-publication scan is the repair path. The normal path starts the image producer right after publication, off the response path and never awaited by publication, so a chapter's images begin within seconds, not at the next scheduled run. A failure to start it is logged and left to the scan.
3. **Dice and creator changes are not dependencies of this slice** and this slice adds none on them.
4. **Paid calls.** Every test in this slice is mocked. The six-case consistency rubric in task 5.3 needs real renders and is run only with the owner's approval for that run, with a stated spend ceiling.
5. **Migration timestamps** are assigned by the Manager at handoff time, one build at a time, so they cannot collide with the dice, creator or digest migrations.
