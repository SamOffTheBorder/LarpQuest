# Done: review of profile library slice 1A fixes

Reviewer: Claude Opus subagent. Date: 2026-11-26. Handoff: `handoffs/2026-11-26-reviewer-profile-library-slice1a-fixes.md`. Standard: `handoffs/2026-11-26-builder-profile-library-slice1a-fixes.md`. Paths are under `apps/web/src` unless stated otherwise. I edited no file under review. Scratch files live only in the session scratchpad.

## Verdict: APPROVE

All five fixes are implemented and tested. The loader mutation tests show the new tests do catch a loader that ignores the pinned version. The tests pass, and typecheck has no errors in this job's files. Every finding is Low or Info. One of them is a factual error in the builder's done note: its line-ending table.

## Answers

1. **All five fixes are implemented and tested.**
   - **Fix 1 (old-version tests):**
     - `lib/engine/universes.test.ts:772-789`
     - `lib/engine/turns.test.ts:78-89`: loader wrapper.
     - `lib/engine/turns.test.ts:385-386`: versioned mock.
     - `lib/engine/turns.test.ts:1476-1492`: the test.
     - `lib/engine/dice.test.ts:16-26` and `:318-328`.
   - **Fix 2 (1.3a scan):** `lib/engine/base-fields.test.ts:141-187`.
   - **Fix 3 (collision rule):**
     - Code: `lib/engine/base-fields.ts:121-134`.
     - Tests: `base-fields.test.ts:86-100` and `universes.test.ts:791-826`.
   - **Fix 4 (warning on the app path):**
     - Code: `app/stories/[storyId]/world/schema-actions.ts:138`.
     - Test: `schema-actions-warnings.test.ts`.
   - **Fix 5 (label-only edit, parse note):**
     - Type-change block: `lib/engine/schema-editing.ts:112-116`, called from `:142`.
     - Test: `schema-editing.test.ts:219-232`.
     - Parse note: `lib/research/merge-notes.ts:25-29`, rendered at `app/universes/[draftId]/review/section-review.tsx:142,189`.
     - Test: `lib/research/base-fields-research.test.ts:94-97`.
2. **Fix 1 mutation tests: the builder's caveat is refuted.**
   - Method: a scratch vitest config used an alias to swap `universe-version-loader` for each mutant. I ran it on the turns, dice and universes test files.

   | Loader | Result | Which of the 3 new tests failed |
   |---|---|---|
   | Original | 3 files, 230 tests passed | none |
   | Version filter removed | 4 failed | dice and turns failed; **universes `:772` still passed** (see L1) |
   | Hardcoded `.eq('version', 2)` | 6 failed | all 3 |
   | Latest row (`.order().limit(1)`) | 6 failed | all 3 |

3. **Fix 2 scan:**
   - **What it catches:** a literal `.select('id, entity_schema')`, a `.select(CONST)` where the constant names the column, and a template literal. A self-test at `base-fields.test.ts:178-186` proves all three. The scan does not flag `entity_schema_note`.
   - **Allow-list:** the deviation (loader module instead of `memory-worker.ts`) is recorded in `openspec/changes/profile-character-library/design.md:67`. The spec and tasks still say the old thing (L2).
   - **Remaining gaps:** see L3.
4. **Fix 3 collision rule:**
   - **Both call sites covered:**
     - `createUniverse` (`universes.ts:288`) and `publishUniverseVersion` (`:342`) both use derived-mode `withBaseFields`.
     - Both are tested with a same-type `backstory` (its own label and required flag are kept) and a clashing number `notes` (base wins, note recorded): `universes.test.ts:813,819`.
   - **Type mismatch:** still resolves to the base field with a note.
   - **No per-field description:** the claim is verified. `lib/engine/schema.ts:16-20` gives `baseFieldSchema` only `key`, `label` and `required`, and every field variant is `.strict()`.
5. **Fix 4 and fix 5:**
   - The warning call now receives `entitySchema`. The test fails without it.
   - A label-only edit on a clashing stored base field is allowed, while a type change still throws (test checks both).
   - The "does not parse" note renders in the review card.
6. **Line endings (CR / LF):**

   | File | CR / LF | Style |
   |---|---|---|
   | `dice.test.ts` | 410/410 | CRLF |
   | `turns.test.ts` | 2496/2496 | CRLF |
   | `base-fields.ts` | 149/149 | CRLF |
   | `base-fields.test.ts` | **0/187** | **LF** |
   | `universes.test.ts` | **1/827** | **LF, plus one CRLF line at 4** |
   | `schema-editing.ts` | 0/305 | LF |
   | `schema-editing.test.ts` | 0/268 | LF |
   | `merge-notes.ts` | 33/33 | CRLF |
   | `base-fields-research.test.ts` | 0/103 | LF |
   | `section-review.tsx` | 0/250 | LF |
   | `schema-actions.ts` | 0/178 | LF |
   | `schema-actions-warnings.test.ts` | 0/36 | LF |
   | `design.md` | 155/155 | CRLF |

   - `base-fields.test.ts` is still LF, as the slice 1A note said. It was not converted to CRLF, so the premise of the question does not hold.
   - The builder's table says "every file is fully CRLF" and gives `base-fields.test` as 187/187. That is wrong for 8 of the 13 files (L4).
   - Without git, I cannot prove whether any file's style changed in this job. The current states are internally consistent apart from the one mixed line in `universes.test.ts`.
7. **Rule 1 grep** (genre, chakra, naruto, hunter, nen, anime, manga, novel, media_type, ninja, universe_name), run over the changed non-test files and the loader. Two hits, both harmless:
   - `schema-editing.ts:38`: a doc comment that states the rule.
   - `section-review.tsx:231`: placeholder text, "field path (e.g. media_type)", which is not a branch.

   No engine conditionals.
8. **Checks:** output is in the next section.

## Findings (ranked)

| # | Sev | File:line | Finding | Action |
|---|---|---|---|---|
| L1 | Low | `lib/engine/universes.test.ts:772-789` | The v1/v2 test passes even when the loader drops the version filter, because the mock returns the first inserted row, which is v1. Insert v2 first, or assert that the filter was applied. | fix-now |
| L2 | Low | `openspec/changes/profile-character-library/tasks.md:6`, `specs/base-character-fields/spec.md:49` | Both still name `memory-worker.ts` as the allowed reader. design.md:67 records the deviation, but the spec and tasks contradict the code. Change is doc-only. | fix-now |
| L3 | Low | `lib/engine/base-fields.test.ts:167` | The scan misses three column-list forms: <ul><li>a multi-line column list (the regex excludes `\n`);</li><li>an aliased column (`'id, schema:entity_schema'`);</li><li>trailing whitespace before the closing quote.</li></ul>It also does not flag `select('*')` on `universe_versions`. Acceptable for a guard test; widen it if cheap. | fix-now (optional) |
| L4 | Low | `handoffs/2026-11-26-done-profile-library-slice1a-fixes.md:17` | The line-ending table is incorrect. It reports CRLF for files that are LF. This conflicts with hard rule 5 (report outcomes faithfully); correct the note. | fix-now |
| L5 | Low | `lib/engine/universes.test.ts:4` | One CRLF line in an LF file (the new `EntitySchema` import). Report only; the brief asked for no conversion. | owner-decision |
| I1 | Info | `app/stories/[storyId]/world/schema-actions-warnings.test.ts`, `lib/engine/schema-editing.ts:218-229` | The test mocks an unmerged schema with no `notes` field. In production the merged schema already contains every base key, so `add_field notes` is rejected in `applySchemaEdits` before the warning branch runs. The wiring is right, but the warning path is nearly unreachable in the app. | owner-decision |
| I2 | Info | `lib/engine/base-fields.ts:78-81` | The doc comment mentions "description", which the field schema does not have. | fix-now (trivial) |
| I3 | Info | `lib/engine/turns.test.ts:78-89`, `dice.test.ts:16-26` | The wrappers record the caller's version argument, not the version actually loaded. The key assertions are what catch a loader mutation (confirmed above). | none |

## Check output (from `apps/web`, PowerShell)

`npx vitest run` covered dice, turns, base-fields, universes, schema-editing, base-fields-research and the world folder:

```
Test Files  11 passed (11)
     Tests  297 passed (297)
```

**`npm run typecheck`:** exit 2. It stopped on syntax errors in a file owned by the other builder (`lib/profile/story-copy.test.ts`):

```
src/lib/profile/story-copy.test.ts(22,15): error TS1005: ';' expected.
src/lib/profile/story-copy.test.ts(25,12): error TS1005: ';' expected.
src/lib/profile/story-copy.test.ts(26,1): error TS1109: Expression expected.
src/lib/profile/story-copy.test.ts(26,2): error TS1128: Declaration or statement expected.
src/lib/profile/story-copy.test.ts(26,3): error TS1128: Declaration or statement expected.
```

**Re-run without `lib/profile`:** because those syntax errors stop the type check, I re-ran `npx tsc` with a scratch tsconfig that extends the app config and excludes `src/lib/profile/**`. It exited 2 with only errors that are not this job's:

```
src/lib/engine/account-deletion.test.ts(57,63): error TS2322 ...
src/lib/profile/test-support.ts(41,52): error TS2379 ...   (pulled in via import)
src/lib/profile/test-support.ts(67,27): error TS2379 ...
```

There are no errors in this job's files.

**Mutation runs:** results are in the table under question 2. I ran the scratch config and mutant loaders from the session scratchpad; nothing in the project was touched.

## Skipped / notes

- No git, build, database, network or model calls. I opened no `.env` files and none of the excluded folders.
- Whether line endings changed in this job cannot be proven without git.
