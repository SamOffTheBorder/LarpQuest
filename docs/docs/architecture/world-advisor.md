# World Advisor and GM edits

Every story has a **World** workspace at `/stories/<storyId>/world`. It is a
non-turn consultation surface: members can ask about canon, continuity, open
threads, or possible future directions without opening a turn or generating a
chapter.

The advisor uses the story's configured `researcher` model and the same durable
context principles as narration. Its prompt includes the story's pinned
universe compression and validation rules (when present), active entities, the
world ledger, and recent chapters. User-authored and model-derived material is
fenced as data, and the response is parsed through a Zod schema. The answer is
labelled **grounded**, **mixed**, or **unknown** so missing evidence is visible
instead of being presented as canon.

## Safe world edits

The advisor may suggest a small patch to the story's `world_ledger`: up to ten
unique top-level `set` or `remove` operations. A member can read the suggestion,
but only the owner or a GM can apply it. Applying is explicit and atomic; the
request records the editor, timestamp, and before/after ledger snapshots. It
does not create a chapter, rewrite prose, alter entities, or mutate the pinned
universe version.

Use the existing GM workflows for other changes:

- Edit or revise chapter prose from the chapter card.
- Use the Rules and Consistency surfaces for validation flags and canon
  exceptions.
- Publish a new universe version for durable canon/schema changes, then opt a
  story into that version deliberately.

## Local model roles

When a role resolves to an Ollama model, the gateway prepends a short identity
specific to that job: narrator as storyteller, extractor as bookkeeping state
keeper, researcher as universe scholar/World Advisor, validator as continuity
auditor, summarizer as archivist, and Gatekeeper as in-universe referee. The
caller still supplies the actual pinned universe context; the gateway never
guesses a genre or injects stale state. Hosted model prompts remain unchanged.
