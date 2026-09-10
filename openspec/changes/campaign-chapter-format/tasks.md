## 1. Story Chapter-Format Setting

- [x] 1.1 Add the `standard` / `campaign` chapter-format input and safe `turn_config` accessors, preserving `standard` as the default for malformed or absent values
- [x] 1.2 Add owner/GM story-settings controls and creation-form support for chapter format, with authorization tests proving players and spectators cannot change it

## 2. Campaign Narrator Prompt and Context

- [x] 2.1 Extend the shared narrator-prompt tail with the campaign player-choice, Reality Check, per-PC section, STATUS, Options, and length requirements while leaving standard prompts unchanged
- [x] 2.2 Resolve participating characters and the first character resource label from turn context, and pass both with chapter format to every turn-mode prompt
- [x] 2.3 Render character/action pairs in a Player Choices This Turn context section, including the empty-submission case
- [x] 2.4 Add focused prompt, turn-context, and context-assembly tests for campaign structure, Gatekeeper framing, cross-mode parity, resource fallback, and standard-format compatibility

## 3. Campaign Import Enrichment

- [x] 3.1 Add deterministic helpers that assemble campaign rule files into canon-bible content and declared validation rules, with unit tests
- [x] 3.2 Pass canon-bible content and validation rules through `createUniverse`, and ensure the imported story uses `turn_config.chapter_format = campaign`
- [x] 3.3 Update the real import CLI to read universe, house-rule, and progression files best-effort and cover missing-file behavior in tests

## 4. Documentation and Verification

- [x] 4.1 Document the chapter-format prompt tail, story setting, player-choice context, and campaign-import canon/rule enrichment in the architecture docs
- [x] 4.2 Run OpenSpec validation plus the web test suite, typecheck, production build, and docs build; fix any regressions attributable to this change
- [x] 4.3 Perform or document the local NarutoLarp re-import and replay checks for populated canon variants/rules, campaign `turn_config`, and a chapter-47 narrator prompt containing the required structure
