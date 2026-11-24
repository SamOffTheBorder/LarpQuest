## Why

Reduce role-setting complexity and repeated adjudication without coupling moderation to Gatekeeper failures. Repair unmoderated generation first; consolidate summary plus beat checking with durable recovery.

## What Changes

- Keep Phase A tiers and Phase D round 1 on current contracts under existing handoffs, preserving task ids and progress.
- Early safety: require recorded moderation before generation/retry; add locked-to-failed recovery and continuation inheritance without changing moderator contract.
- Phase B: one gatekeeper-role batch at its existing generation-time point, per-action output, automatic per-action fallback after two invalid batch outputs, and a per_action config switch.
- Idempotent proposal persistence in every mode, optional dice check tuples and committed-plan precedence.
- Phase C: opt-in summarizer digest contains summary plus eligible beat decisions only; fenced claims, checkpoints, edit invalidation and next-turn readiness barrier. Extraction stays independent.
- Keep optional universe compression, five tiers, experimental Jev, owner-gated defaults, bake-off and Phase F docs.

## Call counts and evidence

Successful first-attempt requests only: excludes embeddings, renders, continuations, setup, compaction and regeneration. P = eligible proposals, G = 1 if P > 0 else 0, V = actual validator calls per draft (including private batches), B = eligible beat call, I = separate image text call when illustration is on and the sibling producer exists. Current automatic I is 0: nothing enqueues it. Paths are apps/web/src-relative unless stated.

| Work | Current automatic path | Revised successful path | Evidence |
| --- | ---: | ---: | --- |
| Lock moderator | 1 | 1 | lib/engine/turns.ts:630; lib/moderation/moderate.ts:104 |
| Generation Gatekeeper | P, again on failed-turn retry | G, cached on retry | lib/engine/turns.ts:760,1178 |
| Narrator + validation | 1 + V | 1 + V | lib/engine/turns.ts:772,832 |
| Extractor | 1 | 1 | lib/engine/extraction-worker.ts:139 |
| Summary + beats | 1 + B | 1 digest | lib/memory/generate.ts:69; lib/engine/turns.ts:903; lib/engine/beat-check.ts:177 |
| Image prompt text | 0 automatically | I, separate summarizer | lib/engine/image-prompts.ts:121,214; supabase/migrations/20260826000003_publish_chapter_continues.sql:65 |
| Total | 4 + P + V + B | 4 + G + V + I | Lock 1; generation G+1+V; after publication extractor 1, digest 1, image text I |
| P=1,V=1,B=1, images off | 7 | 6 | Beat consolidation saves one |
| P=4,V=1,B=1, images off | 10 | 6 | Three adjudication calls and one beat call saved |
| P=4,V=1,B=1, sibling images on | 10 (no producer) | 7 | Adds functioning prompt work; renders excluded |
| Universe compression per audience/version | 2 | 1 | lib/engine/universes.ts:149,160 |

Zero-submission moderation keeps its existing zero-call deterministic pass. Batch exhaustion adds two invalid attempts plus per-action calls/retries. Digest exhaustion adds two failed attempts plus independent summary/beat calls/retries. Privileged beat contexts may require an extra isolated beat call. Savings are successful-path targets, not worst-case bills.

## Capabilities

### New Capabilities

- model-tiers: selectors, overrides and immutable defaults.
- consolidated-passes: batch adjudication, stable retries and durable summary/beat digest.
- model-bakeoff: isolated comparisons and evidence-gated promotion.

### Modified Capabilities

- room-safety: completed moderation prerequisite and recoverable lock failures.
- gatekeeper: generation-time batching, privacy and idempotency.
- ai-gateway: role routing and physical-attempt accounting.
- image-prompts: renderer-only illustrator; sibling owns all image text and queue work.
- context-policy: optional canon compression independently per audience.

## Dependencies and sequencing

The image change owns public projection, prompt text, producer/worker repair, budget admission and gallery. It does not depend on digest or batching. Only shared dependency is optional media-gateway reference transport from Phase D 4.6: reuse if landed; otherwise image implements it first and D reuses it. Role-only configs continue to work without tier implementation. Neither digest nor image worker calls the other's queue.

Manager review precedes new turn-loop work. Safety tasks 7 precede batching 8; idempotency precedes batch rollout. Digest 9 is independent after safety. A and D continue; round 1 uses current contracts, supplemental 10 evaluates new contracts once implemented. E activation stays owner-gated; F stays.

## Impact and non-goals

Future work affects turn state, protected adjudication/digest storage, memory/retrieval, settings, evaluation and docs. This dispatch writes specs only: no app code, SQL execution, model calls, commits, live promotion or deletion. No shared moderation/adjudication request, image output in digest, genre branching or entity diffs in digest.

## Owner decisions

All numbers below are the research snapshot, not a live verification or measured quality ranking. Text estimates use 30k input + 5k output tokens per call (not the total chapter bill). Implementation must check ids/prices with a free catalog request and run the approved bake-off before adoption.

| Setting | Recommended candidate | Snapshot estimate per chapter-sized call | Decision |
|---|---|---:|---|
| writer | `anthropic/claude-sonnet-5.5` | $0.110 | Owner blind selection; alternatives include GPT-6.1 Terra $0.055 and fiction-tuned Aion-2.0 $0.032 |
| judge | System One Jev if identity/schema/policy/latency/price checks pass; selectable id `typesafe/jev-router` is experimental | Unknown routed price; direct vendor $0.00126 input estimate is NOT the router price | Require proof the endpoint is the intended System One model; otherwise best cheap structured finisher, starting `anthropic/claude-haiku-5.5` ($0.0055) |
| bookkeeper | `anthropic/claude-haiku-5.5` | $0.0055 | Known-answer extraction/digest evaluation |
| author | `anthropic/claude-sonnet-5.5` | $0.110 | Researcher advanced override `anthropic/claude-opus-5.5` ($0.220); authoring is setup, not each chapter |
| artist | `google/gemini-nano-banana-2.1` | Per image unknown; listed image-output rate $30/M tokens | Choose after six image/reference cases per candidate; do not equate token price with image price |
| embedder | Keep `openai/text-embedding-3-small` | $0.0006 for 30k tokens, split below input limit; actual summaries far smaller | No dimension/catalog change |
| videographer | Parked, hidden from normal settings/docs; keep existing placeholder/code/tables | Not priced or approved | Owner must explicitly authorize a separate revival proposal |

Recommended refreshed fast preset (only explicit new profile): writer `deepseek/deepseek-v4.1-flash` ($0.002495); judge/bookkeeper Haiku-5.5 ($0.0055 each); author Haiku-5.5 ($0.0055) with researcher Sonnet-5.5 ($0.110); artist the owner-selected winner. Each is provisional and catalog/quality gated. Keep all-free and local presets unchanged; retain existing hybrid fast profile for legacy configurations. Owner approves candidate list, spend ceiling per run, blind writer/artist winners, fallback judge and default/profile activation. No choice is made by this planning job.

## Model complexity and checkpoint

High complexity: safety recovery, privacy, leases, cost and evaluation. Retain dispatch Codex allocation for contracts; advisory Claude Opus 5.5 Manager review is not an executed run or entitlement claim. Lighter available models may draft bounded docs; escalate invariant/identity uncertainty to Manager. No subagents/paid calls.

Revision 2 complete pending validation and Manager review. Evidence: handoffs/2026-11-22-done-spec-revision-model-tiers-and-images.md. Resume npx openspec status --change model-tiers-and-pass-consolidation --json, then handoff/tasks; preserve A/D work. Do not auto-apply.
