# Done: player privacy and profiles plan

Date: 2026-11-24
Author: Claude Opus subagent (planner). Proposal only; no code, no migrations.

## What was written

All files are in `openspec/changes/player-privacy-and-profiles/`:

- `proposal.md`: why, the 10 slices, capabilities, impact, non-goals, and the phase statement (Phase 8 Polish, extending Phase 5 Multiplayer and the GM-only visibility work).
- `design.md`:
  - 1: current state and shared helpers
  - 2-4: notes, private sheet sections, no-peek
  - 5: honest guarantees table
  - 6: full reader inventory (owner, GMs, narrator, validator, extractor, memory, illustrator, search, exports, share links, realtime, Voice Lab snapshot, operator)
  - 7: export
  - 8: roles
  - 9: profiles, voice, username invites, avatars, map
  - 10: failure behaviour
  - 11: testing
  - 12: slices and dependency order
  - 13: open questions Q1-Q12
- `tasks.md`: per-slice tasks of at most 2 hours. Each table task names its migration file and its SQL RLS test, and each migration is followed by `rls_coverage` and advisors.
- `specs/`:
  - new capabilities: `private-gm-notes`, `character-sheet-privacy`, `gm-no-peek`, `character-sheet-export`, `story-and-site-roles`, `player-profiles`;
  - ADDED requirements on existing capabilities: `entity-schema`, `story-invites`, `context-assembly`, `full-text-search`.

No campaign text is quoted anywhere. The known `chapters`/`stories` member-readable weakness is listed as a non-goal and nothing builds on it: every new private datum has its own table with RLS in the creating migration.

## Slices in order

| # | Slice | Migration |
|---|---|---|
| 1 | Character-sheet export (Markdown, JSON) | No |
| 2 | Role model docs and labels | No |
| 3 | Private player-to-GM notes | Yes |
| 4 | Private character-sheet sections and owner-run move | Yes |
| 5 | GM no-peek | Yes |
| 6 | Profile settings (default voice, appearance) | Yes |
| 7 | Player-chosen character voice | Yes; needs `voice-lab-revamp` applied first |
| 8 | Invite by username (narrows `profiles_select`) | Yes |
| 9 | Profile pictures and `site_roles` | Yes |
| 10 | Avatars on the map | Blocked on `procedural-world-map` stages C and D |

Slices 1, 2, 6 and 8 are independent and can run in parallel.

## Key honesty points for the owner

- No-peek is enforced at RLS against the app and API. It does not hide published prose, other players' pending submissions (which every member can already read), or anything visible to whoever runs the database. The UI says so.
- Secret values already present in `entity_history` and prose before the move stay there. History is append-only (rule 3). The move reports which entities were affected (Q1).
- The narrator may still imply a secret. Only a verbatim leak flag exists, and it never blocks publication.

## Open questions (recommendation in brackets)

- Q1 Historical exposure of moved values [leave history; report affected entities]
- Q2 Narrator-only notes in slice 3 [yes]
- Q3 May GM override a player's chosen voice [no by default]
- Q4 Sealed submissions [separate follow-up change]
- Q5 New GMs start with no-peek on [no]
- Q6 GM hides a member's avatar per story [not in v1]
- Q7 Server-side avatar re-encode (needs a new npm dependency) [defer; client re-encode plus magic-byte check]
- Q8 Private notes in owner/GM story exports [no]
- Q9 Meaning of "content creator" [keep the streaming capability; add a flag if universe publishing needs gating]
- Q10 Player access to the GM's sidecar voice library [later catalogue sync]
- Q11 Map marker shows avatar or character portrait [portrait with avatar badge; decide later]
- Q12 Leak flag on validator and summary output [validator yes; summaries never get private input]

## Naming note

The `progression-view-and-gm-notes` change has a `gm-notes` capability: GM-authored note blocks inside chapter prose. This change uses `private-gm-notes`, which covers player-authored notes to the GM. These are different features, and the proposal says so.

## Checks run

`openspec validate player-privacy-and-profiles` from the repo root:

```
Change 'player-privacy-and-profiles' is valid
exit=0
```

`openspec validate player-privacy-and-profiles --strict`:

```
Change 'player-privacy-and-profiles' is valid
exit=0
```

## Skipped / not done

- No database, docker, git-write, build or test commands were run. No model calls.
- `.env*` files were not read.
- No migration or code files were written.
- The design has not been reviewed independently yet. A different model should review it before slice 3 starts (high security risk).
