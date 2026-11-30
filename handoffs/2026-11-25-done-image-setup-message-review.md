# Review: chapter image setup message (2026-11-25)

Reviewer: Claude Opus (author was Claude Sonnet). Judged against `handoffs/2026-11-25-builder-image-setup-message.md`, root `CLAUDE.md` rules 1-8 and `apps/web/AGENTS.md`.

## Verdict: APPROVE

All three in-scope items are delivered. Nothing leaks into stored errors. The model/cost line reaches owner/GM views only. Nothing out of scope changed. The findings below are small follow-ups and do not block merging.

## Answers to the review questions

1. **Leakage and actionability.** No leaks. `imageFailureMessage` (media-gateway.ts:59-69) builds messages from the numeric status only. The bridge-unreachable message is a constant (line 71), and the raw fetch error is kept only as `cause`, which is never stored. `runChapterImage` stores only `cause.message` (chapter-illustration.ts:247-251). The OpenRouter 401/402/403 message and the bridge-unreachable message both tell the GM what to do. The bridge 401/403 message ("Check the bridge token.") is the least clear of them: see finding 3.
2. **Owner/GM only.** Yes, through every path. `ChapterCard` and `ChapterImages` are server components (no `'use client'`), so their props are never serialized to the client. The note is gated three times: the page passes it only when `isGM` (page.tsx:170, chapters/page.tsx:106), `ChapterCard` passes it on only when `isGM` (chapter-card.tsx:121), and `ChapterImages` renders the line only on GM branches. `IllustrationSwitch` is a client component, so the note is serialized to it, but it renders only on the settings page, which is gated by `requireRole(['owner','gm'])`. No other render sites exist (grep).
3. **Cost tag.** Correct. `illustratorNote` calls `modelCostKind(previewModel('illustrator', config).model)`. With an unset or null config it resolves to the paid default `google/gemini-2.5-flash-image`, giving the tag "paid (OpenRouter)" and the link. A cost of `unknown` is treated as paid (link shown, never called free), which follows the helper's "never shown as free" rule. Minor gaps are in findings 4 and 5.
4. **Settings link target.** It exists: `<details id="models" open ...>` at settings/page.tsx:70. That section holds `ModelSettings`, which includes the illustrator chooser (model-settings.tsx:198-207).
5. **Out-of-scope changes.** None found. The illustrator default is unchanged: `roles.ts` was last modified 2026-11-24 18:31, before this work, and its diff does not touch `illustrator`. There is no automatic model switching, no new dependency, no migration, and no change to `canSeeErrors` or to who can see failed rows. `viaBridge` branches on a route prefix, not on genre, universe or media type, so rule 1 holds (see finding 6 for a style note).
6. **Tests.** The gateway tests mostly cover what they claim. They would fail if a 401/402/403 status lost the new text, if the provider body or key appeared in the message, if a bridge fetch failure lost its own message, or if a bridge 403 mentioned OpenRouter. The gap is that the owner/GM gating itself has no test (finding 2).

## Findings (ranked)

1. **owner-decision**: media-gateway.ts:65. OpenRouter also returns **403** when a moderated model flags the input, not only for key or credit problems. The new text would then tell the GM to add credit or switch to Antigravity, which is misleading. The handoff asked for 401/402/403, so this is the owner's call. One option is to keep 401/402 on the credit/key text and give 403 something like "OpenRouter refused the request (403): key not allowed for this model, or the prompt was flagged."
2. **fix-now (small)**: image-model-line.test.ts:28. The "non owner/GM" test only renders `ImageModelLine` with `note: undefined`, so it cannot fail if the gating breaks. Removing `isGM ?` at chapter-card.tsx:121 or page.tsx:170 would still pass every test. Add one test that renders `ChapterImages` with a note and `isGM: false` (or `ChapterCard` with `isGM: false`) and asserts the model name and the `href` are absent.
3. **fix-now (small)**: media-gateway.ts:62. "Check the bridge token." does not say where the token lives. Suggest naming where to fix it, for example that the app's bridge token setting (`AGY_IMAGE_BRIDGE_TOKEN`) must match the bridge's token. That is an env var name, not a value, so nothing leaks.
4. **owner-decision / low**: illustrator-note.ts:13-14. `previewModel` returns `refused`/`message`, but the note ignores them. If the illustrator is set to a model that is not allowed for the role, the line shows a normal model and cost tag while generation throws `ExperimentalModelRoleError`. Showing `message` when `refused` would close this gap. It is outside the strict scope.
5. **low**: illustrator-note.ts:14. `modelCostKind` is called without `freeModelIds`. An OpenRouter image model that is free only by the live catalog, with no `:free` suffix, would show as paid. The settings page already loads `freeModels`. Also, the free-model text omits that a free OpenRouter route still needs a key. Cosmetic.
6. **low (style, not a rule-1 violation)**: media-gateway.ts:157 and 173. `viaBridge` re-derives the route from `AGY_PREFIX` outside the `IMAGE_ROUTES` dispatch table. A cleaner shape would put `failureMessage` and `unreachableMessage` on each route entry, with the OpenRouter route as the fallback entry, so a future image route does not add another prefix check.
7. **low**: media-gateway.ts:173. Any fetch throw on the bridge route maps to "not reachable. Start it". That includes an unset `AGY_IMAGE_BRIDGE_URL`, which produces a URL beginning `undefined/...`. The message is still harmless and points the GM in a useful direction. There is also no new assertion that a `usage_log` row is written on the bridge-unreachable path. The code path does record one, because the throw happens inside the outer try.

## Checks run (from apps/web)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

typecheck exit 0
```

`npx vitest run src/lib/ai/media-gateway.test.ts "src/app/stories/[storyId]/image-model-line.test.ts"`:
```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  2 passed (2)
      Tests  31 passed (31)
   Duration  304ms

vitest exit 0
```

Not run: the full suite (another agent is editing `private-content-check/`), build, database commands, model calls. No `.env` file was read. No source edits were made.
