## Why

The current image text worker sends raw chapter prose and full entity data, while nothing automatically enqueues it. Fix privacy, create a working post-publication producer, and attach approved character references with enforceable budgets before expanding image features.

## What Changes

- First slice only: public image projection applied to existing and new prompt paths; separate summarizer-role prompt writing; renderer-only illustrator.
- Durable post-publication producer, prompt/render claims, stale recovery, per-revision/per-scene idempotency and crash-safe persistence.
- At most one owner-approved eligible uploaded reference per depicted character, passed as validated bytes to the renderer within capability limits.
- Story owner is payer of record with real user id for every media-related call; per-story monthly image cap, existing story/owner caps and per-chapter cap enforced before rendering.
- Member gallery only, with safe legacy reads, stale-image marking and archive/edit/rollback/delete lifecycle accounting.
- Keep illustration off by default for new/missing settings pending owner decision. No member paid requests in this slice.

## Capabilities

### New Capabilities

- story-visual-assets: explicit owner-approved reference eligibility and private reference selection.
- image-rendering-controls: producer, fenced jobs, admission, attribution and accounting.
- chapter-image-placement: gallery-only current-revision projection; no anchors/inline placement.

### Modified Capabilities

- chapter-illustration: opt-in capped rendering and isolated failure.
- image-prompts: public projection, independent text role and validated scene descriptors.

## Dependencies

This change does NOT depend on sibling digest or Gatekeeper batching. model-tiers-and-pass-consolidation drops image output from digest entirely. Reuse its Phase D 4.6 optional gateway reference transport if already implemented; otherwise implement that backward-compatible transport here first and Phase D reuses it. Existing role-only configs work without tiers. Both changes use summarizer for image text and illustrator only for rendering. Share one transport contract/owner to avoid concurrent duplicate edits; Manager assigns implementation file claim.

## Owner decisions

| Decision | First-slice recommended default | Later option |
| --- | --- | --- |
| Per-chapter cap | Per-story integer setting 0-3, default 3; ceiling, not quota | Owner table rule: player characters + 2, maximum 20; requires later approved scope |
| Illustration default | Off for new/missing settings; preserve existing explicit values | On only after owner accepts measured price/quality |
| Monthly image cap | USD 5/story/UTC month inside owner/story caps; zero stops renders | Owner may choose another finite nonnegative cap |
| References | Uploaded fictional/public references only; owner approves eligible flag | Generated portraits later |
| Paid member requests | None; no request endpoint/control | Later opt-in owner permission and atomic user/story rate limits |
| Model/default promotion | Keep existing resolved model if verified bounded capabilities/pricing permit it | Owner picks artist from six-case bake-off |

Historical cost estimates from supplied research, not live verification: at cap 3, gemini-2.5-flash-image $0.039/image gives $0.117/chapter output-only; gemini-3.1-flash-lite-image reported $0.034 gives $0.102. For gemini-3.1-flash-image, nano-banana-2.1, gemini-3-pro-image, gpt-5.4-image-2 and gpt-5-image-mini, per-image totals remain UNKNOWN until actual output/input/reference billing and bounded capability data are verified. At cap C, chapter estimate is C times conservative per-image bound plus prompt-call/reference inputs and billed failures. Unknown prices disable dispatch; no spending is approved here.

## Later phases

- Sheet-derived portraits: uploaded references already support the first consistency slice.
- Style bible/presets: existing appearance can stay while queue/privacy/budget is repaired; later use data, not genre branches.
- Anchors/in-chapter placement: gallery conveys images without revision-remapping complexity.
- Place art: character references work without location assets.
- Cover: no effect on safe chapter generation.
- Member on-demand illustration: omitting request endpoints avoids unbounded member spend; future work must add owner opt-in and all-kind atomic rate limits before UI.
- Exports: current text exports remain usable; no new asset packaging needed.
- Latest-image/overlay hook: gallery needs no new externally reusable read endpoint.

These have no implementation tasks in this first slice. Future work needs a new reviewed change.

## Impact and non-goals

Future work touches existing image worker, media gateway, entity-reference eligibility, private jobs/accounting, owner settings and member gallery. No application code, migration execution, database/model calls, commits, deletion or live writes in this revision. No genre/universe/media-type conditionals. No new paid trigger before privacy/admission is in place. Preserve upload validation; real-person reference generation is out of scope.

## Model complexity and checkpoint

High complexity: privacy before provider boundary, external billing ambiguity and concurrent job recovery. Retain dispatched Codex contract allocation and independent Claude Opus 5.5 Manager review (advisory, not an executed run/plan entitlement). Bounded docs may use an available lighter model; billing/privacy ambiguity escalates to Manager. No subagents.

Revision 2 complete pending validation/Manager review. Resume npx openspec status --change image-generation-expansion --json, then revision handoff, design, tasks and done note. No digest prerequisite or auto-apply.
