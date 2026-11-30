# Done: agy reference-image fixes F2 and F3 (2026-11-25)

Handoff: 2026-11-25-builder-agy-refs-fixes.md. Builder: Claude Sonnet.

## Changed
- `apps/web/scripts/agy-image-bridge.mjs`: `runJob` hashes (SHA-256) every reference's bytes. `collectImage` and `collectFromBrain` take an optional `referenceHashes` set and skip any byte-identical candidate. The brain walk now collects all candidates, sorts newest first and returns the first non-reference one. If only reference copies exist, the old "Antigravity did not save an image." path applies.
- `agy-image-bridge.d.mts`: optional `referenceHashes` parameter on both functions.
- `src/lib/ai/agy-image-bridge.test.ts`: two new tests (newer brain copy of a reference loses to the real result; only a reference copy gives the no-image error). The "no reference images" test now asserts literal arguments and the literal settings string, with no call to `buildArguments`. In the existing "safe names" test the fake agent's `scene.png` now differs from the reference, since an identical file is now correctly skipped.

## Mutation checks
- Removing the two hash-skip lines: both new F2 tests fail (21 passed, 2 failed). Restored.
- Removing `'mcp(*)'` from DENY_RULES: the literal no-images test fails (and the lockdown test). Restored.

## Checks (apps/web)
- `npm run typecheck`: exit 0 (an earlier run flagged `args[1]` possibly undefined in my test; fixed with `!`).
- `npm test`: Test Files 234 passed; Tests 3052 passed | 1 skipped (3053).

## Not done / notes
read_file policy untouched (owner decision). No git, no builds, no agy runs.
