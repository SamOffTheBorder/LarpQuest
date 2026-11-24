## 1. Bridge and launcher

- [x] 1.1 Write `apps/web/scripts/claude-bridge.mjs` per design D2 and D3 (pure request, command and stream-conversion functions exported; server started only when run directly), with unit tests under `apps/web/src/lib/ai/` that use a fake program
- [x] 1.2 Update `storyforge-local.bat` and `storyforge-voice-lab.bat` per design D7
- [x] 1.3 Manager: run the bridge on this PC and make one real non-streaming and one real streaming call through it; record the output

## 2. Application route

- [x] 2.1 `roles.ts`: prefix, parser, formatter, model and effort lists, `claudeSubscriptionModelConfig`, refusal for media roles; tests
- [x] 2.2 `env.ts`, `gateway.ts`, `api-key.ts`: local-route table, bridge endpoint, key not required, 429 mapping, unchanged behaviour for OpenRouter and Ollama; tests
- [x] 2.3 `deployment-preflight.ts` and its badge: bridge health per design D6; tests
- [x] 2.4 Story creation and model settings: preset and per-role and per-tier choices with effort per design D5; tests
- [x] 2.5 Docs: local deployment page and model roles page

## 3. Verification

- [x] 3.1 Web `npm test`, `npm run typecheck`, `npm run build`; docs build (Manager, 2026-11-23: typecheck exit 0 at 1:27 AM; app build exit 0 at about 1:28 AM; docs build exit 0 at 1:09 AM; `npm test` at 1:29 AM: 184 files, 2330 pass, 2 fail, both in `src/lib/import/` tests of the unrelated, unfinished `campaign-import-config` change; every test of this change passes, and the suite was fully green at 1:09 AM with 182 files / 2305 tests before that work landed)
- [x] 3.2 Independent review of 1.x and 2.x by a different model than each author
- [x] 3.3 Manager: one real turn on a local story with every text role on the subscription route; record calls, usage rows and timings
- [x] 2.6 `turns.ts`: skip memory retrieval when the embedder needs an OpenRouter key and none is configured; tests; note in the local deployment page
