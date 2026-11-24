# Handoff: spec for model tiers, merged passes, Jev and the model bake-off

**From:** Manager  **To:** Spec author (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** new OpenSpec change `model-tiers-and-pass-consolidation`

## Goal
A validated OpenSpec change that cuts the number of model calls per turn, replaces fifteen separate model settings with a few tiers, gives TypeSafe Jev the decision jobs it suits, refreshes the default models, and adds a repeatable bake-off so the owner can pick the story-writing and image models from real output. You write the spec only; no application code.

## Owner's words (2026-11-22)
"We need to figure out the models we want to use. I was thinking Jev for some of the roles because it's cheap and fast. And when I said Jev, I mean the system one model Jev. And then we need to figure out what type of model we want to write stories, along with an image generator. And we need to see what roles we don't need, or ones that can be put with each other and do all on the same pass."

## Read first
- `CLAUDE.md` (constraints 2, 4, 6, 7, 8 in particular)
- `handoffs/2026-11-22-done-model-role-research.md` (the evidence: role call map with `file:line`, merge candidates, Jev facts, candidate models and prices, and what is unverified). Treat its unverified items as unverified.
- `apps/web/src/lib/ai/roles.ts`, `gateway.ts`, `validator-call.ts`, `media-gateway.ts`
- `apps/web/src/lib/engine/turns.ts` (lock, moderation, Gatekeeper, narration, validation, publish, post-publish), `gatekeeper.ts`, `extraction-worker.ts`, `beat-check.ts`, `image-prompts.ts`, `universes.ts` (lines 140-165), `apps/web/src/lib/moderation/moderate.ts`, `apps/web/src/lib/memory/generate.ts`
- `apps/web/src/app/stories/[storyId]/model-settings.tsx`, `apps/web/src/app/stories/new/premise-model-grid.tsx`
- `docs/docs/reference/model-roles.md`, `docs/docs/architecture/turn-loop.md`, `spend-caps.md`
- `openspec/changes/arc-planner-model-role/` and `openspec/changes/gatekeeper-soft-fail/` as format models
- `openspec/changes/dice-roll-system/` if it exists by the time you start (the lock pass below must leave room for its check request fields)

## Decisions from the Manager (follow them; push back in the done note if the code makes one wrong)
1. **Roles stay as the unit of attribution.** Every call still declares a role and writes `usage_log` under it (constraints 6 and 8). What changes is how many calls there are and how models are chosen.
2. **Tiers replace fifteen pickers.** Story settings show five tiers, each setting the model for a group of roles, with a collapsed "advanced" section keeping the per-role override that exists today. Proposed tiers: `writer` (narrator), `judge` (moderator, gatekeeper, validator, beat_checker), `bookkeeper` (extractor, summarizer), `author` (premise, character_designer, world_builder, arc_planner, researcher), `artist` (illustrator). Embedder stays fixed. `model_config` stays backward compatible: an existing per-role config keeps working unchanged; say exactly how a tier value and a per-role value resolve when both exist. The tier-to-role mapping is one table in `roles.ts`.
3. **Merge the lock-time checks into one pass.** Today the moderator and then the Gatekeeper each read the turn's submissions before narration. Specify one structured call at lock that returns the moderation verdict and the per-action Gatekeeper result together (and, once the dice change lands, its check requests). Keep each part's failure semantics exactly as they are now (moderation fail-open as today; Gatekeeper soft-fail as in `gatekeeper-soft-fail`), state which role the merged call is logged under and why, and keep a config switch so a story can run the two calls separately if a chosen model cannot fill the merged schema.
4. **Merge the after-publish reading passes.** Today four calls read the same published chapter: extractor, summarizer, the illustrator's prompt writer and the beat checker. Specify two: the extractor stays alone (state diffs are the part that must be most reliable, and its queue and retry stay as they are), and one new "chapter digest" structured call returns the summary, the image prompts and the beat-check result. Publication never waits on either (constraint 2). A digest that fails Zod twice falls back to the three separate calls for that chapter rather than losing the summary. The beat-check part is skipped in the schema when the story has no pending beats. Say which role the digest is logged under.
5. **`illustrator` means the image renderer only.** Writing image prompts is a text job and moves into the digest pass. `illustrator` resolves only to an image-output model.
6. **Collapse the two universe summarizer calls** at `universes.ts:149` and `:160` into one call with one schema if their outputs allow it; if not, say why and leave them.
7. **Park the videographer.** It is off by default, its model is a placeholder and it has no route through OpenRouter. Hide it from settings and docs as "parked", keep the code and tables (project rule: no deletes). List it under Owner decisions.
8. **Jev takes the judge tier, after it proves itself.** Research says Jev is a decision model that classifies, scores and chooses, and does not write prose, with the only listed id `typesafe/jev-router`. The judge tier's jobs are decisions, so it is the intended home. Because its schema fit, rate limits and content policy for violent fiction are unverified, the change adds Jev as a selectable, documented option and makes it the judge default only if the bake-off below passes; the fallback judge default is the cheap structured model that scores best there. Shape the merged lock-pass schema and the validator schema so each field is a choice from a closed set or a bounded score where possible (flat, few fields), since that is what a decision model fills well and it also helps the small local models.
9. **A bake-off decides the writer and artist defaults.** Specify a script (`apps/web/scripts/model-bakeoff.ts`) that runs a fixed set of prompts through a list of candidate model ids using the real gateway and prompt builders, with no database writes: for writers, the same assembled chapter context to each candidate, saving each chapter to a file with the model name hidden behind a letter so the owner can read blind, plus time to first token, total time, tokens and cost; for judge and bookkeeper candidates, a fixture set with known answers scored for Zod pass rate, agreement and latency; for artists, the same three prompts with and without reference images, saved as files with cost per image. The script prints an estimated cost and requires an explicit `--confirm-spend` flag and a `--max-usd` ceiling before any paid call (project rule: no paid calls without the owner's approval for that run). Candidate lists come from the research note; the owner edits them.
10. **Default refresh.** Propose new `DEFAULT_MODELS` and fast-preset values from the research note, every id checked against the live model list by a free request in a test or script, and listed under Owner decisions with the price per chapter next to each. Proposed starting point pending the bake-off: writer `anthropic/claude-sonnet-5.5`; judge Jev or else `anthropic/claude-haiku-5.5`; bookkeeper `anthropic/claude-haiku-5.5`; author `anthropic/claude-sonnet-5.5` with researcher on `anthropic/claude-opus-5.5`; artist `google/gemini-nano-banana-2.1`. The local preset is not changed by this change except to satisfy the merged schemas.
11. **Fix the stale docs** the research found (`turn-loop.md` line 90, the comment at `roles.ts:64`).
12. **Phasing.** (A) tier table, resolution rules, settings UI; (B) lock-pass merge; (C) digest merge and illustrator split; (D) bake-off script and fixtures; (E) Jev option and default refresh, gated on the owner's bake-off decision; (F) docs. Each phase mergeable alone, each leaving behavior unchanged for a story that has not opted in or changed settings.

## Deliverables
`openspec/changes/model-tiers-and-pass-consolidation/` with `.openspec.yaml`, `proposal.md` (including a before/after table of model calls per turn and per chapter, and an **Owner decisions** section with recommended defaults), `design.md` (schemas for the merged calls written out, resolution rules, failure and fallback paths, decisions with alternatives), `specs/<capability>/spec.md` deltas (requirements use SHALL/MUST, every requirement has at least one scenario, scenarios use exactly four hashtags), and `tasks.md` (numbered groups by phase, each task under two hours, each naming the files it touches, tests included).

## Scope
- **Do:** read code and write the files above plus your done note.
- **Do not touch:** application code, migrations, other OpenSpec changes, campaign folders, `.env*`. No commits, no database commands, no model calls of any kind.

## Acceptance checks
- [ ] `npx openspec validate model-tiers-and-pass-consolidation` exits 0 (paste the output).
- [ ] Every merged call in the design names its role, its Zod schema, its retry and fallback, and its `usage_log` row.
- [ ] A scenario states that publication never waits on the extractor or the digest, and one states that a failed turn's submissions are untouched by the merged lock pass.
- [ ] A scenario states that a story with an existing per-role `model_config` behaves exactly as before.
- [ ] The before/after call counts are derived from the call sites in the research note, with `file:line`.
- [ ] Each file path a task names either exists or is marked as new.

## Return format
Write `handoffs/2026-11-22-done-spec-model-tiers.md` from `~/.agents/templates/done-note.md`: what you specified, the owner decisions with defaults, anything in the Manager's decisions you changed and why, and the validate output.

## If blocked
Write the question in the done note and finish the rest on your recommended default.

## Gate
None for writing the spec. Implementation starts only after the Manager reviews it; phase E also waits for the owner's bake-off decision.
