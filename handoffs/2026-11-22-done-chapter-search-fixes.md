# Done note: chapter-search-fixes

**By:** Codex Builder (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-chapter-search-fixes.md`

## Result
Done: the four fixes and the Manager-approved scoped entity parity are implemented; the requested automated checks pass, with database and browser verification still pending.

## What was done
- F1 root cause: the lifecycle migration copied an older RPC definition and dropped the hidden filter; no earlier definition filtered rolled-back chapters. Added `supabase/migrations/20261122000001_search_story_visibility.sql`, preserving the latest function body and permissions while adding both filters; retained the defensive app filters and updated their comment. Added a transactional direct-RPC membership and visibility test in `supabase/tests/search_story_visibility.sql`. Database execution was not authorized and is unverified.
- F2 root cause: the reader effect scanned on each controlled-input update, while only the navigator request had a delay. Added shared 300 ms timing and a cancellable highlight scheduler in `apps/web/src/lib/search/debounce.ts`; updated the reader and navigator, with immediate first nonempty pass, empty-query cleanup and deferred counter reset. `debounce.test.ts` covers rapid typing, clear, and immediate pass. Browser arrival and history remain unverified.
- F3 root cause: decoding the entire extracted string also decoded code literals. `apps/web/src/lib/search/narrative.ts` now leaves code, HTML and image tokens literal and decodes ordinary-text numeric references and the six supported names (`amp`, `lt`, `gt`, `quot`, `apos`, `nbsp`). Invalid numeric values including zero, surrogates, and out-of-range values become the replacement character; Windows-1252 numeric references follow HTML decoding. `text.test.ts` checks rendered-text and count parity for the supported fixtures and separately pins the `&copy;` limitation. Other named references stay literal on the server and may have different counts from browser highlights, as the Manager directed. The parity test uses Next's bundled HTML parser and replaces `pre` tags with `div` to work around that parser's raw-pre behavior; real-browser verification remains useful.
- F4 root cause: the test read the machine's exported keep-alive setting while expecting a fixed value. Injected `30m` in that test and added an isolated-module test of the `OLLAMA_KEEP_ALIVE` fallback in `apps/web/src/lib/ai/gateway.test.ts`; production behavior and defaults are unchanged.
- Added the two requested scenarios and review-fix tasks to `openspec/changes/chapter-integrated-search/`; task 4.3 is checked under the Manager-approved scoped parity decision. The architecture document did not describe which chapters search excludes, so no correction was needed.

## Follow-up checks (2026-11-22)
| Check | Result | Output |
|---|---|---|
| `openspec validate chapter-integrated-search` | pass, exit 0 | `Change 'chapter-integrated-search' is valid` |
| `OLLAMA_KEEP_ALIVE=5m npm test -- --configLoader native --pool threads` | pass, exit 0 | `Test Files 112 passed (112)`; `Tests 1099 passed (1099)`; `Duration 3.05s`. PowerShell set `$env:OLLAMA_KEEP_ALIVE='5m'` before running the command. |
| `npm run typecheck` | pass, exit 0 | `tsc --noEmit`; no diagnostics. |
| Scoped ESLint, same prior file list plus gateway test | pass, exit 0 | No diagnostics. |

## Earlier checks (before the F3 follow-up)
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `openspec validate chapter-integrated-search` | pass, exit 0 | `Change 'chapter-integrated-search' is valid`. |
| `npm test`, `OLLAMA_KEEP_ALIVE=5m` | fail, exit 1 | Default config loader: `Error: spawn EPERM` while loading Vite config. With `npm test -- --configLoader native --pool threads`: `Test Files 2 failed | 109 passed (111)`; `Tests 2 failed | 1091 passed (1093)`. Search parity: `expected 'Other named entities: &copy;' to be 'Other named entities: ?'`. Parallel import failure: `src/lib/import/private-content.test.ts > private import blocks > excludes real private passages from every builder sink while preserving unmarked text`, `AssertionError: expected ... not to match /GM-private|Scheduled arc|FULL LINEAGE MECHANISM/iu`. Test counts reflect concurrent edits. |
| Focused search and gateway tests with native loader and threads | fail, exit 1 | `Test Files 1 failed | 2 passed (3)`; `Tests 1 failed | 43 passed (44)`; named-entity parity failure above. |
| `npm run typecheck` | fail, exit 1 | `src/lib/import/private-content.ts(42,32): error TS2345: Argument of type 'Token[] | undefined' is not assignable to parameter of type 'Token[]'. Type 'undefined' is not assignable to type 'Token[]'.` This is in the parallel import scope. |
| Scoped ESLint, prior file list plus gateway test | pass, exit 0 | No diagnostics. |
| Migration static check | pass, exit 0 | Exactly one `create or replace function search_story`; `archived_at`, `hidden_at`, and `rolled_back_at` null predicates and revoke/grant lines present. |
| Migration application / SQL test / RLS coverage / advisors | skipped | Handoff prohibits database writes and Docker-dependent Supabase commands; Manager applies and checks these. |
| Production build | skipped | Explicitly prohibited by handoff while parallel work runs. |
| Browser walkthrough | skipped | No authenticated browser walkthrough performed; immediate arrival and popstate remain for independent review. |

## Failed or skipped
The earlier F3 parity and parallel import failures are preserved in the table above; the follow-up full suite and typecheck pass. Initial targeted Vitest failed with `spawn EPERM`; `--configLoader runner` also failed with `ReferenceError: require is not defined`; the native config loader with thread pool succeeds. A Python test-edit command was initially run from the wrong directory and returned `FileNotFoundError`; corrected and rerun. Migration application, SQL and advisor checks, browser walkthrough, production build, and independent review remain skipped as recorded above.

## Questions for the owner
- None. The Manager accepted the documented unsupported named-entity limitation without adding a dependency.

## Review
**Reviewer:** Pending independent reviewer; Builder did not review its own code.

## Next
Manager should arrange independent review and the browser/SQL verification, then decide whether to promote. No migration was applied and no database was changed.

## Fix round 2

- **Finding 1 ? pending counter:** Root cause: the counter had no normalized-query identity and retained the preceding scan's values after cleanup. `chapter-reader.tsx` now associates counts with the scanned query, resets ownership on input and history changes, exposes zero counts for a different query and blocks keyboard navigation while the visible total is zero. Scanning still uses the shared debounce; effect dependencies use the normalized query. `debounce.test.ts` exercises the pending interval and returning to the earlier query before the replacement scan.
- **Finding 2 ? image alt:** Root cause: image tokens have child tokens, so generic recursion decoded their alt text before the image exception. `narrative.ts` now returns image token text before recursion, matching the renderer's escaped literal alt text. `text.test.ts` checks rendered text and literal count parity for alt text containing named and numeric references.
- **Finding 3 ? name case:** Root cause: case-insensitive matching decoded unsupported case variants as though they were valid named references. The decoder now recognizes the approved lowercase names and HTML's confirmed `AMP`, `LT`, `GT`, and `QUOT` aliases exactly, with numeric hexadecimal matching independently case-insensitive. The parity fixture checks uppercase aliases, literal `Amp`, `Nbsp`, `APOS` and `NBSP`, and uppercase hex syntax. Other named references remain subject to the previously documented limitation.

Checks after the final edit:

| Check | Result | Output |
|---|---|---|
| `openspec validate chapter-integrated-search` | pass, exit 0 | `Change 'chapter-integrated-search' is valid` |
| `npm test -- --configLoader native --pool threads` with `OLLAMA_KEEP_ALIVE=5m` | pass, exit 0 | `Test Files 113 passed (113)`; `Tests 1106 passed (1106)`; `Duration 3.06s`. |
| `npm run typecheck` | pass, exit 0 | `tsc --noEmit`; no diagnostics. |
| Scoped ESLint, prior file list plus gateway test | pass, exit 0 | No diagnostics. |

No migration, database command, import-file edit, production build, or authenticated browser walkthrough was performed in round 2. The Manager reports the migration was applied locally and its SQL regression, RLS coverage and advisors passed; Builder did not independently run those checks. Independent re-review remains pending. No owner questions.
