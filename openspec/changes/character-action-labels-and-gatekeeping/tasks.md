## 1. Database

- [x] 1.1 Create migration `supabase/migrations/20260905000004_character_action_gatekeeping.sql`: `alter table user_preferences add column character_action_label text not null default 'player-prefixed' check (character_action_label in ('player-prefixed','plain','name-only'))`.
- [x] 1.2 In the same migration: `alter table submissions add column take_as_fact boolean not null default false`.
- [x] 1.3 In the same migration: `alter table canon_exceptions add column submission_id uuid references submissions(id) on delete set null` plus partial unique index `canon_exceptions_submission_uniq on canon_exceptions (submission_id) where submission_id is not null`.
- [x] 1.4 Confirm no RLS policy change is needed (user_preferences is auth.uid()-scoped; submissions and canon_exceptions gate through story_members / auth.uid() and the new columns ride those). Note the reasoning in the migration header comment.
- [x] 1.5 Apply locally via `docker exec -i supabase_db_storyforge psql -U postgres -d postgres`; confirm no errors.

## 2. Database — tests

- [x] 2.1 New `supabase/tests/take_as_fact_audit.sql` (transactional): inserting a submission with `take_as_fact = true` and a matching `canon_exceptions` row with that `submission_id` succeeds once; a second insert with the same `submission_id` is rejected by the unique index (proves the retry no-op guard).
- [x] 2.2 Run `supabase/tests/rls_coverage.sql`; confirm the "Append-only constraints OK" line and no *new* RLS gap from this migration (pre-existing `legal_acceptances` / `rate_limit_counters` gap is unrelated).

## 3. Generated types

- [x] 3.1 Hand-edit `apps/web/src/lib/supabase/database.types.ts`: add `character_action_label` to `user_preferences` Row/Insert/Update; `take_as_fact` to `submissions` Row/Insert/Update; `submission_id` to `canon_exceptions` Row/Insert/Update. `npm run typecheck` clean.

## 4. Label preference — engine + persistence

- [x] 4.1 New `apps/web/src/lib/turn-prefs/types.ts`: `CharacterActionLabel = 'player-prefixed' | 'plain' | 'name-only'`, `DEFAULT_CHARACTER_ACTION_LABEL`, a `parseCharacterActionLabel(value): CharacterActionLabel` guard, and a pure `characterActionHeading(label, name): string` helper implementing the three formats.
- [x] 4.2 New `apps/web/src/lib/turn-prefs/get-preferences.ts`: `getServerTurnPrefs()` — `getUser()` (nullable), read `user_preferences.character_action_label` by `user_id`, return `{ characterActionLabel }` defaulting when row/column absent. Never throws.
- [x] 4.3 New `apps/web/src/lib/turn-prefs/actions.ts`: `persistTurnPrefsAction(label: CharacterActionLabel)` — `requireUser`, validate via the guard, `upsert` on `user_preferences` with `onConflict: 'user_id'`.
- [x] 4.4 Unit-test `characterActionHeading` for all three styles and `parseCharacterActionLabel` for a bad value.

## 5. Label preference — UI

- [x] 5.1 Add a "Character action label" control (three options) to `apps/web/src/app/settings/appearance/` (or a clearly-separated section on that page), wired to `persistTurnPrefsAction`, showing the current value.
- [x] 5.2 `stories/[storyId]/page.tsx`: call `getServerTurnPrefs()` (Promise.all with existing reads) and pass `characterActionLabel` into `<TurnPanel>`.
- [x] 5.3 `turn-panel.tsx`: accept `characterActionLabel`; render the character-section `<h3>` via `characterActionHeading(characterActionLabel, character.name)`; leave `GM — Story action` unchanged. Remove the `isGM ? \`GM — Character action · …\` : name` expression.

## 6. Gatekeeper wiring — action + schema

- [x] 6.1 `submissionInputSchema` in `turns.ts`: add `takeAsFact: z.boolean().optional().default(false)`.
- [x] 6.2 `stories/[storyId]/actions.ts` `submitAction`: for an entity-attached submission, set `proposal` to the submitted `content`; read `takeAsFact` from the form; pass both to `createSubmission` / `updateSubmission`. For a no-entity submission, leave `proposal` absent and `takeAsFact` false.
- [x] 6.3 `createSubmission` / `updateSubmission` in `turns.ts`: resolve the acting user's story role (reuse the existing role read used for cross-entity submit permission); store `take_as_fact = requested && (role === 'owner' || role === 'gm')`, else false — regardless of payload. Write `proposals: {text: proposal}` as today.
- [x] 6.4 `Submission` type + `toSubmission` + `SubmissionRow`: add `takeAsFact: boolean`.

## 7. Gatekeeper wiring — turn context + evaluation

- [x] 7.1 `buildTurnContext` in `turns.ts`: include `take_as_fact` and the submitting user's role (or an `isManagerSubmission` boolean) in the per-submission data feeding `proposalSubmissions`; keep `proposalSubmissions` entries carrying `{ entityId, proposal, submissionId, takeAsFact }`.
- [x] 7.2 `evaluateTurnProposals` in `turns.ts`: for each `proposalSubmissions` entry —
  - if `takeAsFact`: skip `evaluateProposal`; write one `canon_exceptions` row (`rule_id='take_as_fact'`, `entity_id`, `exception_note`=action text, `created_by`, `submission_id`) with `on conflict (submission_id) do nothing`; push ruling line `- <entity>: "<action>" — taken as an established fact by the GM; narrate it as having happened.`
  - else: call `evaluateProposal` unchanged and push the verdict line as today.
- [x] 7.3 Confirm `usage_log` is still written per non-bypassed `gatekeeper` call (no change — `evaluateProposal` already does it) and that a bypass writes none.
- [x] 7.4 Failure behavior unchanged: a non-bypassed character action whose `gatekeeper` call exhausts retries fails the turn (existing typed error path); submissions untouched; retryable.

## 8. Gatekeeper wiring — UI

- [x] 8.1 `submission-form.tsx`: for a character (entity-attached) section, render an owner/GM-only "Take as fact — bypass rules" checkbox (`name="takeAsFact"`), with a one-line hint that the narrator will treat the action as established and it is recorded. Hidden for non-managers and for the story-action form.
- [x] 8.2 Pass whether the viewer is owner/GM into `SubmissionForm` (via `turn-panel.tsx`, which already has `isGM`).

## 9. Tests — engine

- [x] 9.1 `turns.test.ts` (or a focused new file): a character-attached submission now populates `proposalSubmissions` and triggers one `evaluateProposal` call; assert the ruling line reaches the Narrator prompt input.
- [x] 9.2 A `take_as_fact` submission from an owner/GM: `evaluateProposal` is NOT called for it, a `canon_exceptions` row is written with its `submission_id`, and the Narrator prompt carries the "established fact" line.
- [x] 9.3 A `take_as_fact` value from a `player`: stored as false, `evaluateProposal` IS called, no `canon_exceptions` row.
- [x] 9.4 A no-entity story-action submission: no `evaluateProposal` call, no `proposals` row, no `canon_exceptions` row (regression guard for "story action skips evaluation").
- [x] 9.5 Update any existing test/fixture that asserted a plain character turn produced an empty `proposalSubmissions` / no `proposals` row (BREAKING change per the gatekeeper delta).

## 10. Docs & verification

- [x] 10.1 `docs/docs/architecture/validation-gatekeeping.md`: note that character actions are gatekept (action text = proposal) and how the owner/GM `take_as_fact` bypass works and is audited. Cross-link from `turn-loop.md`. `npm run build` in `docs/` stays clean.
- [x] 10.2 From `apps/web`: `npm test`, `npm run typecheck`, `npm run build` all pass.
- [x] 10.3 Manual check against the live local NarutoLarp story: open a turn controlling multiple characters; confirm each character section heading follows the account setting; submit a plain action and confirm a `proposals` row appears after generation; submit one with "take as fact" and confirm a `canon_exceptions` row appears and no `proposals` row for it.
- [x] 10.4 `openspec validate character-action-labels-and-gatekeeping` passes; run `openspec archive character-action-labels-and-gatekeeping` after implementation is merged.
