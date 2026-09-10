## Context

**Labels.** `turn-panel.tsx:200` renders `isGM ? \`GM — Character action · ${character.name}\` : character.name`. It is a display string with no behavioral weight. `user_preferences` already exists as a per-user singleton (theme, accent, font, text scale) with RLS locked to `user_id = auth.uid()`. Appearance prefs flow through a cookie + DOM attributes and a fire-and-forget upsert; they are not a fit for a value the turn panel needs as server data.

**Gatekeeper.** The `gatekeeper` spec says a proposal is evaluated "after context assembly and before the Narrator call," and `evaluateTurnProposals` (`turns.ts:947`) implements exactly that — one `evaluateProposal` call per `context.proposalSubmissions` entry, rulings joined into the Narrator prompt. But `context.proposalSubmissions` is built (`turns.ts:1040`) only from submission rows whose `proposals` jsonb is `{text: string}`, and `submitAction` (`actions.ts:41`) never sends `proposal` — so the list is always empty and the Gatekeeper never runs. `submissionInputSchema` already has an optional `proposal` field; the wiring gap is entirely in the action and the context builder.

**Bypass.** `canon_exceptions` (migration `20260821000001`) is append-only, owner/GM-only, one row per override, with `story_id`, `rule_id`, nullable `entity_id`, `capability_id`, `exception_note`, `created_by`. The existing `canon-exceptions` capability reacts to a produced flag/verdict. The new bypass is *pre-emptive* — it suppresses the Gatekeeper call for one action — but it wants the same audit shape.

Constraints: every model call names a role + Zod-parses (unchanged here — this suppresses a `gatekeeper` call, adds none); new persisted state declares RLS through `story_members`; failure behavior stated explicitly; no engine branch on genre/universe/media type.

## Goals / Non-Goals

**Goals:**
- Each account picks its own turn-panel character-action heading style; the turn panel renders from the *viewer's* choice.
- Every character action (entity-attached submission) is ruled on by the Gatekeeper against that character's sheet + progression model, and the ruling reaches the Narrator prompt — for owner, GM, and player alike.
- An owner/GM can mark one character action "take as fact": no Gatekeeper call for it, an append-only audit row, and a Narrator prompt line stating it is established.
- All three survive `supabase db reset` and pass RLS/append-only coverage.

**Non-Goals:**
- A separate "attempt" input — the action text is the proposal.
- Gatekeeping the GM story action (no entity) — never evaluated.
- Per-story or per-character label overrides — one account-wide setting.
- Retroactive gatekeeping of already-published chapters or turns opened before this ships.
- Re-running the validator/gatekeeper loop on anything it did not previously run on beyond character actions (e.g. no new validator behavior).

## Decisions

### D1. `character_action_label` is a `user_preferences` column, read on its own — not folded into `AppearancePrefs`

Add `user_preferences.character_action_label text not null default 'player-prefixed' check (character_action_label in ('player-prefixed','plain','name-only'))`. RLS is already `user_id = (select auth.uid())` for select/insert/update/delete — no policy change; the value is per-user and never story-scoped, so `story_members` gating does not apply (it is not story data).

A new `getServerTurnPrefs()` in `lib/turn-prefs/` reads just this column with `getUser()` (nullable, like `getServerAppearancePrefs`) and returns `{ characterActionLabel: 'player-prefixed' | 'plain' | 'name-only' }`, defaulting when the row or column is absent. The story page (`stories/[storyId]/page.tsx`) calls it and passes `characterActionLabel` into `<TurnPanel>`. `turn-panel.tsx` renders the character-section heading from a small pure `characterActionHeading(label, name)` helper; `GM — Story action` is untouched.

Persistence: a `persistTurnPrefsAction(label)` server action (`requireUser`, `upsert` on `user_preferences` with `onConflict: 'user_id'`), invoked from a control on the Appearance settings page. The DB `check` constraint plus a TS union guard reject an invalid value.

*Alternative considered:* add `characterActionLabel` to `AppearancePrefs`. Rejected — appearance prefs are delivered via cookie + DOM attributes for flash-free theming and are read in the root layout on public routes; the label is turn-panel-only server data with no theming role, and bundling it would drag it through the cookie/DOM path for no reason.

### D2. A character action's `content` is its proposal; the wiring change is in the action and the context builder, not the schema

`submitAction` (`actions.ts`): for an **entity-attached** submission, pass `proposal: content` into `submissionInputSchema` alongside `content`. For a no-entity (story) submission, `proposal` stays absent. `submissionInputSchema` is unchanged — it already accepts `proposal?: string | null`.

`createSubmission` / `updateSubmission` (`turns.ts`) write `proposals: {text: proposal}` as today; no change beyond now receiving a non-null value for character actions.

`buildTurnContext` → `proposalSubmissions` (`turns.ts:1040`): unchanged in shape. It already reads `proposals.text`; it will now be populated for character actions. It additionally carries `takeAsFact` and `userRole` per submission so `evaluateTurnProposals` can apply D3.

`evaluateTurnProposals` (`turns.ts:947`): iterate `proposalSubmissions`; for each, if `takeAsFact` is honored (D3) skip `evaluateProposal`, write the audit row (D3), and push a ruling line `- <entity>: "<action>" — taken as established fact by GM; write it as having happened.`; otherwise call `evaluateProposal` exactly as today and push the verdict line. One `gatekeeper` call per non-bypassed character action; each `usage_log`-logged as the `gatekeeper` spec already requires.

This is the **BREAKING** change to the `gatekeeper` spec's old "No proposal skips evaluation": a character action now always evaluates. Cost implication (D-Risks) is real and called out.

*Alternative considered:* a distinct short "attempt" field the Gatekeeper rules on, leaving `content` as flavor. Rejected per the user's explicit choice ("treat the action text as the proposal") and because two fields invite the player to under-specify the attempt.

### D3. `take_as_fact` is a submission column, honored only for owner/GM, audited as a `canon_exceptions` row

Add `submissions.take_as_fact boolean not null default false`. Existing submission RLS (`user_id = (select auth.uid())` for insert/update) is unchanged. The owner/GM-only rule on *setting it true* is enforced in `createSubmission`/`updateSubmission`, which already resolve the acting user's role to allow submitting for an unclaimed/other entity — the same role read gates the flag: `take_as_fact = requested && (role === 'owner' || role === 'gm')`, else `false`, regardless of request payload.

When a submission is stored with `take_as_fact = true`, the turn path (in `evaluateTurnProposals`, at generation time — not at submit time, so an edited-then-locked turn is consistent) writes one `canon_exceptions` row: `story_id`, `entity_id` = the character, `rule_id = 'take_as_fact'` (a sentinel, matching how the table keys other non-rule scopes), `exception_note` = the action text (non-empty by the `content` constraint), `created_by` = the submitter. `canon_exceptions` RLS already allows member reads and owner/GM writes through `story_members`; the write goes through the service-role turn path like every other generation-time write. No `proposals` row is written for a bypassed action (the `gatekeeper` spec delta says so).

Idempotency: a retry re-runs `evaluateTurnProposals`. Guard the audit write with an existence check on `(story_id, entity_id, rule_id='take_as_fact', exception_note, created_at within this turn window)` — or simpler, key it to the submission id via a nullable `submission_id` column on `canon_exceptions` and `on conflict do nothing`. Design picks the `submission_id` column: it makes the audit row precisely one-per-submission and lets a retry no-op cleanly.

*Alternative considered:* a separate `action_facts` table. Rejected — `canon_exceptions` already is "the append-only record that a GM decided a rule does not apply here," which is exactly what a take-as-fact is; a parallel table duplicates the RLS and the pattern.

### D4. Failure behavior

| Path | Timeout / call error | Invalid model output | Retry exhaustion |
|---|---|---|---|
| Label preference read | `getUser()` null or row/column absent → default `player-prefixed`; never throws | n/a (no model) | n/a |
| Label preference write | `upsert` error → the settings control surfaces it; prior value stays (fire-and-forget, no optimistic DOM state to roll back) | DB `check` rejects an out-of-range value → typed error to the caller | n/a |
| Gatekeeper on a character action | Unchanged from today: `evaluateProposal`'s own retry, then a typed error that fails the turn (`gatekeeper` spec, "Retry exhaustion raises typed error and turn fails") — a character action that could not be ruled on must not reach the Narrator un-adjudicated | Same — Zod parse retry once, then typed error, turn → `failed` | Turn → `failed`; submissions untouched; retryable |
| take-as-fact audit write | Transaction is the generation path's; a failed `canon_exceptions` insert fails that write like any other generation-time write and the turn fails — the bypass must be recorded before the Narrator treats the action as fact | n/a (no model) | n/a |
| take-as-fact itself | No model call — it *removes* one. Nothing to time out. | n/a | n/a |

One-live-turn, submission persistence, and lock semantics are unchanged. The Narrator still runs once per attempt.

## Risks / Trade-offs

- **[Every character action is now a Gatekeeper call — cost and latency scale with characters per turn]** → Real. A 5-character turn is 5 `gatekeeper` calls before the Narrator. Mitigations: the `gatekeeper` model is the cheap tier by role config; `take_as_fact` lets an owner skip the call for actions that need no ruling; the calls are independent and issued in the existing loop (could be `Promise.all`-parallelised in implementation if latency bites — noted as a task option, not a spec requirement). The cost is visible in `usage_log` per the existing logging requirement.
- **[BREAKING: "No proposal skips evaluation" no longer holds for character actions]** → Intended. Callers/tests that asserted a plain character action produced no `proposals` row must update. The spec delta states the new rule; `openspec/specs/gatekeeper` tests and any fixture asserting an empty `proposalSubmissions` for a character turn need revising (task).
- **[A player could spam long "actions" to force many Gatekeeper calls]** → The `content` length cap on submissions already bounds each call's input; turn lock is owner/GM-gated so the number of submissions per turn is bounded by claimed entities. No new abuse surface beyond what submitting already allows.
- **[take-as-fact lets an owner bypass all plausibility for a character]** → By design, and the reason it is owner/GM-only and audited. The `canon_exceptions` row makes every use visible to every story member (member-readable RLS), same accountability as a post-hoc override.
- **[Label preference adds a second per-request read on the story page]** → One indexed `user_preferences` lookup by PK, already done for appearance on other routes. Negligible; can be `Promise.all`-ed with the existing story-page reads.

## Migration Plan

1. `supabase/migrations/20260905000004_character_action_gatekeeping.sql`:
   - `alter table user_preferences add column character_action_label text not null default 'player-prefixed' check (character_action_label in ('player-prefixed','plain','name-only'));`
   - `alter table submissions add column take_as_fact boolean not null default false;`
   - `alter table canon_exceptions add column submission_id uuid references submissions(id) on delete set null;` plus a partial unique index `canon_exceptions_submission_uniq on canon_exceptions (submission_id) where submission_id is not null` for the retry no-op.
   - No RLS policy changes: `user_preferences` policies already scope to `auth.uid()`; `submissions` and `canon_exceptions` policies already gate through `story_members` / `auth.uid()` and the new columns ride those.
2. Types: hand-edit `apps/web/src/lib/supabase/database.types.ts` for the three tables' new columns (repo hand-maintains this file).
3. Engine + UI changes are additive except `submitAction`'s new `proposal`/`takeAsFact` payload and `evaluateTurnProposals`' new skip branch.
4. **Rollback:** dropping the three columns loses only the new preference/flag/audit data; no existing behavior depends on them. Reverting the app code leaves the columns unused and harmless. A `..._revert.sql` dropping the index and three columns is straightforward.
5. After applying: `supabase db query --local --file supabase/tests/rls_coverage.sql`, the new SQL test(s), and `supabase db advisors --linked`.

## Open Questions

- **Parallelise the per-character Gatekeeper calls?** Design keeps the existing serial loop for a minimal diff; a follow-up (or an implementation task flag) can `Promise.all` them if a multi-character turn's pre-Narrator latency is a problem in practice. Not a spec concern.
- **Should `take_as_fact` be editable after a submission exists, or set-once?** Design allows it on both `createSubmission` and `updateSubmission` (consistent with content being editable until lock). If that proves confusing, a later change could freeze it at first write.
