REVIEW GATE: the owner approves this proposal, and decision D5 (Codex as an option with fallback, not the sole default; which account StoryForge may use) in `handoffs/2026-11-23-done-ui-redesign-voice-lab-revamp-plan.md`, before any implementation handoff is written. The owner should also confirm the subscription terms allow this use. No end-to-end test is possible before the Codex quota resets (2026-11-28 1:09 PM).

## 1. Verify the assumptions first (needs Codex quota; uses subscription usage, owner OK per run)

- [ ] 1.1 Run three headless `codex exec --json` image prompts on the approved account. Record success rate, latency, image size, and whether `--ephemeral` still writes to `generated_images/`.
- [ ] 1.2 Record the exact usage-limit error text, so the bridge can map it to `codex_quota`.
- [ ] 1.3 If 1.1 fails in two or more of the three runs, stop and report back "not feasible"; do not build the bridge.

## 2. Bridge

- [ ] 2.1 `apps/web/scripts/codex-image-bridge.mjs`: loopback bind, bearer token, concurrency 1, timeout, argument-array spawn, read-only sandbox, empty temp working directory, newest PNG by session id, data-URL response, error mapping.
- [ ] 2.2 Unit tests for request validation, error mapping and the image-locating logic (with a fake CLI and a temp folder).
- [ ] 2.3 Launcher and docs: `storyforge-local.bat` starts the bridge when enabled; `docs/docs/architecture/local-deployment.md` gets a Codex section (docs build must stay clean).

## 3. Model routing

- [ ] 3.1 `codex/` prefix in the prefix list and local route table; illustrator-only modality rule; typed refusal for other roles; tests.
- [ ] 3.2 `illustrator_fallback` in the `model_config` schema (Zod, strict); fallback resolved by a table keyed on error class; tests.
- [ ] 3.3 Picker and settings action accept `codex/default` for the illustrator and show "subscription (Codex), local only".

## 4. Usage and preflight

- [ ] 4.1 `usage_log` row per attempt with cost 0; tests for success and failure paths.
- [ ] 4.2 Preflight check and warning text, naming the fallback.

## 5. Verification

- [ ] 5.1 From `apps/web`: `npm test`, `npm run typecheck`, `npm run build`.
- [ ] 5.2 One owner-approved end-to-end image on a scratch story after the quota reset.
