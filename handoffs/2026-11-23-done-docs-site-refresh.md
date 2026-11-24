# Done: docs site refresh (2026-11-23)

## Pages changed
- `docs/docs/architecture/campaign-import.md`: added path selection (settings file vs original) and a settings-file section (audience split, heading entities, sheets, played chapters, dry run and `--manifest-json`, write command with `--model-preset claude`). Marked built and mock-tested only, under privacy review. Example campaign is made up (Lanternfall). Sources: `apps/web/src/lib/import/campaign-import-config.ts`, `campaign-audience.ts`, `character-sheet-sections.ts`, `dry-run-report.ts`, `campaign-cli.ts`; `apps/web/scripts/run-import.ts`, `dry-run-import.ts`; done notes 5b and 6.
- `docs/docs/architecture/local-deployment.md`: launcher now described as three windows (bridge, Inngest, web on port 3100); added "Launching with Voice Lab"; added bridge address and preflight badge health. Sources: `storyforge-local.bat`, `storyforge-voice-lab.bat`, `experiments/voice-lab/voice-lab.bat`, `apps/web/src/lib/ai/deployment-preflight.ts`, `deployment-preflight-badge.tsx`, `stories/[storyId]/voice-lab/workspace.tsx`, `api/stories/[storyId]/voice-lab/snapshot/route.ts`.
- `docs/docs/showcase.md`: corrected the Voice Lab line (app untracked, integration tracked); updated the launcher table row and added the voice-lab launcher row. Sources: `.gitignore`, `lib/voice-lab-render.ts`, the voice-lab page.
- Not changed: `intro.md`, `phases/*`, `reference/model-roles.md` (no false sentences found; model-roles already complete).

## Build output
`npm run build` from `docs/`: exit 0, "[SUCCESS] Generated static files in "build"."
Grep for `GM-private|threads/`: one hit, pre-existing (`architecture/story-creation.md:97`), not mine.

## Not confirmed from code
- Private canon being GM-only readable: taken from the design notes and the audience split; RLS not re-checked.
- "Error output is sanitised": from the summary of `campaign-cli`/run-import review, not traced line by line.
- Whether the configured path works on a real database (not run yet).
- KittenTTS: not mentioned; notes only say it was read, with no integration.
- The sentence in showcase line 36 area was left unchanged.
