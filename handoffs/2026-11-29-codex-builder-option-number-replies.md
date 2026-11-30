# Handoff: resolve bare option-number replies before the Gatekeeper and Narrator

**From:** Manager (Claude)  **To:** Builder (Codex, Terra)  **Date:** 2026-11-29
**Done note at** `handoffs/2026-11-29-done-option-number-replies.md`

## Goal

A player reply that is only a pick from the previous chapter's `## Options` ("3", "3 n 2", "1 and 2", "1, 2", "option 3", "#3") currently reaches the Gatekeeper as the literal text "3". The Gatekeeper never sees the previous chapter, so it rules "No ... the option it points to is not in the story's record", and the Narrator defers to that ruling. Fix it so a number pick is resolved to the real option text from that character's section of the previous chapter's Options, for new generations.

Root cause (log it): the Gatekeeper prompt holds only Proposal, Progression model, Universe rules, Proposing entity (plus optional Usable checks). Nothing tells it, or the Narrator, that a bare number means "pick from the previous Options".

## Read first

- `apps/web/src/lib/engine/gatekeeper.ts`: `gatekeeperPromptParts`, `EvaluateProposalArgs`, `prepareProposal` (hashes the prompt parts into `input_hash`), `gatekeeperBatchPromptParts` (shares only the `Progression model` and `Universe rules` headings; per-action sections flow through).
- `apps/web/src/lib/engine/turns.ts`: `ProposalSubmission`, `buildProposalSubmissions` (about 1166-1217), `evaluateTurnProposals` (about 1255-1355, batch and single paths), `buildTurnContext` (about 1392+; `recentChapters` is built from `chapterResult.data`, newest first, `limit(5)`; `proposalSubmissions` is built near line 1484).
- `apps/web/src/lib/engine/turn-modes.ts`: campaign format (lines 266-318, Player choices, Reality Check, `## Options`), `policyAndRulingLines` (324+).
- `apps/web/src/lib/engine/context.ts`: how submissions and chapters render (`renderPlayerChoice` near line 335).
- `apps/web/src/lib/import/chapter-parser.ts`: header comment only, for the heading shapes real chapters use ("Options — End of Chapter N" or bare "Options"). Do not modify it.
- Existing tests next to each file (`gatekeeper.test.ts`, `turn-modes.test.ts`, `turns*.test.ts` if present).

## In scope

1. **Pure module** `apps/web/src/lib/engine/option-picks.ts` (+ `option-picks.test.ts`):
   - `parseOptionPick(text): number[] | null` returns the picked numbers (in order, de-duplicated) when the whole reply is only a number pick, else `null`. Accept: `3`, `3.`, `#3`, `option 3`, `opt 3`, `number 3`, `3 n 2`, `3 and 2`, `1, 2`, `1 & 2`, `1/2`, `option 1 and 2`. Case-insensitive, tolerant of surrounding whitespace and trailing punctuation. Reject anything with other words (for example "3 goblins attack", "I take option 3 and then run": the second may stay `null`; say in the done note what you chose). Numbers must be 1-9.
   - `extractOptionsForCharacter(chapterProse, characterName): Map<number,string> | null`: find the last `## Options` (or `Options` heading, any `#` level, optional "— End of Chapter N" suffix) in the chapter prose; split it into per-character sections; return that character's numbered options. Character headings vary: `**Gino**`, `**Gino:**`, `### Gino`, `Gino:` on its own line, `**Gino (Zyaire's friend)**`; match on the entity name case-insensitively, and also on the first word of a multi-word name when that is unambiguous. Option lines vary: `1. text`, `1) text`, `**1.** text`, `- 1. text`; an option may continue on following indented or plain lines until the next option or heading. If the section has no per-character split (one flat list), return it for any character. Return `null` when nothing matches.
   - `resolveOptionPicks({ proposal, characterName, previousChapterProse }): { proposal: string; resolved: boolean; previousOptions: string | null }`. When the reply is a pick and every picked number resolves, `proposal` becomes the option text(s) joined in pick order (for multi-pick, a short readable join such as `First: ... Then: ...`), with the original reply kept visible, for example `Option 3 (the player replied "3 n 2"): <text>`. When it does not resolve, return the original proposal unchanged with `resolved: false`. `previousOptions` is that character's option list rendered as plain numbered lines (or `null`), for use as the fallback section below.
   - No conditionals on genre, universe or media type. No new npm packages.
2. **Wire it in `turns.ts`**: carry the previous (newest live) chapter's prose onto `TurnContext` (a new field, loaded from the data `buildTurnContext` already reads; do not add a query if `recentChapters` data is enough). In `evaluateTurnProposals` (both batch and single paths), resolve each submission's proposal through `resolveOptionPicks` using the submitting entity's name, and pass the resolved text as `proposal` to the Gatekeeper and as the quoted text in the ruling line. **The stored submission row and `ProposalSubmission.proposal` are never altered** (rule: submissions persist independently of generation); resolution happens only on the values handed to the Gatekeeper and ruling lines. The `take_as_fact` audit (`recordTakeAsFactException`) keeps the original text.
3. **Gatekeeper fallback section**: add an optional `previousOptions?: string | null` to `gatekeeperPromptParts` and `EvaluateProposalArgs`; when present and non-empty add one untrusted section headed `Previous options for this character` with a one-line instruction that a bare number or "n"/"and" list in the proposal is a pick from this list. When absent the sections are byte-identical to today (existing hashes for existing prompts do not change). Thread it through the single and batch paths.
4. **Narrator line**: in `turn-modes.ts` campaign format (and any other mode that shares the Reality Check wording, if one exists) add one instruction: a player choice that is only a number or a "n"/"and" list of numbers is a pick from that character's `## Options` in the previous chapter; treat it as that option, and copy the chosen option into the "Player choices, this round" line. Also tighten the `## Options` instruction so each character's block starts with a heading line `### <character name>` followed by the numbered list (this keeps future chapters parseable; the parser must still accept the older shapes).
5. **Tests** (vitest, colocated): parser phrasings (positive and negative), per-character extraction for at least `**Name**` bold and `### Name` heading formats and a flat list, multi-line options, unresolvable number (unchanged proposal), name mismatch, resolution output; gatekeeper prompt parts with and without `previousOptions` (without = unchanged sections); turn-modes prompt contains the new lines; an `evaluateTurnProposals`-level test only if one already exists to extend, otherwise cover the wiring through the pure helpers. Tests must not read ambient env.

## Out of scope (do not touch)

Migrations, `supabase/`, any UI, `chapter-parser.ts`, `context.ts` rendering, role tables, `model_config`, the voice-lab, `experiments/`. Do not add dependencies. Do not regenerate or edit any chapter.

**Pre-authorised, minimal:** additive exports and optional fields on `gatekeeper.ts`, `turns.ts` and `turn-modes.ts` as described above, and a new `TurnContext` field. Anything beyond that (changing a signature's required arguments, touching another module) is a stop: return it as a question in the done note.

## Acceptance checks

From `apps/web`, run exactly:

- `npm test -- --configLoader native --pool threads` (all pass, including new tests)
- `npm run typecheck` (clean; if it cannot run in the sandbox, say so and do not claim a pass)
- Do **not** run `npm run build` (the Manager runs one build). No git or commit steps (`.git` is read-only for you). No Docker, Supabase or SQL.
- `rg -n "genre|universe_id|media" apps/web/src/lib/engine/option-picks.ts` finds no branching on those.

## Return format

Done note at `handoffs/2026-11-29-done-option-number-replies.md` from `~/.agents/templates/done-note.md`: what was done with root cause, files changed, the real check output, what failed or was skipped, the parser behaviours you chose for ambiguous phrasings, and open questions. Leave the Review section as "Pending, different model (Sol)".

## When blocked

Do not guess a design decision. Stop, write what you did and the exact question into the done note.
