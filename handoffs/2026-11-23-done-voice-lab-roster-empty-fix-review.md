# Review: voice-lab-roster-empty-fix and storyforge-play.bat

**Reviewer:** Claude Opus (subagent, a different model from both authors)  **Date:** 2026-11-23
**Scope:** static review only. Read-only apart from this note. Nothing was run except the two checks below. No launcher run, no processes started or stopped, no git writes, no DB commands, no `.env*` or campaign folders read.

## Verdicts
- **Piece 1, Voice Lab roster fix (Sonnet):** REQUEST CHANGES. One fix-now bug: an endless refresh/ready ping-pong.
- **Piece 2, `storyforge-play.bat` (Manager):** APPROVE, with low-severity notes.

---

## Piece 1: findings, ranked

### 1. FIX-NOW: endless refresh <-> ready loop that hammers the voice service
- Parent `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx:46-50`: on every valid ready message, if `syncedRef.current` is true, it posts a refresh.
- Iframe `experiments/voice-lab/web/src/App.tsx:74-78`: on every refresh it calls `refresh()` and then `announce()`, which posts ready again.
- After the first sync, `syncedRef` stays true for good. So: refresh -> iframe fetches `/characters` and posts ready -> parent posts refresh -> ... This never stops. It runs once per postMessage round trip, which is milliseconds apart, and each cycle sends a `GET :8000/characters?story_id=...` and calls `setCharacters` again (36 characters for HxH). It starts on the first visit in **both** load orders (sync then ready, or ready then sync), and every window-focus re-sync adds a second chain.
- Fix (either one is enough, both is best): (a) drop `announce()` from the iframe's refresh handler. It is no longer needed, because the parent no longer resets `frame`. (b) In the parent, answer only the first ready per iframe load (for example a `refreshedForLoadRef` that is reset when the iframe `key` changes), or answer ready only when the frame was not already ready.
- The unit tests cannot catch this. It needs a manual visit with DevTools Network open after the fix: you should see exactly one extra `/characters` request per sync.

### 2. FIX-NOW (small): "Embedded UI" can read Ready when the iframe never loads
- `workspace.tsx:102` still has `onLoad={() => setFrame('ready')}` (unchanged from before; the diff only added `ref`). Browsers fire `load` on a cross-origin iframe even when it shows a network error page (connection refused on 5173). So when Voice Lab's web server is down, the status flips to Ready within moments, and the 8-second timer (`:55-59`) never gets to show Unavailable. The 8 s path only works when the request hangs with no response.
- The brief asked for a truthful status ("must not reset a frame that already reported ready, or the frame must answer again"), so this belongs to this task. Fix: drive `frame` only from the verified ready message. Remove the `setFrame('ready')` in `onLoad`, or have `onLoad` do nothing more than start the wait. With finding 1 fixed, the one-time ready message is reliable, because `run()` no longer resets `frame`.
- Related, low: when the iframe remounts (its `key` changes with theme or font), `frame` stays `ready` from the old frame. Resetting `frame` to `waiting` on a key change would keep the status truthful.

### 3. OWNER-DECISION / low: focus re-sync on every window focus
- `workspace.tsx:40-44` (behaviour from before this fix) runs the full health check, snapshot and `POST /sync` on every `focus`. Clicking from the iframe back into the parent page fires `focus` on the parent, so this happens often. Runs can also overlap (there is no in-flight guard). Once finding 1 is fixed, each focus costs about 3 requests plus 1 iframe reload, which is tolerable. A throttle (for example skip if the last sync was under 30 s ago) or an in-flight guard would be cheap. This was not in scope, so it is left to the owner.

### 4. Low: stale-response race in the iframe
- `App.tsx:64-66` and `:77`: the fetch from mount and the fetch triggered by refresh can resolve out of order. If the empty mount fetch lands last, the list goes back to empty. This is unlikely, because the sync is slower than one GET. A request counter or ignore-stale flag in `refresh` would close it. Not blocking.

### 5. Builder's referrer caveat: NOT a real failure in the normal local setup (no fix needed now)
- `App.tsx:70` takes the parent origin from `document.referrer`, else `http://localhost:3000`.
- The parent page `/stories/[storyId]/voice-lab` sets no referrer policy:
  - `apps/web/next.config.ts:11-21` applies `Referrer-Policy: no-referrer` only to `/viewers`, `/viewers/:path*` and `/overlay/:path*`.
  - Page metadata `referrer: 'no-referrer'` exists only in `src/app/viewers/page.tsx:7` and `src/app/overlay/[token]/page.tsx:7`.
  - `proxy.ts` and the root layout set none.
  - The `<iframe>` has no `referrerPolicy` attribute.
- So the browser default `strict-origin-when-cross-origin` applies. The iframe navigation from `http://localhost:3100` to `http://localhost:5173` sends the origin, `document.referrer` is `http://localhost:3100/`, and `parentOrigin` comes out as `http://localhost:3100`. That is correct. A reload of the iframe keeps the referrer.
- It is still brittle: a future site-wide `Referrer-Policy: no-referrer` would silently break refresh (the iframe would ignore messages and post ready to the wrong origin). Suggested hardening (owner-decision, not blocking): pass the parent origin as a query parameter and check it against a small allowlist (`localhost:3100`, `127.0.0.1:3100`), or at least change the fallback to `:3100`. Opening the app as `127.0.0.1:3100` works too, because the referrer follows whatever origin was really used.

### 6. Message checks: pass
- Parent, `voice-lab-render.ts:123-130`: exact origin match, source must be non-null and the iframe's `contentWindow`, type must match, storyId must match. `postVoiceLabRefresh` (`:133-141`) refuses `*`, an empty origin and a missing target, and posts to the exact origin `http://localhost:5173`.
- Iframe, `App.tsx:71,75-76`: posts ready to `parentOrigin` (never `*`). On receive it checks `event.origin === parentOrigin`, `event.source === window.parent`, type and storyId. No wildcard anywhere.
- When the sync finishes before the iframe has navigated, the post targets `about:blank` with origin 5173. The browser drops it silently, and the later ready message triggers the refresh. So that load order is covered (apart from finding 1).

### 7. Look and layout: unchanged
The workspace diff is only the new refs, the import, the `run()`/message logic and `ref={iframeRef}`. No class names or markup changed. App.tsx changes are limited to the ready/refresh effect (there is no git diff for it: `experiments/` is ignored by `.gitignore:50`, so it was checked by reading the file).

### Acceptance checks vs brief
- Roster fills on a first visit: yes in both orders, but with the loop from finding 1.
- Status truthful: not when the iframe fails to load (finding 2).
- Root causes recorded: yes, and they match the code.
- Tests: the pure checks are covered (7 tests). The done note honestly says the browser interaction is untested.

---

## Piece 2: `storyforge-play.bat` findings, ranked

### 1. Low: the Inngest window still runs through a batch wrapper
`storyforge-play.bat:111` uses `call npx inngest-cli@latest ...`. `npx` is `npx.cmd`, so this window can still get the "Terminate batch job (Y/N)?" prompt that the launcher was written to avoid (STATUS 8:23 PM). The restart loop limits the damage: after the prompt is answered the loop goes on. Optional: run it through `node` and the npx CLI script, or accept it as is. Owner-decision.

### 2. Low: Voice Lab "already running" check looks at port 8000 only
`:116`. If the sidecar (8000) is up but the Vite UI (5173) is down, the launcher skips Voice Lab, and the tab shows Unavailable. A second check on `:5173` (start Voice Lab if either port is missing) would match STATUS's description of both ports. Owner-decision.

### 3. Cosmetic: Inngest URL dropped from the closing summary
The old launcher printed `Inngest: http://127.0.0.1:8288`. Add it back if wanted.

### Correctness checks: pass
- **Labels and gotos:** `check_leftovers`, `wait_docker`, `docker_ok`, `wait_web` and `web_up` all exist and every `goto` resolves. Counters use `!VAR!` inside loops/blocks, and `setlocal enabledelayedexpansion` is set at `:2`. No text contains `!`, so delayed expansion does not corrupt any string. Parens in echo text inside blocks are escaped (`:31,37,50,140`).
- **The three `start ... cmd /k "for /l %%i ..."` lines (`:107,111,114`):** `%%i` becomes `%i` when the batch is parsed, which is right for a command run by `cmd /k`. The command has exactly two quotes plus special characters, so `cmd /k` strips just the outer pair and runs the inner text intact. The parens of the for-body sit inside the quotes, so they do not end the `else (` block that `:107` lives in. `%WEB_PORT%` is expanded at parse time, which is intended. The `start` title is quoted first, so `/d` is not taken as the title.
- **`for /f` curl check (`:134`):** `%%{http_code}` becomes `%{http_code}`, and `2^>nul` is escaped correctly inside the `for /f` command. A failed connection gives `000`, so the loop keeps going. 200/302/307 are accepted (a `requireUser` redirect is 307). The 60 x (3 s + up to 30 s) cap is effectively ≥ 3 minutes, as the message says.
- **`findstr` port matching (`:45,116`):** the pattern `:%%p .*LISTENING` needs the colon right before the port and a space right after it. So `:3100` does not match `:31000`, and `:8000` does not match `:18000`. `[::]:3100` (IPv6) matches. On LISTENING lines the remote column is always `0.0.0.0:0` or `[::]:0`, so a port that shows up only as a remote port cannot match. There is no false-match path that I can see. (This assumes English netstat output, which is fine on this machine.)
- **Bridge token and URL env vars:** set in the launcher's own environment (`:100-102`) before any `start`, so the bridge, Inngest and web windows all inherit them, the same as the old launcher. The web restart loop keeps the same token, because the token lives in the window's env. `VOICE_LAB_NO_BROWSER` is set right before the Voice Lab start (inside the block, but `set` changes the environment immediately, so `start` inherits it).
- **Dropped behaviour that still matters:** first-run `npm install` and `.env.development.local` generation are now refused with a pointer to `storyforge-local.bat`. That is acceptable. The rest is kept or improved: Docker auto-start, a readiness poll in place of a fixed 8 s wait, restart loops, the leftover guard. `node node_modules\next\dist\bin\next dev -p 3100` is equivalent to `npm run dev -- -p 3100` (the `dev` script is plain `next dev`).
- **Data safety:** the only state-touching command is `call npx supabase start` (`:91`). There is no `db reset`, no stop, no kill, no delete. The leftover check only reads `netstat` and waits for the owner. Note: because the owner's app is running now, this launcher would (correctly) wait at the leftover prompt if started today.

---

## Checks run (real output)

From `apps/web`:

```
$ npx vitest run src/lib/voice-lab-messages.test.ts
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  1 passed (1)
      Tests  7 passed (7)
   Start at  20:38:10
   Duration  241ms (transform 31ms, setup 0ms, import 51ms, tests 5ms, environment 0ms)
```

```
$ npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit
(exit 0, no errors)
```

Also checked by reading: `git check-ignore` shows `experiments/voice-lab/web/src/App.tsx` is ignored by `.gitignore:50 /experiments/`. `git diff` on workspace.tsx shows `onLoad={() => setFrame('ready')}` was there before this change.

Not done: no browser test, no launcher run (forbidden, the owner's app is running), Voice Lab `tsc -b` not re-run.
