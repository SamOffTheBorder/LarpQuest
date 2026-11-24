CHANGES NEEDED

Independent review of dice Phase A (Builder: Codex). Reviewer: Claude (Sonnet), read-only. Standard: `openspec/changes/dice-roll-system/design.md` D1, D2, Manager review; `specs/dice-resolution/spec.md`; `tasks.md` 1.1-1.3; root `CLAUDE.md` constraint 1.

Summary: grammar, limits, all worked examples and the outcome ladder match the design. I enumerated every d20 face against all four tiers (with and without modifiers, 0/-5/+3/+100) and a d4 pool of 3 dice against all tiers, and compared against an independent reading of D2: zero mismatches. Dispatch is table-only and typecheck enforces a handler per slug. The findings are one robustness defect in the parser, one untyped crash in field resolution, API gaps for the next phase, and thin tests.

## Findings (ranked)

### 1. fix-now: parser trim is quadratic and runs before any length cap (DoS)
`apps/web/src/lib/engine/dice-notation.ts:18-19`. The trim regex `/^[ws]+|[ws]+$/g` is evaluated on the raw input, and the 32-character limit is checked only on the trimmed result. Expected: reject over-long input cheaply (D2: "Maximum 32 input characters"; "no allocation ... until bounds validated"). Actual: `'2d6' + ' \t'.repeat(30000) + 'x'` (60k chars) takes about 1.6 s in `parseDiceNotation`, growing quadratically; the manual-roll path accepts client text. Also, trailing-only whitespace runs are fast, so the existing tests do not show it. Fix: cap the raw length before any regex (for example reject `input.length > 64`, or trim by index scanning from both ends in O(n)), then apply the 32 limit to the trimmed string as now. Decide and document whether the 32 limit applies pre- or post-trim (post-trim is what the code does; D2 is ambiguous).

### 2. fix-now: `resolveField` throws a bare TypeError for prototype-named entity types
`apps/web/src/lib/engine/resolution-models.ts:24`. `schema.entity_types[entityType]?.fields.find(...)` reads an inherited key. With a binding whose `entityType` is `constructor`, `__proto__`, `toString` or `hasOwnProperty` (the binding schema at line 13 accepts any non-empty string), `entity_types[...]` is a function/object without `.fields`, so `.fields.find` throws `TypeError: Cannot read properties of undefined (reading 'find')`. Expected: typed `ResolutionConfigurationError` (spec: "Unknown ... MUST be typed errors"). Verified by probe for all four names. Fix: `const type = Object.hasOwn(schema.entity_types, entityType) ? schema.entity_types[entityType] : undefined; if (!type) throw new ResolutionConfigurationError('Unknown entity type')`. Also this is a distinct message from "Missing field" for the unknown-entity case, which currently reports "Missing field".

### 3. fix-now: resolved model does not expose its parsed config; no config snapshot is possible
`resolution-models.ts:36-45, 78, 83, 94`. D1/D3 require the effective configuration (with defaults applied) to be captured in `dice_turn_plans` and the roll's model/config snapshot. `ResolutionModel` exposes `checks` and `configSchema` only; `config.sides/tiers/partialMargin/naturalCriticals/baseDice/hitFace/criticalSurplus` are closed over. Phase B must re-parse the raw input itself to learn defaults, which can drift from the model's. Fix: add `readonly config: Readonly<Record<string, unknown>>` (the Zod-parsed value, JSON-serialisable) to `ResolutionModel`; for `none` it is `{}`.

### 4. fix-now: `ResolutionRoll` lacks fields the `dice_rolls` row needs
`resolution-models.ts:35`. D3's row stores model slug, check key, and "modifiers with sources" (an ordered array). The roll carries a single `field` and no `model`, `checkKey`, `entityType` echo, nor `modifiers[]`. Not fatal (caller can add them), but `DiceRoll` (free) has no `modifiers` while `ResolutionRoll` has `field`, so Phase B must map two shapes. Fix: add `model: ResolutionModelName`, `checkKey: string`, and `modifiers: FieldSnapshot[]` (length 1 for checks, empty for free) to `ResolutionRoll`; keep `field` only if wanted. Everything present is plain JSON (verified a roll through `JSON.stringify`); no functions or classes in the roll or snapshot.

### 5. owner-decision: VT (0x0B) and edge whitespace accepted as ASCII whitespace
`dice-notation.ts:18`. The class `\x09-\x0d` includes vertical tab (0x0B). D2 says "ASCII whitespace"; the WHATWG definition (tab, LF, FF, CR, space) excludes VT. `'\u000b2d6'` parses as `2d6`; `'\u001c2d6'` is rejected. Harmless; pick a definition and test it.

### 6. fix-now (test only): the "unknown slug fails typecheck" test is vacuous
`resolution-models.test.ts:8-10`. The `@ts-expect-error` assigns an object literal to a locally invented `Record<ResolutionModelName | 'new_model', true>`; it fails regardless of the production code. The real guard is `factories: Record<ResolutionModelName, ...>` at `resolution-models.ts:75`, which I confirmed does force an entry per slug (adding a slug to `RESOLUTION_MODELS` without a factory yields a missing-property error), but nothing tests it. Fix: delete the fixture, or derive it from the real table (export `type ResolutionFactories` and assert `Record<ResolutionModelName, unknown>` assignability the other way, or note the guarantee in a comment).

### 7. owner-decision (minor): defaults require `checks`; `none` rejects undefined
`resolveResolutionModel('single_die', {})` throws because `checks` is required with min 1; defaults (d20, 8/12/16/20, d6 pool 5+) are only reachable when checks are supplied. Matches D1 (1-32 checks). `resolveResolutionModel('none', undefined)` throws; D1 says standalone null resolves to `none/{}`, so the Phase B caller must coalesce to `{}`. Consider `none` accepting `undefined`/`null`.

### 8. note (no action): float rounding in `floor(value*scale+offset)`
`0.29*100 = 28.999999999999996` floors to 28. This is exactly D1's formula; it is recorded in the snapshot (rawValue, scale, offset, contribution), so reproducible. No change unless the owner wants decimal-safe math.

## Per-question answers

1. Correctness against D2 (probed, actual vs expected): whitespace trim OK (tab/LF/CR/space; inner whitespace rejected), uppercase D rejected, zero/leading-zero/negative counts rejected, `1d1` rejected (sides 2-1000), `101d6`, `1d1001`, `1d6+1001`, `1d6-1001` rejected, `100d1000+1000` and `100d1000-1000` accepted, `1d6++1`, `1d6+-1`, `1d6+1+1`, `1d6+`, `+1d6`, `-1d6`, `1d6-00`, `1d6+0001` rejected, `+0`/`-0` canonicalise to bare `NdS`, 20-digit counts/sides/constants rejected (bounds, no precision issue), fullwidth digits and NUL rejected, code text rejected. No differences from D2 except findings 1 and 5.
2. Grading: zero mismatches (see Summary). Boundaries confirmed: single_die at tier 12 face 9 failure, 10 partial, 12 success; natural 1/max beat any total; `naturalCriticals:false` makes face 1 a plain grade; d2 gives critical_failure/critical_success; pool: zero hits and all ones is critical_failure, hits==required-1 partial (including zero hits not all ones with required 1), required+surplus critical_success.
3. Randomness: every die is `random.nextInt(1, sides+1)` (probe: three calls `[1,21]`), faces validated as integers in range (RangeError otherwise); no `Math.random`, no clock. `dice-random.server.ts` imports `server-only`, uses `node:crypto.randomInt(min,max)` (rejection sampling, unbiased); passing it as `nextInt` is correct. Same seeded source gives same result (probe and test).
4. Modifier resolution: field keys come only from config. Missing field in schema, missing/non-own value, string/NaN/Infinity/null value, resource without component, component on number, other primitive, mismatched entity type: all `ResolutionConfigurationError` (except prototype-named entity type, finding 2). Resource `{current:1}` missing `max` with component `max` errors. Contribution bounds [-100,100] inclusive correct (100 and -100 ok, 101 rejected). Negative values floor toward -inf (`-3*0.5` gives -2).
5. Dispatch: all model behavior is reached via the `factories` table (`resolution-models.ts:75-104`); lookup uses `Object.hasOwn`, so `constructor`/`__proto__` slugs are typed errors. No branch on slug, genre, universe, media type or stat name (grep clean). Typecheck enforcement is real (see finding 6 for the test).
6. Tests: see list below.
7. API fitness: see findings 3 and 4; results are plain JSON; `RandomSource` injection is fine; no timing or seed leaks into request paths.

## Missing tests (required by the brief, absent)

dice-notation.test.ts:
- No assertion on parsed values for any valid input (count, sides, constant, canonical exact strings). The round-trip test passes for a parser that returns constant 0 or drops the sign.
- Valid boundaries never asserted to succeed with exact values: `100d1000+1000`, `100d1000-1000`, `1d2`, `1d6+1000`, `1d6-1000` appear only as round-trip inputs.
- Missing rejections: `1d6++1`, `1d6+-1`, `1d6+1+1`, `1d6+`(alone), `+1d6`, `-1d6`, `1d6-00`, `1d6+0001`, `1d0`, fullwidth digits, inner tab/newline, NUL, `1d6+1+1`.
- 32-character limit not isolated: the only candidate, `'1d6+'.padEnd(33,'1')`, would also fail the bounds check (+1111...), so the test cannot detect a missing length check. Needs a case that is valid except for length (for example whitespace-padded or leading-zero-free 33-char form if any exists; otherwise a unit test of the cap directly) and a very long input timing/size case.
- Trim behavior: only `\t2d6+3\r\n` (round trip). No test for leading-only, trailing-only, VT, or non-ASCII whitespace besides NBSP.
- `rollDice`: no test that exactly `count` draws occur with arguments `(1, sides+1)`, no test for an out-of-range or non-integer face from the source (the RangeError path), no test for ordering with more than 2 dice, no test that a mid-way bad face does not return a partial result.
- Nothing about error `name`/message distinction between syntax and bounds.

resolution-models.test.ts:
- `model.grade()` is never called for either model; only the standalone helper functions are tested. Config wiring (defaults 8/12/16/20, partialMargin 2, naturalCriticals default true, hitFace 5, criticalSurplus 2, baseDice 1, tier to target lookup, `faces.length !== 1` rejection, face-range rejection, unknown difficulty `constructor`) is untested.
- Single-die exhaustion is incomplete: the 6x6 loop runs with `naturalCriticals:false` only; the d20 x four tiers matrix with natural criticals and with modifiers (total != face) is not enumerated; only five faces at one tier are asserted with total = face. Modifier-driven transitions (modifier pushes failure to partial/success, natural 20 with -100) are only spot-checked at tier 12.
- Pool exhaustion uses 2 dice and one surplus value; no 3+ dice, no zero-hits-not-all-ones with required 1 (partial), no `criticalSurplus` boundary at hits == required+surplus-1, no all-ones with `hitFace` equal to sides, no model-level `roll` with a contribution that changes pool size, no pool sizes 1 and 100 boundary (only -1 and missing value are tested), no bound 101.
- Seeded repeatability only for `single_die`; none for `dice_pool`; no test that different seeds can differ.
- Field resolution: contribution bounds ±100 inclusive (only 101 tested), negative floor, `scale`/`offset` bound violations (±101) at resolution, unknown entity type in schema (only mismatch tested), prototype-named entity type, non-own (inherited) values, resource `current` success path, `resource` with nonnumeric component value.
- Config validation: check key 64 vs 65 chars, 32 vs 33 checks, key charset (`a-b`, `1a`, trailing newline), partialMargin 0/10/11/non-integer, baseDice 100/101, criticalSurplus 0/101, tier bounds (1000/1001 and pool 100/101), `hitFace` 1 and `hitFace > sides` for sides 6, missing keys in tiers, extra tiers key, `none` grade returning null, `none.resolveField` throwing, check key not in config (`roll` with unknown key), hostile check keys.
- No test that rejected configs/rolls make zero draws for single_die (only pool).
- No test that `dice-random.server.ts` exists/is server-only or that it never uses modulo (acceptable to omit if reviewed; note).

Loose existing assertions (would pass on a wrong implementation):
- `dice-notation.test.ts:5-8` round trip (above).
- `dice-notation.test.ts:9-13` rejection test asserts only `DiceNotationError` class; a parser that rejects for the wrong reason, or the over-length case via bounds, passes.
- `resolution-models.test.ts:8-10` type fixture (finding 6).
- `resolution-models.test.ts:25-26` config rejection loop: `toThrow(ResolutionConfigurationError)` for 6 configs without distinguishing which rule fired; a schema that rejected everything would pass.
- `resolution-models.test.ts:41-47` field-failure loop: same, class-only; `[binding,'actor',{value:101}]` conflates bound failure with other failures.
- `resolution-models.test.ts:55-62` partial tier cases: `-100` natural-critical check proves precedence only at one tier and target.

## Command output

From `apps/web`:

`npm test`:
```
 Test Files  115 passed (115)
      Tests  1147 passed (1147)
   Start at  06:33:36
   Duration  4.97s
```
No failures in this run (the Builder's done note reported four failures in `src/lib/import/` from concurrent work; they were not present in this run).

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit
```
(exit clean, no errors)

Scratch probes (not part of the project): `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\dice-review\probe.ts` and `probe2.ts`, run with `npx tsx` from `apps/web`. Key results: `single mism 0`, `pool mism 0`, `mod mism 0`; prototype-named entity types throw TypeError; 60k-character mixed whitespace string takes 1645 ms in `parseDiceNotation`.

## Re-review 2

Verdict: APPROVE

Re-ran my scratch probes (probe.ts, probe2.ts) and a scratch type check against the fixed `dice-notation.ts`, `resolution-models.ts`, `dice-random.server.ts` and both test files. No project file was edited.

| # | Finding | Status | Evidence |
|---|---|---|---|
| 1 | Quadratic trim, no raw cap | closed | `dice-notation.ts:19` rejects `input.length > 32` before any scan; trim is an O(n) index loop (`:20-24`). Probe: 60k mixed-whitespace input 0 ms (was 1645 ms); runs of 20k/40k/80k spaces 0 ms. Test `dice-notation.test.ts:29-41` asserts the message and a <50 ms bound. |
| 2 | Untyped TypeError for prototype entity types | closed | `resolution-models.ts:24-25` uses `Object.hasOwn` and throws `ResolutionConfigurationError('Unknown entity type')`. Probe: `constructor`, `__proto__`, `toString`, `hasOwnProperty` all typed. Tests `resolution-models.test.ts:78-88`. |
| 3 | Config not exposed | closed | `ResolutionModel.config` at `:41`, set at `:81, :86, :97` (defaults applied; `none` is `{}`). Tests `:89-101` check defaults and a JSON round trip. |
| 4 | Roll lacks model/checkKey/modifiers | closed | `ResolutionRoll` at `:37`; `roll()` at `:91, :104`; `DiceRoll.modifiers: []` at `dice-notation.ts:46`. Roll JSON round trip tested (`:95-99`). |
| 5 | VT treated as whitespace | not closed, accepted | `dice-notation.ts:20` still includes 0x0B; the builder documented it as the chosen definition and the test pins it (`:32`). Remains an owner-decision; no action needed unless the owner wants WHATWG whitespace. |
| 6 | Vacuous type fixture | closed | `resolution-models.test.ts:8-12` checks the exported production table, and `resolution-models.ts:107` uses `satisfies Record<ResolutionModelName, ...>`. In a scratch copy with `'new_model'` added to `RESOLUTION_MODELS`, tsc failed at test lines 10/11 and at `resolution-models.ts:107, :111`; with the slug removed it was clean. |
| 7 | `none` rejects undefined | not closed, minor | Unchanged; Phase B must coalesce to `{}`. |
| 8 | Float floor | no action | Unchanged by design. |

Grading unchanged: my exhaustive enumerations re-ran with `single mism 0`, `pool mism 0`, `mod mism 0`. The test file now enumerates d20 x 4 tiers x modifiers (0/-5/3/100) and d4 pool x 3 dice x 4 tiers with independent expected values (`:140-154`).

Missing-test list: now covered with specific assertions (exact parsed values and canonicals at the boundaries, per-input rejection reasons for syntax versus bounds, draw arguments `[1, sides+1]`, bad-face RangeError with a draw count, 32-character cap isolated, whitespace set including VT and non-ASCII, `model.grade()` wiring and `Unknown difficulty`, pool-size boundaries 0/99/100, tier/partialMargin/baseDice/criticalSurplus/hitFace limits, check-key length and charset, prototype-key cases, seeded pool repeatability and difference). Remaining looseness (minor): the config-rejection loops at `:30` and `:118` use substring messages rather than error classes alone, which is acceptable; there is still no test for `dice-random.server.ts` (reviewed by inspection; accepted).

Commands, from `apps/web`:
- `npm test`: Test Files 117 passed (117); Tests 1184 passed (1184); Duration 4.56s.
- `npm run typecheck`: the first run reported one error in `src/lib/ai/performance-profiles.ts(73,58)` (not a builder file; not in the git-modified list); a rerun immediately afterwards reported 0 errors, so it was another agent's in-flight edit.
