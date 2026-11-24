# Done: voice-lab-revamp backend, round 2

Builder: Claude Sonnet. No db or supabase commands, no build, no `.env*` reads, no git writes, no deletes. Not touched: `cast.ts`, `cast-repo.ts`, the migration, `package.json`, UI.

## 1. Fast-free bug
- **Root cause:** `buildFastFreeModelConfig()` was a hand-listed role map that was never updated when `voice_caster` joined `CONFIGURABLE_TEXT_ROLES`, so the role was unset and resolved to the paid legacy default.
- `apps/web/src/lib/ai/performance-profiles.ts` (return object, about lines 57-71): added `voice_caster: bookkeeping` (same as `summarizer`).
- **Same omission, found on audit:** `character_designer` and `world_builder` were also missing from fast-free. Both were silently paid defaults. Set to `hosted` (same as `premise`). Also added `voice_caster` to the "runs locally" list in `describeFastFreeModelConfig`.
- `settings-actions.test.ts` line 156: `fastFree` fixture now includes `character_designer`, `world_builder` and `voice_caster` (all `openrouter/free`).
- Other builders checked: `allFreeOpenRouterModelConfig`, `localModelConfig` and `claudeSubscriptionModelConfig` derive from `CONFIGURABLE_TEXT_ROLES` (fine). `fastDefaultModelConfig` is explicit and already sets `voice_caster`. `roles.ts` needed no edit.
- New test in `performance-profiles.test.ts` (end of file): the role list comes from `CONFIGURABLE_TEXT_ROLES` plus `premise`. It asserts every role is set for fast-free (hosted only, hosted + local, empty catalogs), all-free, local, fast default and the Claude subscription preset.

## 2. Finding 3, voices list untrusted
`apps/web/src/lib/voice-lab/cast-voices.ts`:
- The Voices prompt section is now `untrusted` (nonce fence).
- Request schema: at most 200 voices (was 300). `id`, `label` and `group` are at most 100 characters each, with control characters rejected. `entityIds` are now `z.uuid()`, which also closes nit 8.
- Tests in `cast-voices.test.ts`:
  - the hostile label sits inside the `<untrusted label="Voices">` fence;
  - 400 and no model call for each of: too many voices, over-long id, label and group, a control character, and a non-uuid entity id;
  - the maximum-size list is accepted.

## 3. Finding 4, assignment coverage
- `buildAssignmentsSchema` (`cast-voices.ts`, `superRefine`) now also adds an issue `Missing assignment for "<id>"` for every requested character that has no assignment. Duplicate, unknown-character and unknown-voice checks already existed.
- All of these fail through the existing one-retry-then-`StructuredOutputError` (502) path.
- Tests: a partial list is retried with the missing id named; a duplicate is retried; an unknown entity is retried; an unoffered voice is retried; persistent partial output gives 502, two failed usage rows and no partial success.

## 4. Finding 5, history rows on cast removal
- New `apps/web/src/lib/voice-lab/cast-actions.test.ts`. It uses a fake service-role client and a mocked auth and role check, and it exercises the real `cast-actions.ts` and `cast-repo.ts`.
- It asserts:
  - removal calls only the `remove_voice_cast_member` RPC, once per unique character, with story id, entity id and acting user;
  - it never calls `.from()`, so there is no direct delete;
  - "not in cast" is reported as unchanged;
  - a non-owner/GM is refused before any write (same for add);
  - an RPC error is surfaced;
  - non-uuid ids and empty lists are rejected before any write.
- **Still untested until the migration is applied:** that the SQL RPC actually writes the `entity_history` row with `is_reversal=true` and `reverses` in the diff; that the original rows are kept; RLS on `voice_cast`; the add RPC's history row. Run `supabase/tests/rls_coverage.sql` and `supabase db advisors --linked` after applying.

## Checks (from `apps/web`)
`npx vitest run` (the first run had one failing test of mine, a wrong closing-fence string; fixed, rerun below):
```
 Test Files  193 passed (193)
      Tests  2499 passed (2499)
```
`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit
```
Exit 0, no errors.

## Skipped / left alone
- Finding 6 (an older config with no override resolves `voice_caster` to a paid default): owner decision, untouched.
- The snapshot fallback helpers and the migration: untouched, per the brief.
- Process note: my first shell edit script half-ran after a heredoc parse error; I verified each file's final state afterwards and fixed one regex that had been written with raw control bytes (now `\u0000-\u001f\u007f` escapes).
