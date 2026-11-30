# Review: two one-off seeding scripts (Opus Reviewer)

Goal: review `apps/web/scripts/copy-sheet-fields.ts` and `apps/web/scripts/copy-story-cast.ts` before they are run once against the LOCAL Base World story. The Manager wrote them; you are a different model.

Read only: those two files; `apps/web/src/lib/engine/entities.ts` (`updateEntityField`, `createEntity`, `getEntity`); `apps/web/scripts/create-universe-story.ts` (style). Do NOT read `.env*`, `HunterXHunterLarp/`, `NarutoLarp/`, vaults, or any "## Secret" text. No builds, DB, git, network or model calls; no restarts. Do not edit the scripts; report findings.

Questions:
1. Correctness: does each script do what its header says? Any path that writes to the wrong story, copies `controlled_by`/`table_secret`, double-writes on rerun, or breaks entity_history (one row per write; append-only)?
2. Rerun safety: copy-sheet-fields writes only fields that differ; copy-story-cast skips existing names. Confirm.
3. Does either log secrets or full sheet text? (Names/lengths only is intended.)
4. CLAUDE.md rules: no genre/universe conditionals; typecheck-clean TypeScript strict (e.g. `data[0].id` typing, `row.data` cast).
5. Failure behaviour on a mid-run error (partial progress is acceptable if rerunnable).

Return: verdict APPROVE or REQUEST CHANGES, ranked findings with file:line, fix-now vs owner-decision.
Done note at c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest\handoffs\2026-11-26-done-base-world-seed-scripts-review.md
