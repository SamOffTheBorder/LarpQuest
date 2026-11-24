# Review: UI redesign pages fix round

Reviewer: Claude Opus (read-only, a different model from the builder, Claude Sonnet). Builder done note: `handoffs/2026-11-23-done-ui-redesign-pages-fixes.md`. Original review: `handoffs/2026-11-23-done-ui-redesign-pages-review.md`.

Paths are under `apps/web/src/app/stories/[storyId]/` unless they start with `src/` or `supabase/`.

## Verdict

**APPROVE.**

- **Privacy fix.** It is correct and complete for every app path I could find. A player or spectator gets only shared arcs, with fired beats only and no `revisionNote`. A player gets a null draft. Every action that returns a plan rejects a non-GM before it reads anything. The engine still reads the full plan through the service role.
- **Other fixes.** They meet the brief.
- **Checks.** Both pass.
- **Findings.** None blocks this round. Finding 1 is a small fix-now. Findings 2 and 3 are owner-decisions about leaks that sit deeper than this change.

## Ranked findings

1. **Low, fix-now: a malformed URL hash crashes the Rules and Settings pages.** In `open-details-on-hash.tsx:12`, `decodeURIComponent(window.location.hash.slice(1))` throws `URIError` on a hash such as `#%` or `#%E0%A4`.
   - On mount the call runs inside `useEffect`, so the error reaches the error boundary and the page shows its error screen.
   - On `hashchange` it only causes an uncaught console error.
   - Fix: wrap the decode in try/catch and return early, or fall back to the raw hash.
   - A missing hash returns early (line 13). An unknown id gets `null` from `getElementById` and is ignored (lines 14-15). There is no selector injection, because the code uses `getElementById` and not `querySelector`.

2. **Low, owner-decision: `startsAfter` on a shared arc can name a gm_private arc.**
   - Player-visible location: `world/arc-plan.tsx:531-532`. The value is set by `src/lib/engine/world-authoring.ts:163` and validated at lines 179-199.
   - The validator requires `startsAfter` to name an earlier arc. It does not stop a shared arc from pointing at a private one.
   - `stripPrivateArcDirection` drops the private arc but leaves `startsAfter: "<private arc name>"` on the shared arc. `ArcPlanView` then renders "after: <name>" to players.
   - Today nothing creates such a link: `addPrivateArmedBeat` builds standalone private arcs, so a GM would have to type it in the editor. Even then it exposes only the private arc's name, not its beats.
   - Options:
     - Strip `startsAfter` in `stripPrivateArcDirection` when its target is not shared.
     - Reject the link in the schema refinement.
     - Accept it as GM-authored.

3. **Low, owner-decision, pre-existing defense-in-depth: RLS lets any member select the whole `stories.turn_config`.**
   - `supabase/migrations/20260812000001_stories_and_members.sql:74` defines `stories_select ... using (is_story_member(id))`. That covers every column, including `turn_config.arc_plan` and `arc_plan_draft`.
   - The app never reads `turn_config` through a user-scoped client. Every read of it goes through `createServiceRoleClient()` behind the role checks described below, so this round's fix holds for every path the app serves.
   - A member could still query PostgREST directly with the public anon key and their own session.
   - `supabase/migrations/20260813000001_harden_helper_functions.sql:28` revokes EXECUTE on `is_story_member(uuid)` from `authenticated`. I found no re-grant, so such a direct SELECT may simply error. I could not verify this, because DB commands were out of scope.
   - Recommendation:
     - Have someone with DB access run a direct `select turn_config from stories` as a player.
     - If it returns data, move the arc plan out of the member-readable column, for example into a GM-only table or a column privilege. That belongs in a separate change.

4. **Nit, fix-now with finding 1 or later: a stale comment.** `src/lib/engine/world-authoring.ts:30` still describes `stories.turn_config.arc_plan` as "member-readable". In the app it is now GM-readable in full and player-readable only in the stripped form. Reword the comment so no future reader treats the raw plan as safe to hand to members.

5. **Note only: the picker auto-close depends on markup conventions and has not been tried in a browser.** `entities/entity-creation-picker.tsx:48-69` treats "the first `button[type="submit"]` went disabled and then enabled, with no `.text-destructive` in the region" as success.
   - Both forms in the dialog match that today:
     - `entities/new-entity-form.tsx:35,40`.
     - `entities/entity-fields/new-schema-entity-form.tsx:76,79`.
     - Every other button in `entity-fields/field-renderer.tsx` (lines 315, 339, 386) is `type="button"`.
   - If a form later gains a decorative `text-destructive` element, the dialog would stop closing on success. If a form loses `disabled={pending}`, the guard would also stay set and block resubmits until the dialog is closed.
   - This works as shipped. A follow-up could have the actions return `{status:'success'}` and drop the DOM observer.

## Other fixes, checked

- **Dialog closes only on success.**
  - On success the action returns `initialIdle`. `pending` and the state change commit together, the observer then sees the button enabled with no error, and `closeDialog()` runs (lines 41-46, 59-60). It also resets `selectedType`.
  - On error, `state.status === 'error'` renders `.text-destructive`. The observer sees it, leaves the dialog open with the message showing, and clears the guard so the user can retry (lines 61-65).
  - On a retry that succeeds, the error paragraph is gone in the same commit, so the dialog closes.
- **Double submit blocked.**
  - `onSubmitCapture` on the region calls `preventDefault()` and `stopPropagation()` while a submit is in flight (lines 105-111).
  - The forms also disable the submit button while pending, which per the HTML spec blocks implicit Enter submission. That is a second layer.
  - The guard resets on error, on `closeDialog`, and in `onOpenChange` (lines 74-78).
  - The server actions and form files are unchanged.
- **h2 inside each summary.**
  - `rules/page.tsx:107, 149, 266`.
  - `settings/page.tsx:47, 61, 73, 80`.
  - Each is `<summary><h2 className="inline ...">`. A heading inside `<summary>` is valid HTML, and the h3 rule titles now sit under an h2 again.
- **Hash helper.**
  - Mounted at `rules/page.tsx:84` and `settings/page.tsx:36`.
  - On load and on `hashchange` it opens a closed `<details>` with a matching id, then scrolls to it.
  - The ids `progression`, `hard-rules`, `canon-exceptions`, `play`, `models`, `voice` and `danger-zone` match the TOC anchors.
  - It is safe with no hash or an unknown hash. The malformed-hash case is finding 1.
- **Danger zone title appears once.** It is only the summary h2 at `settings/page.tsx:80`. The Card keeps `CardDescription` only (lines 81-89), and settings no longer uses `CardTitle`. The section is still inside `{owner && ...}`.
- **`mergeTypeOptions`.**
  - Defined at `entities/entity-filter.ts:36-43`. It puts the schema options first with their labels, then the remaining distinct data types, sorted and labelled by value. With no schema, it returns the distinct data types.
  - There are no hardcoded types in it. It is used at `entities/page.tsx:55`.
  - Tests: `entities/entity-filter.test.ts:25-43` covers the merge, de-duplication, order, and the no-schema case.

## Privacy: beat and arc data paths I checked myself

**Read functions (`src/lib/engine/world-authoring.ts`):**
- `getArcPlan` (222-240): `assertMember`, then a service-role read. It calls `holdsRole(owner, gm)` using the server session's `user.id`, and returns the full plan only to owner/GM; everyone else gets `stripPrivateArcDirection`. The role comes from server-side membership, never from the client.
- `stripPrivateArcDirection` (447-461): keeps shared arcs, filters beats to `fired`, drops `revisionNote`, and omits `beats` when none fired, so no count or ordering of unfired beats survives. Fired beats keep summary, trigger and `locked`, which is acceptable because they have already happened in the story.
- `getArcPlanDraft` (348-366): `assertMember`, then returns null unless the caller holds owner/GM.
- `getArcPlanForEngine` (247-259): returns the full plan with no member check. Its only callers are engine code (`src/lib/engine/beat-check.ts`), so nothing from it reaches a client.

**Writers and actions:**
- `setArcPlan` (266), `clearArcPlanDraft` (370), `draftArcPlan` (587), `reviseArcPlan` (644), and `mutateBeat` (686-713, with `requireRole` at 692) all check roles. `mutateBeat` backs `armBeat` (743), `fireBeat` (760) and `voidBeat` (779). `addPrivateArmedBeat` (798-839, `requireRole` at 804) is also gated. Each calls `requireRole` before reading or returning a plan.
- `buildArcPlannerContext` (506) uses `getArcPlan`, but is reached only from the GM-gated draft and revise paths.
- `world/actions.ts`: every action that returns `{status, plan}` (set, draft, revise, fire, void, dismiss draft) wraps one of the gated functions, so a player gets an error state and no plan. `world/action-state.ts` holds only types and initial states.

**World page and components:**
- `world/page.tsx`
  - Lines 27-33 call `getArcPlan` and `getArcPlanDraft(...).catch(() => null)`.
  - Line 61 renders `ArcPlanView` for every member, with the stripped data.
  - Lines 65-92 are the Author section (`ArmedBeatsPanel`, `ArcPlanEditor` and the draft notice). It is inside `{isGM && ...}`, and its TOC link is gated the same way.
  - A null draft is handled (`arcPlanDraft ?? []` and `arcPlanDraft !== null`).
- `world/arc-plan.tsx`
  - `ArcPlanView` (493-558) renders arc fields and `activeCount` only from what it receives, and renders no beats. `startsAfter` is finding 2.
  - `ArmedBeatsPanel` (592) and `ArcPlanEditor` are rendered only for GMs.

**Engine paths (the full plan feeds the narrator, not the browser):**
- `src/lib/engine/turns.ts`
  - `buildTurnContext` (1317-1430) reads the story with the service role. Its `liveArcs(readArcPlan(...))` includes armed beats whatever the acting user's role.
  - The assembled prompt is not persisted. The turn rows store status, failure reason and partial prose only.
  - The post-publish `runBeatCheck` (921-933) is fire-and-forget. Its result is only logged on error and never returned to a client.
- `src/lib/engine/beat-check.ts`: `runBeatCheck` (136) reads through `getArcPlanForEngine` and arms beats as the owner. Its note goes into `revisionNote` inside `turn_config`. The usage row holds tokens only.
- `src/lib/engine/premise.ts:537`: `addPrivateArmedBeat` runs during owner story creation and returns `{storyId, failedCast}`, with no plan.
- `src/lib/engine/world-advisor*.ts`: no arc or beat references.
- `src/lib/engine/chapter-revision.ts:149`: calls `assembleContext` without arcDirections. That is not a privacy issue.

**Other serialization points:**
- `src/lib/engine/stories.ts` `toStory`: maps only chapterFormat, talkativeness, combatPause and resourceRegen, so `Story` carries no `turn_config`.
- Other `turn_config` readers (chapter-illustration, chapter-video, deadlines, image-prompts, mode-switching, chapter-revision, the dice settings in stories.ts): each reads specific non-arc subkeys.
- Grep of `src/app` for `turn_config`, `arc_plan`, `ArcPlan` and beats: only the world files, plus `model-settings`, `premise-model-grid`, `play-rules` and `settings-actions.test`, none of which touch arcs.
- There is no API route, search page, export page, share link, viewer, voice-lab snapshot or advisor that reads arcs.
- RPCs `create_story` and `upgrade_story_universe_version` return `turn_config`, but only to the owner.
- The `search_story` migrations do not reference `turn_config`. Export and share links select only the title.
- Database RLS: see finding 3.

**Tests (`src/lib/engine/world-authoring.test.ts:359-424`):**
- A player sees only the shared arc and its fired beat. A JSON scan finds none of the armed or pending summaries or triggers, the private arc's beat, or the `revisionNote`.
- A player gets no `beats` key when nothing has fired.
- A GM sees both arcs and the beats in fired, armed, pending order.
- The gm_private arc is hidden from the player.
- A player gets a null draft and a GM gets the draft.
- The beat writers reject a player (426-434).
- Membership is mocked, so these tests prove the branching, not the DB role lookup.

## Check output (run from `apps/web`)

`npx vitest run src/lib/engine/world-authoring "src/app/stories/[storyId]/entities"`:

```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web


 Test Files  6 passed (6)
      Tests  50 passed (50)
   Start at  21:30:33
   Duration  544ms (transform 357ms, setup 0ms, import 1.52s, tests 44ms, environment 0ms)

EXIT=0
```

`npm run typecheck`:

```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT=0
```

## Not done

As the handoff requires, I ran no build, no browser walkthrough, no database command, no git write command, and started or killed no process. Because of that, two things are untested:
- In a real browser: the picker's auto-close and double-submit guard, and the hash helper.
- At the database level: whether RLS exposes `turn_config` to members (finding 3).
