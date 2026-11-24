# Done note: storyforge-showcase-docs

**By:** Claude Opus 5.5 (Claude Code)  **Date:** 2026-10-06  **Handoff:** `handoffs/2026-10-06-claude-storyforge-showcase-docs.md`

## Result
Done. The Showcase page is live locally as the first sidebar item, the docs build is clean, and nothing is committed (branch `docs/interview-showcase`).

## 5-line summary for Samuel (read before the interview)
1. Open http://localhost:3005/showcase. "Showcase" is the first item in the sidebar. Start with "In plain English" for Alicia.
2. The story for Vini is the gateway. Every AI call checks the budget, uses a strict Zod schema, always sets max_tokens, retries once with the error fed back, logs usage even on failure, and never falls back from local to cloud (`gateway.ts`, `callStructured` line 487).
3. Data safety: Postgres RLS through `story_members`, AES-256-GCM keys, nonce fences around user text, append-only `entity_history`, $25/$50 caps.
4. The bug story: one queue row per run plus a daily cron meant state lagged by days. The fix is `drainQueue` (25 jobs or 45 s) plus a 15-minute GitHub Actions scheduler.
5. HIPAA mapping, phrased as "how I'd apply it": RLS gives per-client isolation, the gateway allows only BAA-covered or local models, logs serve as the audit trail, and workers poll Tebra. Don't say StoryForge is HIPAA compliant.

## What was done
- New page `docs/docs/showcase.md` with all nine sections in the order the handoff gave.
- `docs/sidebars.ts`: put `showcase` first (the sidebar is an explicit list, so position comes from here; `sidebar_position: 1` is also set).
- `docs/docusaurus.config.ts`: turned on Mermaid (`markdown.mermaid: true`, `themes: ['@docusaurus/theme-mermaid']`).
- `docs/package.json` and `package-lock.json`: added `@docusaurus/theme-mermaid@3.10.2`, matching the core version. This is a docs-only dependency that the diagram needs.
- `docs/docs/intro.md`: added a "Start here" link to `/showcase`, changed "Next.js 15" to 16, and replaced the stale "Phase 1 is ready to implement" status.
- `docs/docs/reference/model-roles.md`: added the missing `character_designer` and `world_builder` to the list of configurable roles (they are in `CONFIGURABLE_TEXT_ROLES` in `roles.ts`).

## Checks
| Check | Result | Evidence |
|---|---|---|
| `npm run build` with no broken links | pass | `[SUCCESS] Generated static files in "build".` Exit 0, and no broken-link warnings. |
| `npm start` serves; Showcase first | pass | Dev server on port 3005 (3000 and 3001 were busy). `/showcase` 200, `/` 200. The built sidebar's first `menu__link` is `href=/showcase`. |
| Every named file and function exists | pass | List below, each checked with grep. |
| `sk-`, `KEY=`, `password` scan | pass | Matches are only placeholders in `local-deployment.md` (`<ANON_KEY from supabase start>` and similar), the words "turn-modes" and "risk-bearing", and prose about passwords. No secrets. |
| No unexplained acronyms in plain-English section | pass | That section uses no acronyms. |

### Files and functions named on the page (all verified)
- `apps/web/src/lib/ai/gateway.ts`: `callStructured` L487, budget check L493, `resolveModel` L495, `z.toJSONSchema` L497, `postChatCompletionOnce` L303, `max_tokens` L348, `strict: true` L355, `resolveEndpoint` L273, `postChatCompletion` L396, `MAX_STRUCTURED_ATTEMPTS` L129, usage on provider error L539, usage on parse failure L566, `StructuredOutputError` throw L587, `STRUCTURED_MAX_TOKENS`, `streamNarration`
- `apps/web/src/lib/ai/budget.ts`: `checkBudget`, `SpendCapExceededError`, `DEFAULT_STORY_CAP_USD` (25), `DEFAULT_USER_CAP_USD` (50)
- `apps/web/src/lib/ai/spend.ts`: `createBudgetGuard`
- `apps/web/src/lib/ai/roles.ts`: `MODEL_ROLES`, `DEFAULT_MODELS`, `modelConfigSchema`
- `apps/web/src/lib/ai/untrusted.ts`: `fenceUntrusted`, `UNTRUSTED_CONTENT_PREAMBLE`
- `apps/web/src/lib/ai/api-key.ts`: `saveUserApiKey`, `resolveStoryApiKey`
- `apps/web/src/lib/ai/usage.ts`: writes `usage_log`
- `apps/web/src/lib/crypto.ts`: `encryptSecret`, `decryptSecret`, `aes-256-gcm`, 12-byte IV
- `apps/web/src/lib/moderation/moderate.ts`: `moderateTurnSubmissions`
- `apps/web/src/lib/worker/drain.ts`: `drainQueue`, `DEFAULT_MAX_JOBS` (25), `DEFAULT_MAX_MS` (45_000)
- `apps/web/src/app/api/worker/{extract,memory,deadlines}/route.ts`
- `.github/workflows/workers.yml` (`*/15 * * * *`), `apps/web/vercel.json` (3 daily crons)
- `supabase/migrations/20260812000001_stories_and_members.sql` (`is_story_member`), `20260819000006_similarity_search.sql` (`match_chapter_summaries`), `20260812000002_entities_and_history.sql` (`entity_history` has select and insert policies only), `20260817000001_universes.sql` (`universe_versions` append-only)
- `supabase/tests/rls_coverage.sql`, `storyforge-local.bat`, `LAUNCH_PLAN.md` (2026-08-29 entry)

## Failed or skipped
- I didn't view the page in a browser, so I haven't seen the Mermaid diagram render. The diagram source is in the built JS bundle and the build passed, but please open the page once before the interview to confirm it draws.
- Line numbers are plain text (for example "line 487") rather than clickable links, because the site has no repository URL configured to link to.

## What I couldn't verify, so the page marks or omits it
- The `videographer` default model is marked "planned" because `roles.ts` itself calls it an unconfirmed placeholder.
- The human-review bullet only claims what the docs support: researched universes are reviewed by a human before publishing, and a chapter that fails validation twice goes to the GM. I did not claim the GM reviews every gatekeeper proposal.
- The "Symptom" paragraph in the bug section comes from `LAUNCH_PLAN.md`'s description, not from a production log.

## Questions for the owner
- The commit is up to you. Nothing is committed, pushed or deployed. The branch is `docs/interview-showcase`.
- The dev server is still running on port 3005. Stop it when you're done, or leave it up for the interview.

## Review
**Reviewer:** pending. The Manager wrote this page, so per the rules a different agent (Codex B) should check it against the code if time allows before 8 PM.

## Next
Optional: a Codex B read-only review of `docs/docs/showcase.md` against the files listed above.
