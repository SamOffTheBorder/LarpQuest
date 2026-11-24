# Handoff: revise the model-tiers and image-generation specs after independent review

**From:** Manager  **To:** Spec author (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` revision 2; `image-generation-expansion` revision 2

## Goal
Both OpenSpec changes are revised so the turn-loop and image work can be built safely: the risky merged lock call is replaced by a smaller change, the two specs stop contradicting each other, and the image change shrinks to a first slice that fixes what is broken today. Spec files only; no application code.

## Read first
- `handoffs/2026-11-22-done-review-spec-model-tiers-and-images.md` in full (the independent review: verdicts, ranked findings with code evidence, minimal first slices, dependencies)
- `openspec/changes/model-tiers-and-pass-consolidation/` and `openspec/changes/image-generation-expansion/` (what you are revising)
- The original briefs: `handoffs/2026-11-22-spec-model-tiers-and-pass-consolidation.md`, `handoffs/2026-11-22-spec-image-generation-expansion.md`
- The code the review cites: `apps/web/src/lib/engine/turns.ts` (about lines 630, 726, 760, 1178, 1506), `turn-state.ts` (lines 30 to 35), `image-prompts.ts` (lines 177 to 204), `chapter-illustration.ts` (lines 210 to 215), `supabase/migrations/20260826000003_publish_chapter_continues.sql` (line 65)
- `openspec/changes/gm-only-rule-visibility/design.md` (GM-only rules and canon now live in a private table; anything shown to players or sent to an image provider must not include them)

## Manager decisions (binding)
### model-tiers-and-pass-consolidation
1. **Drop the merged moderator plus Gatekeeper call.** The moderator stays where it is, unchanged in input, output and failure behavior. Phase B becomes: the Gatekeeper is called **once per turn for all player actions** at its existing point in the flow (generation time, not lock), instead of once per action. Keep per-action results, soft-fail behavior as in `gatekeeper-soft-fail`, and a fallback to per-action calls when the batched call fails Zod twice or a config switch says so. Leave room in the per-action result for the dice change's optional check-request fields.
2. **Fix the existing fail-open path first** (review finding 1): `generateTurn` must not narrate a locked turn that has no recorded moderation outcome; specify the missing recovery transition for a turn stuck in `locked`, with tests. This is its own early phase and does not depend on batching.
3. **Proposal idempotency on retry** as the review describes.
4. **The chapter digest is summary plus beat check only.** Remove image prompts from it. Add the review's requirements: fenced claim, component checkpoints, and a scenario for the next turn racing the digest so memory retrieval never reads a missing summary where it has one today.
5. **Anything a model writes that players can read** (Gatekeeper reasons, moderation reasons) must not be derived from GM-only rules or private canon. Specify what each of those calls receives and what it may return to players.
6. Phases A (tier settings, already being built), D (bake-off, round 1 on current contracts already being built) and F stay. Phase E stays gated on the owner's bake-off decision, and the bake-off must cover what the review's Jev findings ask it to prove. Update the before/after call-count table to the new design (lock: moderator 1; generation: Gatekeeper 1 instead of one per action; after publish: extractor 1, digest 1, plus the image prompt call when illustration is on).

### image-generation-expansion
7. **First slice only**, as the review's minimal slice: (a) a public projection for image prompts (GM notes stripped from prose, member-visible entity fields only, no private canon or GM-only rules), with the existing prompt generation routed through it; (b) a working producer, since nothing enqueues image work today: specify where the job is enqueued after publication, the claim, stale-claim recovery and idempotency key, without letting any image step delay publication; (c) reference images: for each depicted character at most one owner-approved reference image, passed to the render call, with the `eligible` flag on reference images; (d) money: the story owner is the payer of record with a real user id on every media call, a per-story monthly image cap checked before each render, and a per-chapter cap; (e) gallery display only.
8. **Image prompt writing is its own call** over the public projection, logged under a text role (say which), run only when illustration is on. `illustrator` means the renderer only.
9. **Per-chapter cap.** The owner's table rule is "player characters plus two". The reviewer proposed 1 to 3 for the first slice. Specify the cap as a per-story setting with default 3 for the first slice and "player characters plus two, maximum 20" as a later option, and list it under Owner decisions.
10. **Deferred, each with one line on why it is safe to defer:** portraits generated from sheets, the style bible and presets, anchors and in-chapter placement, place art, cover, on-demand illustration by members, exports. Keep them in a "Later phases" section so nothing is lost, but they have no tasks in this change's first slice.
11. Resolve every contradiction and missing task the review lists for both changes, and state the dependencies between the two changes explicitly in both proposals.

## Deliverables
Revised `proposal.md`, `design.md`, `specs/` and `tasks.md` in both change folders. Tasks stay under two hours each, name their files, and include tests. Do not check off or renumber tasks that builders have already completed in Phases A and D of the model-tiers change; add new tasks after them.

## Scope
- **Do:** revise the two change folders and write your done note.
- **Do not touch:** application code, migrations, other OpenSpec changes, campaign folders, `.env*`. No commits, no database commands, no model calls.

## Acceptance checks
- [ ] `npx openspec validate model-tiers-and-pass-consolidation` and `npx openspec validate image-generation-expansion` both exit 0 (paste the output).
- [ ] No requirement in either change still describes a merged moderator plus Gatekeeper call or image prompts inside the digest.
- [ ] Each review finding marked fix-before-build is answered by a named requirement and task, listed in a table in your done note (finding, where it is addressed).
- [ ] A scenario states that an image prompt contains no GM-only content, and one that no image step delays publication.
- [ ] Each file path a task names either exists or is marked as new.

## Return format
Write `handoffs/2026-11-22-done-spec-revision-model-tiers-and-images.md` from `~/.agents/templates/done-note.md`: the finding-to-requirement table, new task counts per change, anything in these decisions you believe is wrong and why, and the validate output.

## If blocked
Write the question in the done note and finish the rest on your recommended default.

## Gate
None for the revision. Building the turn-loop phases waits for the Manager's review of this revision.
