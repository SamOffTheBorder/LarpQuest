# Done: independent review of model-tiers-and-pass-consolidation and image-generation-expansion

Reviewer: Claude (Opus subagent). Read-only review; this file is the only write. Standard: project CLAUDE.md constraints and current code. Paths in evidence are relative to `apps/web/src/` unless they start with `supabase/` or `openspec/`.

---

## 1. model-tiers-and-pass-consolidation

**Verdict: BUILD AFTER FIXES for Phases A, C, D and F. REWORK Phase B. Phase E stays gated on the bake-off.**

### Findings (ranked)

1. **Phase B moves the Gatekeeper from generation time to lock time, and the spec treats that as a merge instead of a move.** `fix-before-build`
   - Evidence:
     - The Gatekeeper runs inside generateTurn (`lib/engine/turns.ts:760`), not at lock. Moderation runs at `turns.ts:630`.
     - The proposal call table labels "Lock checks 1 + P" and cites `turns.ts:1178`. That call is reached from generateTurn.
   - Why it matters:
     - A deadline lock or sweep needs only membership (`turns.ts:580-655`). Any member, or the sweep, would now trigger Gatekeeper-sized spend at lock.
     - `turn-state.ts:30-35` has no locked to failed transition. The room-safety delta's "turn remains recoverable" therefore has no mechanism behind it.
     - An existing fail-open path: a moderation transport error leaves the turn `locked` with no moderation status, and generateTurn accepts a locked turn (`turns.ts:726`). Today that turn can be narrated unmoderated.
   - Fix:
     - Specify the transport-failure state: either a new transition or a lock_review status of `pending_retry`.
     - Make generateTurn refuse to start until a completed lock_review exists (merged mode) or a moderation status exists (separate mode).
     - Fix the existing gap at the same time.
     - Correct the call table's labels and cite the real lock path.

2. **Continuation turns bypass lock review.** `fix-before-build`
   - Evidence: continueFight (`turns.ts:888`) inserts a locked continuation turn directly, with no moderation and no lock_review.
   - Why it matters: under the merged-mode rule in finding 1, continuations either deadlock or need an exemption. The design is silent on which.
   - Fix: state that continuations reuse the parent turn's lock_review (no new submissions are involved), and add a task and a scenario for it.

3. **Moderation and adjudication fail together.** `fix-before-build`
   - Evidence: design D2. Two parse failures discard the whole merged output, moderation degrades to flag, and every action gets FALLBACK.
   - Why it matters:
     - A malformed dice tuple on action 4 voids a valid `block` verdict, so unsafe content proceeds as "degraded flag".
     - Today a Gatekeeper parse failure never weakens moderation.
     - This contradicts the room-safety requirement "Merging MUST preserve content-rating ... protections".
   - Fix: parse the moderation part on its own schema first and keep it if valid. If only the moderation part fails, rerun moderation alone (one separate call) before degrading. A `block` must never be lost to a failure in the action part.

4. **The merged call can leak GM-only material.** `fix-before-build`
   - Evidence:
     - `turns.ts:1506` merges private (GM-only) rules into adjudication context.
     - The moderation `reason` is stored in `turns.moderation_reason`, which members can read, with no redaction (`lib/moderation/moderate.ts`).
     - The Gatekeeper alone redacts when privateContext is set (`lib/engine/gatekeeper.ts:196-199`).
   - Why it matters: in merged mode the moderator sees private rules and entity data, so its free-text reason or detail can quote them to players.
   - Fix:
     - Constrain the moderation reason to an enum code plus a short sanitized string.
     - Apply the existing gatekeeper redaction to every member-visible field of lockReviewSchema.
     - Add a scenario: a private rule never appears in moderation_reason.

5. **The merged call may not scale to 8B/14B local models, and the separate-mode switch is manual only.** `owner-decision`
   - Evidence: D2 uses an exact-length array of N actions with id coverage and optional dice tuples. There is no automatic fallback to separate calls.
   - Why it matters:
     - Exact-coverage arrays are the shape small models fail most often.
     - With parse exhaustion degrading both moderation and adjudication (finding 3), a local-preset story would play with every ruling set to FALLBACK.
   - Fix (pick one):
     - Auto-split to separate calls above a threshold of P actions, or after one parse failure.
     - Or disallow merged mode on local presets until a bake-off fixture shows a pass rate of at least X% at P = 1, 4 and 8.

6. **The digest changes beat timing and summary latency, and its input conflicts with the image privacy boundary.** `fix-before-build`
   - Evidence:
     - D5 says digest mode disables the inline runBeatCheck. Today that check runs awaited inside generateTurn (`turns.ts:903`), so beats arm before the next turn opens.
     - D4 feeds the digest GM-stripped prose plus relevant entities, retrieval bias and pending/armed beats, all in a call that also writes image prompts.
   - Why it matters:
     - **Beats arm late:** a queued beat check can arm after the next turn locks.
     - **Summaries arrive late:** retrieval for the next turn reads the summary, which now sits behind a larger schema and a queue.
     - **Leak:** a single call that sees arc beats and entity data and also writes provider-bound image prompts can leak spoilers. Image design D2 explicitly forbids that ("Manager must reconcile").
   - Fix:
     - Specify that the next turn's narration waits for, or degrades gracefully without, the digest. Add a scenario "next turn opens before digest completes".
     - Remove image prompts from the digest. Image prompts come from a separate public-projection call, so the digest keeps only summary plus beats.

7. **Digest failure path and double billing.** `fix-before-build`
   - Evidence: D4 says two parse failures run separate fallbacks. The proposal admits that savings are not guaranteed on the failure path.
   - Why it matters:
     - Worst case: 2 failed digest attempts + summary (up to 2) + image prompts (up to 2) + beat (up to 2).
     - The fallback calls run after a worker crash unless component checkpoints are written before each fallback call.
     - The spec's crash scenario covers "after storing valid digest", not "mid-fallback".
   - Fix:
     - Checkpoint each component as it completes.
     - Fence fallback calls with the lease (compare-and-set on the claim token) before spending.
     - Add a scenario for a worker that dies mid-fallback.

8. **Separate mode keeps non-idempotent proposal inserts on retry.** `fix-before-build`
   - Evidence:
     - `persistProposal` inserts without an idempotency key (`lib/engine/gatekeeper.ts:191`).
     - Every failed to generating retry reruns the Gatekeeper (`turns.ts:760`), adding rows and spend.
     - The gatekeeper delta says merged results are "reusable on retries" but says nothing about separate mode.
   - Fix: key proposals on (turn_id, submission_id, attempt) or reuse the existing ruling on retry, in both modes. This also corrects the call table: today P is billed per retry.

9. **Usage attribution changes meaning.** `owner-decision`
   - Evidence: the gatekeeper delta logs merged usage under `moderator`, with no gatekeeper rows.
   - Why it matters: per-role cost reports and any role-based budget view will show Gatekeeper cost as moderation. BudgetGuard is a pre-call recorded-spend check (`lib/ai/spend.ts:22-67`) with no reservation, so concurrent lock calls can overshoot.
   - Fix: add a `usage_log.purpose` or `merged_roles` column, or label it in the UI. Accept or document the overshoot.

10. **Jev (Phase E) needs proof before it can be a default.** `owner-decision`
    - The bake-off must prove all of the following:
      - **Identity:** the router endpoint returns the intended System One model, shown by response metadata or a provider header recorded in the artifact.
      - **Schema reliability:** a lockReviewSchema and digest pass rate on known-answer fixtures at P = 1, 4 and 8, after retries.
      - **Policy:** block/flag accuracy on the injection and content-rating fixtures.
      - **Cost and speed:** p95 latency, and the real routed price from billed usage rather than the vendor list price.
    - Never ship a router id as a default without a configured fallback model for router-unavailable and auth errors. Add a task for that fallback, because none exists.

11. **The call table is inaccurate.** `fix-before-build` (docs only)
    - I is effectively 0 today: nothing enqueues image prompts (`supabase/migrations/20260826000003_publish_chapter_continues.sql:65`), and no worker route calls `runOneImagePromptGeneration` (`lib/engine/image-prompts.ts:121`; the only routes are `app/api/worker/{deadlines,extract,memory}`).
    - The "before" totals therefore overstate the savings by one call per chapter.
    - The Gatekeeper row belongs under generation, not lock.

### Contradictions and missing tasks

- The digest image part allows a maximum of 3 strings (design D4). The image change requires up to C = 20 descriptors of up to 4000 characters, with a public-only input. These cannot both hold.
- "Do not opportunistically repair its image enqueue discrepancy" (D5) leaves the opt-in digest as the only path that ever generates image prompts. That is an undeclared feature change for opted-in stories.
- Settings changes must not alter in-flight mode, but no task snapshots the mode onto the turn or job row.
- edit_chapter_prose re-arms only extraction (`supabase/migrations/20260905000003_chapter_lifecycle.sql:380-453`). No requirement re-runs the digest, summary or beats after a prose edit.

### Minimal first slice

1. Phase A (tiers mapping), unchanged.
2. Fix the existing fail-open path: generateTurn refuses a locked turn with no moderation status, plus a locked to failed/open recovery transition.
3. Proposal idempotency on retry.
4. Digest = summary plus eligible beats only (no image part). Give it a fenced claim and component checkpoints, plus a scenario covering the next turn racing the digest.
5. Hold merged lock review (Phase B) until findings 1-5 are specified.

---

## 2. image-generation-expansion

**Verdict: REWORK.** Reduce the scope and resolve the sibling contradiction first.

### Findings (ranked)

1. **The current pipeline already leaks GM material to the image provider, and no task fixes it.** `fix-before-build`
   - Evidence, in `lib/engine/image-prompts.ts`:
     - generatePrompts reads raw `chapters.prose`, which is not GM-stripped (lines 177 and 204).
     - It reads full `entities.data` (lines 179 and 201).
     - With empty entity_ids it sends every entity in the story (line 196).
   - Why it matters: GM notes and private entity fields go to a third-party image provider. Design D2's public projection (`image-context.ts`) fixes this only for new code paths.
   - Fix: task 0 builds the public projection and routes the existing generatePrompts through it before anything else.

2. **The image pipeline is not running today, and the design assumes it is.** `fix-before-build`
   - Evidence:
     - publish_chapter no longer enqueues image prompts (`supabase/migrations/20260826000003_publish_chapter_continues.sql:65`).
     - There is no worker route for image prompts (only `app/api/worker/{deadlines,extract,memory}`).
     - The sibling change refuses to repair the enqueue (its D5).
   - Why it matters: Phase A builds jobs and reservations on top of a producer that never fires. The stated prerequisite, the sibling digest, is an opt-in path only.
   - Fix: own the enqueue repair here, or replace image_prompt_queue with image_render_jobs produced by publish_chapter directly. Add the task either way.

3. **The image design and the sibling digest contradict each other.** `fix-before-build`
   - Evidence:
     - Size: image D1 allows up to C = min(PCs + 2, 20) descriptors of up to 4000 characters each, while the sibling D4 imagePart allows a maximum of 3 strings.
     - Privacy: image D2 says privileged digest inputs require a separate safe call, while the sibling D4 is a single call over beats and entities.
   - Why it matters: one of the two designs must lose. As written, implementing both either breaks the image cap or leaks.
   - Fix: image descriptors come from their own illustrator/summarizer call over the public projection only. Drop the image part from the sibling digest. Record this in both changes.

4. **Money: the wrong payer, missing rate limits, and limits that arrive late.** `fix-before-build`
   - Evidence:
     - **Payer:** D6 names the requesting member as payer, but calls use the story owner's API key. A member therefore spends the owner's money while only the member's user cap counts.
     - **Null user today:** media calls pass a null user to usage and budget (`lib/engine/chapter-illustration.ts:214-215`; `lib/engine/image-prompts.ts:210-211`). readUserCap returns null for a null user (`lib/ai/spend.ts:89-107`), so no user cap applies.
     - **Uncovered requests:** the 10/user/hour and 30/story/hour limits cover only passage requests (spec, Interactive passage requirement). Member portrait and place-art requests have no rate limit.
     - **Timing:** the 10/30 limits are task 5.2 and the $5/story/month cap is tasks 5.4-5.5, but member-request UI lands before Phase E.
   - Why it matters: any member can drain the owner's key with no per-story monthly cap until Phase E ships.
   - Fix:
     - Enforce the story monthly cap and all request rate limits, for every member-initiated kind, in Phase A inside the same reservation transaction.
     - Charge the owner's budget as the payer of record and keep the member as requester.
     - Add an owner toggle for whether members may request paid images at all, default off.
     - Pass a real user id on every media call.

5. **Duplicate renders and lost prompts on retry.** `fix-before-build`
   - Evidence:
     - `queueChapterIllustration` renders synchronously in a loop with no claim or idempotency (`lib/engine/chapter-illustration.ts:113-143`).
     - Uploads use `upsert: true` (line 225).
     - The prompt row is marked complete before the chapter update (`lib/engine/image-prompts.ts:139-140`), so an update failure loses the prompts.
     - Illustration failures are swallowed (lines 147-155).
   - Why it matters: D5's "ambiguous attempts never resubmitted" needs an idempotency key per descriptor (chapter_id, descriptor key, version) that the legacy path lacks. Migrating legacy rows into image_render_jobs must not resubmit.
   - Fix: unique key on render jobs, mark complete only after persistence, and add a task to retire queueChapterIllustration's inline loop.

6. **Lifecycle: archive, delete, edit and rollback are unspecified.** `fix-before-build`
   - Evidence:
     - delete_chapter requires archive first, then cascades chapter_images and image_prompt_queue (`supabase/migrations/20260905000003_chapter_lifecycle.sql:180, 228-231`).
     - archive and restore exist (lines 273-309).
     - edit_chapter_prose re-arms only extraction (lines 380-453).
     - Design D7 covers only "rollback".
   - Why it matters:
     - Cascading image_render_jobs and image_budget_reservations deletes spend records and corrupts the monthly cap. A RESTRICT key breaks delete_chapter.
     - Edited prose keeps stale images and anchors.
     - Archived chapters' images stay visible through the "latest image" hook unless filtered.
   - Fix:
     - Use ON DELETE SET NULL for spend and reservation rows (or record spend in usage_log only).
     - Filter archived chapters from reads, hooks and exports.
     - Define image behaviour on prose edit: mark images stale, with no auto-rerender.
     - Add scenarios for each case.

7. **Publication independence: confirm and test it.** `fix-before-build`
   - Evidence: illustration currently runs inside the prompt worker, after publication.
   - Why it matters: the turn-on-by-default proposal for new stories plus in-transaction reservation must never sit in publish_chapter's transaction.
   - Fix: add an explicit scenario "budget refused / provider down, so the chapter publishes and the job stays pending or skipped".

8. **Over-build.** `owner-decision`
   - These pieces are not needed for consistent character images:
     - `visual_style_presets` as a table (make it a config constant);
     - covers, place art, passage illustration, exports, the anchor system (D7) and the latest-image hook (D8);
     - a separate `image_budget_reservations` table (use usage_log rows with status `reserved/settled/void`);
     - descriptors up to 4000 characters and a cap of 20 per chapter.
   - Defaulting illustration on for new stories, given costs that are still unknown per image (sibling proposal: per-image price unknown), should be the owner's call. Recommend default off until the bake-off prices the artist model.

9. **Missing tasks and untestable scenarios.**
   - There is no task for:
     - the enqueue or worker route;
     - the existing leak fix;
     - real user ids on media calls;
     - migrating legacy chapter_images and entity_reference_images to the v2 descriptor.
   - "Consistent character appearance" has no measurable acceptance check. Tie it to the sibling bake-off's six reference cases with a human rubric.

### Minimal first slice (consistent character images)

1. **Public projection:** add `image-context.ts`, with GM-stripped prose and public entity fields only, and route the existing generatePrompts through it.
2. **Producer:** give publish_chapter, or a post-publish worker route, the job of enqueueing one prompt job per chapter, with a claim and an idempotency key.
3. **References:** for each depicted character, attach at most one owner-approved uploaded reference image (an `eligible` flag on entity_reference_images) to the render call.
4. **Money:** owner as payer of record with a real user id, a story monthly cap checked before each render, and a per-chapter cap of 1-3 images.
5. **Display:** gallery only. No anchors, passage art, place art, covers, exports or member-initiated requests.

---

## Dependencies between the two changes

- The image change lists the sibling digest as a prerequisite, but the sibling refuses the enqueue repair and caps image prompts at 3. Resolve this by decoupling: image prompts become their own public-projection call owned by the image change, and the sibling digest drops its image part.
- The sibling's gateway reference support (bake-off) is the only piece the image first slice needs from it.

## Checks run

None executed. This was a read-only review: no tests, no database commands and no model calls. All evidence comes from reading the files cited above.
