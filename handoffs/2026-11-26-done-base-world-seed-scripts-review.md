# Done: review of base-world seed scripts (Opus Reviewer)

Handoff: `handoffs/2026-11-26-reviewer-base-world-seed-scripts.md`

## Verdict: REQUEST CHANGES

Both scripts are logically sound and rerunnable, but `copy-sheet-fields.ts` will not pass `npm run typecheck` (the `scripts/` folder is in tsconfig `include`, and `noUncheckedIndexedAccess` is on), and its `--skip` flag can silently drop the `table_secret` protection. Two small fix-now edits. `copy-story-cast.ts` typechecks as far as I can tell, but copies NPC `table_secret` wholesale; that needs an owner decision.

## What was done

Read the two scripts, `src/lib/engine/entities.ts` (`getEntity`, `createEntity`, `updateEntityField`), `scripts/create-universe-story.ts`, and `apps/web/tsconfig.json` (to confirm the typecheck scope and flags). Grepped `table_secret` only to confirm it is a character `data` key (it is, `campaign-config-hxh.test.ts:44,57`); no secret text read. No builds, DB, git, network or model calls. Scripts not edited.

## Findings (ranked)

1. **fix-now: typecheck error, `copy-sheet-fields.ts:32`.** `data[0].id` / `data[0].data`: with `noUncheckedIndexedAccess`, `data[0]` is `T | undefined`, and `data.length !== 1` does not narrow it (TS2532). Fix: `const row = data?.[0]; if (row === undefined || data.length !== 1) throw ...; return { id: row.id, data: (row.data ?? {}) as Record<string, unknown> };`. The `row.data` cast from `Json` to `Record<string, unknown>` is fine (the types overlap).
2. **fix-now: typecheck error, `copy-sheet-fields.ts:18`.** `out.push(process.argv[i + 1])`: the `!== undefined` check on a computed index `i + 1` does not narrow the second access, so the argument is `string | undefined` (TS2345). Fix: `const next = process.argv[i + 1]; if (value === \`--${name}\` && next !== undefined) out.push(next);`.
3. **fix-now: `--skip` replaces the defaults, `copy-sheet-fields.ts:40`.** Passing `--skip foo` (or `--skip ""`) drops `description` and `table_secret` from the skip set, so `table_secret` would be copied. The header implies those two are always protected. Fix: always union the defaults, e.g. `new Set(['description', 'table_secret', ...(args('skip')[0] ?? '').split(',').map(s => s.trim()).filter(Boolean)])`. (If the owner wants a way to copy `description`, add an explicit `--include` instead.)
4. **owner-decision: `copy-story-cast.ts:47` copies NPC `data` wholesale, including `table_secret` and `description`.** `controlled_by` is correctly excluded (`.is('controlled_by', null)` at :36, `controlledBy: null` at :47). But NPC GM secrets go into Base World with no filter. That may be intended (the secret belongs to the NPC), but it is inconsistent with copy-sheet-fields' default. Recommend the same default skip set (strip `table_secret` unless asked) unless the owner wants NPC secrets carried over.
5. **low: duplicate source names, `copy-story-cast.ts:42-50`.** `existing` is not updated after a create, so two source NPCs with the same name would both be created on the first run (a rerun then skips both). Fix: `existing.add(row.name)` after create. Cheap; recommend.
6. **low / owner-decision: `status` not copied, `copy-story-cast.ts:33,47`.** Only `name` and `data` are carried; every copied NPC starts at the default status (a dead or retired NPC becomes active). Fine if Base World is a fresh start.
7. **low: source reads bypass membership.** Both scripts read the source story with the service role and no `assertMember(fromStory, owner)` check; target writes are membership-checked (via `getEntity` and `createEntity`). Acceptable for a local one-off. Note it if these scripts are ever kept as tools.
8. **low: per-field validation order, `copy-sheet-fields.ts:55-58`.** `updateEntityField` validates the whole merged object on every write. If the target is currently missing a required field that comes later in key order, earlier writes fail. Partial progress is kept and a rerun picks up where it stopped, but it could stop on the first key. Workaround if it happens: a run with a `--pair` per entity, or write the required key first.
9. **nit: `pair.split('=')` at :47** silently truncates names that contain `=`; `arg()` in copy-story-cast takes the next argv even if it is another flag. Neither matters for the intended invocation.

## Answers to the handoff questions

1. **Correctness.** Wrong story: no. The target is resolved by `story_id = toStory` and written by entity id; `updateEntityField` writes to that entity's own story. `controlled_by`: never copied by either script. `table_secret`: skipped by default in sheet-fields (but see #3); copied by cast (#4). Double-writes on rerun: no (see 2). entity_history: one `apply_entity_update` per field, and one `create_entity_with_history` per NPC. Both are append-only RPCs that write the entity and its history together.
2. **Rerun safety.** Confirmed. Sheet-fields compares `JSON.stringify` of source and target. Both values round-trip through jsonb, which normalises key order, so a copied value compares equal on rerun. Source `null` with the key absent on the target is written once, then compares equal. Keys present only on the target are left alone, as documented. Cast skips names the target already has, exact match (but see #5).
3. **Logging.** Only names, key names and `JSON.stringify` lengths are printed; no values. The error path prints `error.message` only. That covers Supabase messages, `SchemaValidationError` (Zod issue text, which reports types and constraints, not values) and `InvalidCapabilityTransitionError` (prints the from and to `status` values only). Acceptable.
4. **CLAUDE.md rules.** No genre, universe or media-type conditionals. All writes go through engine functions, so validation goes through the pinned-schema dispatch. Strict TypeScript: two errors in copy-sheet-fields (#1, #2); copy-story-cast looks clean (`row.name` is `string`; `arg()` returns `string | undefined`, which is guarded).
5. **Mid-run failure.** Each script throws on the first error, prints the message and exits 1. Writes already made are committed (each RPC is its own transaction, with history), so partial progress is kept, and both scripts are rerunnable and idempotent for completed work. Acceptable per the handoff.

## Checks run

Static review only, as scoped. Typecheck findings #1 and #2 come from reading the code against `tsconfig.json` (`strict`, `noUncheckedIndexedAccess: true`, `include: **/*.ts`), not from running `tsc`, because the handoff forbids builds. The Manager should run `npm run typecheck` after the fixes.

## Skipped

Did not run tsc, the scripts (including `--dry-run`) or any DB query, per the handoff.

## Open questions for the owner

- #4: should Base World NPCs keep their GM `table_secret` (and `description`) from the source story, or be stripped?
- #6: should copied NPCs keep their source `status`?
