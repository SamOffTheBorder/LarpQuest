# Handoff: StoryForge interview showcase page in Docusaurus

**From:** Manager (Claude Opus, prep session)  **To:** Claude (fresh chat, docs specialist)  **Date:** 2026-10-06
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** storyforge-showcase-docs

## Goal
Tonight at 8:00 PM CT, Samuel interviews for a developer role at Avika, a medical billing company. He will screen-share this Docusaurus site (`docs/`). Add one new **Showcase** page and make sure the pages it links to are accurate and easy to read. It is for two people:
- **Vini, head of IT, a software developer.** He leads the interview, so the technical depth matters most.
- **Alicia, the owner, who isn't technical.** She needs a short plain-English layer.

Done means: the site runs locally, the Showcase page is first in the sidebar, and every claim on it matches the code.

## Context: why this project matters to Avika
Avika wants three things:
- Tebra SOAP API polling feeding client reports
- claim follow-up tracking
- HIPAA-compliant AI

StoryForge shows the matching skills:
- a single AI gateway with budgets, strict schemas, validation and usage logging
- per-user data isolation through Postgres RLS
- encrypted API keys
- background workers that drain job queues
- append-only history and audit trails
- human review steps

The page should make those parallels easy to see, without overclaiming.

## Read first
0. `CLAUDE.md` at the project root, especially "Gotchas":
   - Docs are served at the site root, so links look like `/showcase`.
   - MDX treats `{...}` as code, so escape braces in prose.
   - `onBrokenLinks: 'throw'` fails the build on any bad link.
   - Both `docs` and `apps/web` default to port 3000.
   
   Keep `intro` as the landing page and add a prominent link from it to `/showcase`.
1. `docs/docusaurus.config.*`, `docs/sidebars.*`, `docs/docs/intro.md`, then skim `docs/docs/architecture/`, `docs/docs/reference/`, `docs/docs/phases/`
2. `apps/web/lib/ai/gateway.ts` (`resolveEndpoint`, `postChatCompletionOnce`, `callStructured`)
3. `roles.ts`, `budget.ts`, `api-key.ts`, `untrusted.ts` (next to the gateway)
4. `supabase/migrations/` (RLS through `story_members`; `match_chapter_summaries` pgvector)
5. `apps/web/vercel.json`, `.github/workflows/workers.yml`, the worker `drain.ts`
6. `LAUNCH_PLAN.md` (the 2026-08-29 cron and worker bug)
7. `storyforge-local.bat` (local Docker / Supabase / Ollama startup)

Paths are approximate. Find the real ones with search, and don't invent any.

## Scope
**Do:**
- Create `docs/docs/showcase.md` and set `sidebar_position: 1`. Sections, in this order:
  1. **In plain English (for a business owner):** 4–5 sentences. What it is, who uses it, how it keeps data safe and spending under control. No jargon.
  2. **Architecture at a glance:** a Mermaid diagram covering browser → Next.js on Vercel → Supabase Postgres (RLS, pgvector) → AI gateway → OpenRouter, or a local model through Ollama. Add the workers: GitHub Actions every 15 minutes → drain.
  3. **The stack:** a table with each technology and why it was chosen. Use the real versions from `package.json` (Next.js is 16.x, not 15).
  4. **The AI gateway, step by step:** the real flow, with file and function names and line anchors Samuel can open.
     - budget check
     - Zod to JSON schema, strict
     - `max_tokens` always set
     - parse and validate, with one retry that feeds the error back
     - usage logged, even on failure
     - an `ollama/` request never falls back to the cloud
  5. **The AI roles:** a table of role → job → model tier. Don't list specific local model names.
  6. **Data safety:** RLS, AES-256-GCM key storage, nonce fences around user text, append-only canon and history, budgets ($25 per story, $50 per user), moderation.
  7. **A real bug I fixed:** the Hobby-plan daily cron meant 1 job per run. Fixed with `drain.ts` (25 jobs or 45 seconds) plus a 15-minute GitHub Actions scheduler. Give the root cause, then the fix.
  8. **How this maps to a HIPAA-aware billing system:**
     - RLS → each client sees only their own data
     - gateway → only BAA-covered or local models, minimum-necessary fields, schema-checked output, human approval
     - usage log → audit trail
     - workers → Tebra polling

     Phrase these as "how I'd apply this", not as claims that StoryForge is HIPAA compliant.
  9. **Where to look in the code:** a table of the files to open on screen.
- Fix any errors you find on pages the Showcase links to. Make small, accurate edits only.
- Run the site and the build (see the checks below).

**Do not touch:** application code, migrations, `.env*` files, Vercel or Supabase settings, or anything under `experiments/` (Voice Lab is gitignored). You may mention Voice Lab in one line as a local experiment.

**Work in:** the local working tree on a new git branch, `docs/interview-showcase`. Don't push, deploy or merge. Samuel approves that.

## Hard rules
- No secrets, keys, `.env` contents or real user data anywhere on the page. It will be screen-shared.
- Don't name the specific local or uncensored models; say "a local model through Ollama".
- No unverified claims. If you can't confirm something in code, leave it out or mark it "planned".
- Write plainly: short sentences, one idea per sentence, no hype words.

## Acceptance checks
- [ ] `cd docs && npm run build` succeeds with no broken links. Paste the output tail in the done note.
- [ ] `npm start` serves the site and Showcase is the first sidebar item.
- [ ] Every file or function named on the page exists. List each one with its path in the done note.
- [ ] Searching the docs for `sk-`, `KEY=` and `password` turns up no secrets.
- [ ] The plain-English section has no unexplained acronyms.

## Return format
Write `handoffs/2026-10-06-done-storyforge-showcase-docs.md` (template: `~/.agents/templates/done-note.md`) covering:
- what changed and the files changed
- the build output
- anything you couldn't verify
- a 5-line summary Samuel can read just before the interview

## If blocked
Stop and write the question in the done note. Don't guess.

## Gate
None for local edits. Pushing or deploying needs Samuel's approval.
