# Handoff: review dice Phase B part 3a (roll actions, turn panel controls, roll log component)

**From:** Manager  **To:** Reviewer (Codex on `gpt-6.1-sol`; a different model than the author, Codex on `gpt-6.1-terra`)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` tasks 3.1, 3.2 and the component half of 3.3, review 1

## Goal
Decide whether the dice controls on the story page are safe and correct: no client can choose a result, act as someone else or see a hidden roll; a retried request never rolls twice; the page shows only stored values; and the additions did not disturb the turn panel or the engine.

## Read first
- `handoffs/2026-11-22-builder-dice-phase-b3a-turn-panel.md` (eleven binding decisions and the Manager answer near its end) and `handoffs/2026-11-22-done-dice-phase-b3a-turn-panel.md`
- `openspec/changes/dice-roll-system/design.md` D6 and the Manager amendments; `specs/dice-resolution/spec.md` requirements "Authorized manual and free requests", "Visible audited overrides and visibility settings", "Readable and accessible reveal"
- The accepted service contract: `handoffs/2026-11-22-done-dice-phase-b2a-services.md` ("Public function signatures") and `apps/web/src/lib/engine/dice.ts`
- New and changed code under `apps/web/src`: `app/stories/[storyId]/dice-actions.ts`, `dice-controls.tsx`, `dice-panel-data.ts`, `dice-request-id.ts` and their tests; `components/dice-roll-view.ts`, `dice-roll-log.tsx`, `dice-roll-log.test.ts`; the dice lines in `app/stories/[storyId]/turn-panel.tsx` and `page.tsx` (both carry other uncommitted work; there is no commit to diff against: find the dice lines by reading); `lib/rate-limit.ts` (policy `dice_request`) and its test; `lib/engine/resolution-models.ts` (new `DIFFICULTIES` and `OUTCOMES` tuples) and the two schema substitutions in `lib/engine/dice.ts`
- `CLAUDE.md` constraints 1 and 7; `apps/web/AGENTS.md` (Next.js 16)

## Questions to answer
1. **Actions.** For each of the three: the actor is `requireUser()` only; the rate limit runs before anything else, with which key; the Zod schema is an allowlist (unknown keys such as actor, seed, faces, outcome, target, modifiers, hidden on a free roll, binding are dropped or refused, never forwarded); what exactly reaches the service. The builder says the action "checks membership role" itself: is that check consistent with the service's own (never looser, and not a second source of truth that could disagree, for example on a failed turn or a removed member)? Are the role tests calling the real action with only the service and membership boundaries mocked? Any returned state that carries database text, faces not from a stored receipt, or another member's data?
2. **Request ids.** One id per intended roll, kept across an unknown outcome, rotated after a definite success or refusal: is "unknown" classified correctly for every action result (transport error, unexpected error, rate limit, validation refusal, conflict)? Can a double click or a form resubmission after a refresh send two different ids for one intent? Is the id generated in the browser with a real UUID source, and validated on the server?
3. **Controls by role and status.** Decided on the server from role and turn status; nothing the client sends can widen it. Owner and GM, player, spectator, non-member; open, locked, generating, failed, published turns; the override control only on graded rolls. Does a player's entity list contain only characters they control on this turn, and is that enforced again by the service when the form is forged?
4. **No model-specific literal (constraint 1).** Check keys, labels, tiers and grades come from settings and the registry at render time. Search the new production files for any check key, stat name, model slug, tier or grade literal. Are the new tuples in `resolution-models.ts` purely additive, with the types derived from them, and do the two schema substitutions in `dice.ts` accept exactly what they accepted before?
5. **Data sent to the browser.** What does `dice-panel-data.ts` pass to client components: is it built field by field from the already-projected receipts, with a hidden projection staying a marker (kind, id, time, public events) for players and spectators? Would a protected field added to the service's hidden output reach the browser? Do the settings sent to a player's browser include anything a player should not see (for example the full check catalog with hidden GM notes, or other members' entities)?
6. **Log and reveal.** Full, overridden and hidden receipts render what decision 7 lists and nothing else; original and effective grade both shown; override reasons shown, and the form warns that a reason is public. The animation uses only stored faces, runs only for a roll returned by the viewer's own action in this page session, never blocks the result, respects reduced motion, and the final text is in a polite live region. Reloading the page sends no roll request (trace it).
7. **Override conflict (F5)** is shown as "the roll changed" with a refresh, not as an error, and the form then carries the new head.
8. **Turn panel integration.** The builder fixed a test that broke because the client panel imported server dependencies, by passing a server-created node into the panel. Is the server and client boundary now correct for a production build (no server-only module imported by a client component, no secret or service client reachable from client code)? Is the existing turn panel behaviour unchanged, and the existing entity-field Roll controls untouched?
9. **Tests.** Which test fails if: an action forwards a client `outcome`; the player role may run a configured check; the hidden branch of the view renders the receipt; the request id rotates after a transport error; the loader passes raw service objects to the client? Name any that would not. (The builder ran two of these as mutations; judge the rest by reading. Do not edit files.)
10. Are tasks 3.1 and 3.2 accurately ticked, and is 3.3 correctly left open? What does part 3b (chapter roll log, dice settings page) need changed before it builds on this?

## Scope
- **Do:** read; from `apps/web` run `npx vitest run "src/app/stories/[storyId]" src/components/dice-roll-log.test.ts src/lib/engine/dice.test.ts src/lib/engine/resolution-models.test.ts src/lib/rate-limit.test.ts --configLoader native --pool threads`, then the full suite `npm test -- --configLoader native --pool threads` and `npm run typecheck`. Write only the review note under `handoffs/`.
- **Known concurrent work, not part of this review:** a builder is strengthening two tests in `apps/web/src/lib/engine/universes.test.ts` and makes two short temporary edits in `universes.ts` to show they fail (restored each time); another is extending `export.ts` and `account-export.ts`. Report a failure located only there with its location, rerun once, and move on.
- **Do not:** edit any source, spec, migration or test; run database commands, the web app build, a dev server, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-dice-phase-b3a-turn-panel-review.md`: ranked findings with file and line and a root cause, each marked fix-now or owner-decision; real check output; what was run versus read; what still needs a browser; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
