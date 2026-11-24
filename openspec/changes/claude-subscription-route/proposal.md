## Why

The owner wants to run a campaign on this PC using only Claude, through the Claude subscription already signed in to the Claude Code program here, choosing the Claude model and the effort level per role. Today a text role can reach a model only through OpenRouter (paid per call) or a local Ollama server.

## What Changes

- A third route for text roles, written like the Ollama route: a model string `claude-code/<model>[@<effort>]` is sent to a small local bridge that runs the installed Claude Code program once per call with every tool disabled, and returns the answer in the same shape the gateway already reads.
- The bridge is a plain Node script with no new dependency, bound to this PC only, protected by a shared token, with a concurrency limit and a timeout. It never uses an API key.
- A one-click "Claude subscription" preset for all text roles, and Claude subscription choices (model and effort) in the existing per-role and per-tier model pickers, at story creation and in story settings.
- Preflight reports whether the bridge is reachable when a story uses the route.
- The local launcher starts the bridge and no longer refuses to start when Ollama is not running.
- Not in this change: embeddings, images and video (Claude offers none; those roles keep their current routes), any hosted use (the route works only where the bridge runs), and any change to the OpenRouter or Ollama routes.

## Capabilities

### New Capabilities
- `claude-subscription-route`: the model string convention, the local bridge, the preset and pickers, preflight and launcher behaviour.

### Modified Capabilities
<!-- none: the existing routes keep their requirements unchanged -->

## Impact

- `apps/web/src/lib/ai/roles.ts`, `gateway.ts`, `api-key.ts`, `deployment-preflight.ts`, `src/lib/env.ts`; model settings and story creation pickers; new `apps/web/scripts/claude-bridge.mjs`; `storyforge-local.bat`, `storyforge-voice-lab.bat`; docs pages for local deployment and model roles.
- No database change. No new npm dependency.
- Calls on this route consume the owner's Claude subscription usage limit. They record zero cost in `usage_log`, so spend caps do not see them.
