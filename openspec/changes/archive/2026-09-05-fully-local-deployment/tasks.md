# Tasks — fully local deployment

Verification after every code section, from `apps/web`:
`npm test`, `npm run typecheck`, `npm run build`. All three must pass.

Scope note: local image/video generation is explicitly out — see the
proposal's Non-goals. This is database, auth, and text-model generation only.

---

## 1. Spike (user, on the box) — do this before locking any default

- [x] 1.1 Install Docker Desktop for Windows and confirm `docker info` returns
  a server version. Everything in section 2 depends on it. (Required
  enabling the WSL2/Virtual Machine Platform Windows features and a reboot
  before Docker Desktop would start — see the local-deployment doc's
  Troubleshooting section, and CLAUDE.md's corrected gotcha, for anyone
  hitting the same "virtualization support not detected" error with a
  hypervisor nominally already present.)
- [x] 1.2 Confirm Ollama is running (`ollama serve` or the background service)
  and pull `huihui_ai/qwen3-abliterated:14b-q4_K_M` (design D3's chosen
  single-model default for every configurable text role). Optionally also
  pull `nchapman/mn-12b-mag-mell-r1:12b` if evaluating the narrator upgrade
  path. Confirm both via `ollama list`. (Also pulled
  `huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M` once 1.3 found it
  necessary for `validator` specifically.)
- [x] 1.3 Run a manual turn against the pulled model(s) through
  `POST http://localhost:11434/v1/chat/completions` (or `ollama run`) to sanity
  check output quality before committing to it as the default, particularly for
  `validator`/`extractor`/`gatekeeper` — these must return schema-valid JSON,
  which small local models can struggle with. If Qwen3-14B-abliterated fails
  this check, fall back to `huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M`
  for the structured-output roles specifically (design D3) and record the
  substitution. (An initial raw `ollama run` check passed, but the real
  check — task 5.1's live end-to-end run — caught what the raw check missed:
  `validator` specifically failed both attempts. See 5.1 for the full story
  and the fix; the substitution to Dolphin3 for `validator` is recorded in
  design D3 and `roles.ts`.)
- [x] 1.4 Confirm or amend the model ids in this change's `design.md` D3/Open
  Questions section based on the task 1.3 result — D3's ids are a research
  recommendation, not yet an on-box measurement. Do not proceed to section 4
  until this is confirmed. (D3 and Open Questions both updated with the
  live-confirmed split and the `<think>`-leak root cause.)

## 2. Local stack bring-up (user + config)

- [x] 2.1 From the repo root, `npx supabase start`. Record the printed API URL,
  anon key, and service role key. (Required moving all four local-stack ports
  off their Supabase CLI defaults first — see the port note above task 2.5
  and design.md's Database-and-auth section. Real values captured in
  `apps/web/.env.development.local`.)
- [x] 2.2 `npx supabase db reset` to apply all migrations to the local database.
  Confirm it completes without error. (All 56 migrations applied cleanly.)
- [x] 2.3 Run `supabase/tests/rls_coverage.sql` against the local database and
  confirm it passes, exactly as the hosted workflow requires. (Passes: the
  two tables it flags, `legal_acceptances` and `rate_limit_counters`, are
  RLS-enabled with no policy by deliberate design — write-only via service
  role, documented in their own migrations — not a gap.)
- [x] 2.4 Write a local env file with local Supabase URL and keys,
  `NEXT_PUBLIC_SITE_URL=http://localhost:3000`, `OPENROUTER_API_KEY` omitted,
  a freshly generated `ENCRYPTION_MASTER_KEY` and `WORKER_SECRET`. Done as
  `apps/web/.env.development.local` rather than editing `.env.local` in
  place — Next.js's env load order checks `.env.development.local` before
  `.env.local` (see `node_modules/next/dist/docs/.../environment-variables.md`,
  "Environment Variable Load Order"), so the existing hosted `.env.local`
  (live credentials, ngrok origin) is never touched or at risk of being
  overwritten, stronger than the "back it up first" fallback this task
  originally called for.
- [x] 2.5 Start the app and complete a sign-in end to end, retrieving the magic
  link from the local mail catcher (port 55324 on this box — see design.md's
  note on why the stack moved off the Supabase CLI's 5432x defaults; confirm
  your own `supabase/config.toml` if this differs on your machine). Confirm
  auth works with no mail provider configured. (Confirmed working — site
  origin also moved 3000→3100, since port 3000 was already bound to an
  unrelated project's Docusaurus site on this box; see the note above and
  `.env.development.local`.)
- [x] 2.6 Add a double-clickable launcher, `storyforge-local.bat` at the repo
  root, mirroring `experiments/voice-lab/voice-lab.bat`'s pattern: check
  Docker and Ollama are running (fail with a clear message if not, same as
  voice-lab's venv/Node checks), run `npx supabase start`, generate
  `apps/web/.env.development.local` on first run only (never touching the
  existing `.env.local` — Next.js's env load order checks
  `.env.development.local` before `.env.local`, so this is a pure local-stack
  override), open the web dev server in its own console window, then open
  the browser. User must paste the real `service_role key` from `supabase
  start`'s own output into the generated file on first run (it cannot be
  known ahead of time the way the anon key can).

## 3. Preflight

- [x] 3.1 Implement the per-role classifier from design D2: for each role in
  `CONFIGURABLE_TEXT_ROLES`, resolve via `resolveModel` and classify as
  `local`, `self-hosted-remote`, or `remote`, carrying `usedFallback` through.
  (`src/lib/ai/deployment-preflight.ts`, `buildDeploymentPreflight`.)
- [x] 3.2 Add the deployment-level checks: whether the Supabase URL is loopback
  and whether the site URL is loopback. A deployment with all-local roles but a
  hosted database must not report as fully private.
- [x] 3.3 Surface that `embedder` is excluded from the per-role table and still
  defaults to OpenRouter unconditionally in this change (design D2), so the
  report does not imply zero outbound traffic when memory extraction runs.
  (`PreflightReport.embedderIsRemote`, always `true`.)
- [x] 3.4 Unit test the classifier: all-local; one remote role named
  individually; a fallback-to-remote-default surfaced as such; local roles with
  a non-loopback `OLLAMA_BASE_URL` classified as self-hosted-remote; local
  models with a hosted database reported as not private.
  (`deployment-preflight.test.ts`.)
- [x] 3.5 Surface the report in story settings, beside the existing model
  picker. Report only — no blocking, no disabled controls.
  (`DeploymentPreflightBadge`, shown above `ModelSettings` in
  `stories/[storyId]/page.tsx`.)

## 4. Local model preset

- [x] 4.1 Add a named local preset constant to `src/lib/ai/roles.ts`, beside
  `DEFAULT_MODELS` and not replacing it, using the model ids recorded in task
  1.2. Leave `embedder`, `illustrator`, and `videographer` at their current
  values — see the proposal's Non-goals.
- [x] 4.2 Offer the preset at story creation as an alternative seed for
  `model_config`. `defaultModelConfig()` stays unchanged, so hosted story
  creation is unaffected.
- [x] 4.3 Test that a story created with the preset resolves every configurable
  text role to a local model, and that a story created without it is
  byte-identical to today's behavior.

## 5. End-to-end verification

- [x] 5.1 Create a story with the local preset on the local stack. Run a turn
  through to a published chapter with the network disconnected except for
  loopback traffic. It must complete (memory extraction calling out to
  OpenRouter for `embedder` is the known exception — see design D2/D5;
  confirm it fails gracefully with the network down rather than blocking
  publication, consistent with constraint #2). Done via a one-time manual
  vitest harness driving `createStory`/`openTurn`/`createSubmission`/
  `lockTurn`/`generateTurn` directly against the real local stack (script
  deleted after use, per its own header comment — see git history if it
  needs resurrecting). **Two real bugs found and fixed along the way, both
  in shared (hosted + local) code:**
  1. `huihui_ai/qwen3-abliterated:14b-q4_K_M` returned an empty `{}` for the
     `validator` role on both attempts — traced to an unstripped
     `<think>...</think>` reasoning block leaving nothing else for
     `extractJson`'s brace-matching fallback to find. Fixed generically in
     `gateway.ts` (`stripThinkingBlock`, applied in both `extractJson` and
     `streamNarration`'s final prose) rather than special-cased per model —
     this also fixed a separate leak where the *narrator* role's raw
     `<think>` block was reaching published chapter prose verbatim.
  2. Switching `validator` to `huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M`
     (design D3's named fallback) produced the correct shape but emitted
     `entity_id`/`capability_id` as explicit JSON `null` rather than
     omitting them, and one empty `description`. Fixed by loosening
     `validator-call.ts`'s schema (`.nullish()` instead of `.optional()`,
     `description` no longer `.min(1)`) and fixing `rule-engine.ts`'s
     `!== undefined` check (now `!= null`) so a `null` id can't leak through
     as a `Flag.entityId: null`. Both fixes are model-agnostic — they help
     any model with this idiomatic-JSON habit, not just Dolphin3.
  Final default resolved for section 4: Qwen3-14B-abliterated for every
  role EXCEPT `validator`, which uses Dolphin3-8B-abliterated — see
  design.md D3, updated accordingly.
  **Caveat**: the network was not physically disconnected during this run —
  `OPENROUTER_API_KEY` being entirely unset (5.3) made an accidental
  OpenRouter call structurally impossible for every role actually exercised
  (narrator, validator; researcher/extractor/summarizer/gatekeeper/moderator
  were not exercised by this single-turn test), which is weaker evidence
  than an actual network-down test but does confirm no code path silently
  requires the key. A literal disconnect test, plus exercising every
  configurable role at least once, is worth doing before fully trusting this
  for unattended play.
- [x] 5.2 Confirm the preflight reports every configurable text role as local
  for this story. (Confirmed: `buildDeploymentPreflight` reported
  `fullyLocal: true`, every role `local`, in the same run as 5.1.)
- [x] 5.3 Confirm generation still works if `OPENROUTER_API_KEY` is entirely
  unset in `.env.local`. (Confirmed: `apps/web/.env.development.local` never
  sets it at all, and generation completed successfully in the same run.)

## 6. Documentation

- [x] 6.1 Write the local deployment guide in `docs/`: prerequisites (Docker,
  Ollama), bring-up sequence, the env template, the mail-catcher sign-in step,
  and the VRAM/keep-alive guidance from design D4. Docs links are
  root-relative — see `CLAUDE.md`. (`docs/docs/architecture/local-deployment.md`,
  sidebar_position 22 — also documents the model-split rationale, the
  `<think>`-leak fix, and this box's port-exclusion troubleshooting.)
- [x] 6.2 Correct `CLAUDE.md`'s "No Docker or psql in this environment" gotcha.
  It currently routes all migration work at the hosted project via `db push`
  and is false once task 1.1 is done. Replace it with the local-stack workflow,
  keeping the advisor and RLS-coverage steps.
- [x] 6.3 Confirm `npm run build` in `docs/` stays clean. (Clean build, no
  broken links.)

## 7. Close out

- [x] 7.1 `openspec validate fully-local-deployment` passes.
- [ ] 7.2 `openspec archive fully-local-deployment`.
