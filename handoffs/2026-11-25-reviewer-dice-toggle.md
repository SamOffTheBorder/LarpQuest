# Reviewer handoff: dice toggle (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-dice-toggle-review.md

## Read first

- Brief: `handoffs/2026-11-25-builder-dice-toggle.md`; Builder's done note: `handoffs/2026-11-25-done-dice-toggle.md`
- Every file the done note lists (`lib/engine/dice-enabled.ts`, `dice-switch.ts`, context/gatekeeper changes, dice actions, settings/story/chapters pages, tests)

## Questions

1. Owner asked: "make the dice section a togglable option thats off for now". Is dice off by default for every existing and new story, and fully hidden when off?
2. Fails closed: only `true` counts as on; Zod-validated; writer owner/GM-only server-side and merges without dropping other `turn_config` keys (including `media.style` and `media.illustration`).
3. Engine: no genre/universe/media conditional (project rule 1). Is an explicit `diceEnabled` parameter on `assembleContext`/gatekeeper the right shape, and is there any current caller that should pass it but does not?
4. Builder's open question: the two dice settings actions (resolution, hidden audience) still save when dice is off. Your recommendation.
5. Turning dice off deletes nothing (hard rule 1); dice history untouched.
6. Do the new tests fail without their code?

## Rules

Read-only review: write only your done note. No git, build, database or supabase commands, no `.env*` reads, never open campaign folders, no real model calls. Another Builder is editing `media-gateway.ts`/`chapter-illustration.ts`; failures there are not this change. Run `npm run typecheck` and `npm test` from `apps/web`; paste real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), ranked findings with file and line, each fix-now or owner-decision.
