# Handoff: review reference images round 6

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-25.

## Read

- Last review: `handoffs/2026-11-25-done-reference-images-fixes-5-review.md`.
- Fix brief: `handoffs/2026-11-25-builder-reference-images-fixes-6.md`.
- Done note: `handoffs/2026-11-25-done-reference-images-fixes-6.md`.
- Probes: `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r5rev2\` and earlier probes in the scratchpad root.

## Files

`apps/web/scripts/import-reference-images.mjs` (CRLF) and `apps/web/src/lib/engine/import-reference-images.test.ts`.

## Standard

No image whose preceding text mentions a Secret-section word may be imported; fail closed; nothing new over-skipped. `display:none`, `footnoteAbove` and `[[`/`](` performance on 100 KB notes are known and accepted.

## Questions

1. Are review-5 findings 1-3 fixed in the real file (not just the sketch)?
2. The unknown-entity wildcard uses the literal `qzq`; prose containing "qzq" is treated as a wildcard. Any leak or meaningful over-skip from that, or from the "two wildcards in a row never count" rule?
3. New leaks or over-skips? Try fresh layouts.
4. Do the exports used by `src/lib/import/vault-universe.ts` still behave the same?

## Rules

No build, database, git, real model or agy calls. Never open `HunterXHunterLarp/` or read any Secret section. Vitest in PowerShell.

## Return

`handoffs/2026-11-25-done-reference-images-fixes-6-review.md`: ranked findings with file and line, fix-now or owner-decision, APPROVE or REQUEST CHANGES.
