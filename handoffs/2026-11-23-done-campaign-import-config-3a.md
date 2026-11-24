# Done note: campaign import config 3a

**By:** Codex Builder  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-builder-campaign-import-config-3a.md`

## Result
Partly done: configured parser and tests are implemented and the import tests pass; typecheck fails in out-of-scope scripts.

## What was done
- Added `extractConfiguredEntityBlocks(markdown, sourcePath, options)` in `apps/web/src/lib/import/entity-block-parser.ts`. It returns `entities`, `skipped`, and `needsApproval`; configured blocks carry `name`, `sourcePath`, exact `description`, `type`, `provenance`, optional `number`, optional `groupHeading`, and `originalHeading`. Options supply `type` and `collectiveHeadings`. Duplicate normalized names throw an error. The legacy entry point remains separate. Input must already be audience partitioned.
- Added inline and real-file tests in `apps/web/src/lib/import/entity-block-parser.test.ts`. The paired diagnostic flags any heading containing the word ?and?, including locations and collectives, for review rather than splitting it.
- Root cause addressed: the legacy parser recognizes different heading shapes and infers types, so it cannot faithfully parse configured tagged and numbered sources. This change adds a separate source-directed mode.

## Public heading lists and diagnostics
The real-file tests read the original sources directly, without an audience split; only headings and names are reported here. These results are parser fixtures, not an approved public import manifest.

### entities/locations.md ? 25 entities

- Whale Island ? location
- Dolle Harbor ? location
- Zaban City and the Exam entrance ? location
- The Milsy Wetlands (Swindlers' Swamp) ? location
- Visca Forest Preserve and Split Mountain ? location
- Trick Tower ? location
- Zevil Island ? location
- Heavens Arena ? location
- Kukuroo Mountain (Republic of Padokea) ? location
- Yorknew City ? location
- Meteor City ? location
- Lukso Province (the Kurta lands) ? location
- Greed Island ? location
- Jappon ? location
- The Mitene Union ? location
- Swaldani City (Hunter Association HQ) ? location
- The Kakin Empire ? location
- Lake Mobius and the Dark Continent's edge ? location
- The Black Whale No. 1 ? location
- Glam Gas Land ? location
- The World Tree ? location
- Port Verrow ? location
- Karsa Deep ? location
- The Ashfall Line ? location
- Tolme Monastery ? location

Needs approval: Zaban City and the Exam entrance (paired); Visca Forest Preserve and Split Mountain (paired); Lake Mobius and the Dark Continent's edge (paired).

Skipped: The Verrow Reach `[O]` (unnumbered group heading).

### entities/factions.md ? 17 entities

- The Hunter Association ? faction
- Internal factions ? faction
- The Zoldyck Family ? faction
- The Phantom Troupe (Genei Ryodan) ? faction
- The Mafia Community and the Ten Dons ? faction
- The Nostrade Family ? faction
- The Kakin Royal Family and its Mafia Families ? faction
- The Chimera Ants and Survivors ? faction
- NGL's Hidden Leadership (Gyro's D2 trade) ? faction
- Kurta Survivors ? faction
- Beyond Netero's Expedition ? faction
- Heavens Arena's Floor Masters ? faction
- The Quiet Ledger ? faction
- Greywater Salvage Company ? faction
- The Lantern Wardens ? faction
- The Collectors' Table ? faction
- The Null Choir ? faction

Needs approval: Internal factions (sub-entry); The Mafia Community and the Ten Dons (paired); The Kakin Royal Family and its Mafia Families (paired); The Chimera Ants and Survivors (paired).

Skipped: Original factions `[O]` (unnumbered group heading).

### entities/npcs/canon.md ? 37 entities

- Isaac Netero ? character
- Satotz ? character
- Menchi ? character
- Cheadle Yorkshire ? character
- Pariston Hill ? character
- Ging Freecss ? character
- Kite ? character
- Mizaistom Nana ? character
- Wing ? character
- Zushi ? character
- Biscuit "Bisky" Krueger ? character
- Morel Mackernasey ? character
- Knuckle Bine and Shoot McMahon ? character
- Knov and Palm Siberia ? character
- Gon Freecss ? character
- Killua Zoldyck ? character
- Kurapika ? character
- Leorio Paradinight ? character
- Hisoka Morow ? character
- Hanzo ? character
- Pokkle ? character
- Tonpa ? character
- Illumi Zoldyck ? character
- Silva and Zeno Zoldyck ? character
- Gotoh and the butlers ? character
- Chrollo Lucilfer ? character
- The Spiders (rank and file) ? faction
- Light and Neon Nostrade ? character
- Senritsu ? character
- The Ten Dons and the Shadow Beasts ? faction
- Battera and Tsezguerra ? character
- Genthru ? character
- Razor ? character
- The surviving Ants: Meleoron, Ikalgo, Colt, Welfin and others ? faction
- The Zodiacs as a body ? faction
- Beyond Netero ? character
- The Kakin princes ? faction

Needs approval: Knuckle Bine and Shoot McMahon (paired); Knov and Palm Siberia (paired); Silva and Zeno Zoldyck (paired); Gotoh and the butlers (paired); The Spiders (rank and file) (paired); Light and Neon Nostrade (paired); The Ten Dons and the Shadow Beasts (paired); Battera and Tsezguerra (paired); The surviving Ants: Meleoron, Ikalgo, Colt, Welfin and others (paired).

Skipped: Rules for using canon characters (missing provenance tag); 1. Hunter Association and examiners (missing provenance tag); 2. Teachers and fighters (missing provenance tag); 3. The 287th cohort (missing provenance tag); 4. The Zoldycks (missing provenance tag); 5. The Phantom Troupe (missing provenance tag); 6. Mafia and the Nostrade circle (missing provenance tag); 7. Greed Island figures (missing provenance tag); 8. Chimera Ant era (missing provenance tag); 9. Zodiacs and the election (missing provenance tag); 10. Kakin and the Black Whale (missing provenance tag).

## Checks

Parser test, exit 0:
```text
> web@0.1.0 test
> vitest run --configLoader native --pool threads src/lib/import/entity-block-parser.test.ts

 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  1 passed (1)
      Tests  23 passed (23)
   Start at  01:08:57
   Duration  634ms (transform 126ms, setup 0ms, import 84ms, tests 312ms, environment 0ms)
```

All import tests, exit 0:
```text
> web@0.1.0 test
> vitest run --configLoader native --pool threads src/lib/import

 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  17 passed (17)
      Tests  186 passed (186)
   Start at  01:08:56
   Duration  6.11s (transform 1.72s, setup 0ms, import 3.77s, tests 6.51s, environment 2ms)
```

Typecheck, exit 1:
```text
> web@0.1.0 typecheck
> tsc --noEmit

scripts/dry-run-import.ts(10,42): error TS2379: Argument of type '{ configPath: string | undefined; }' is not assignable to parameter of type '{ configPath?: string; }' with 'exactOptionalPropertyTypes: true'. Consider adding 'undefined' to the types of the target's properties.
  Types of property 'configPath' are incompatible.
    Type 'string | undefined' is not assignable to type 'string'.
      Type 'undefined' is not assignable to type 'string'.
scripts/run-import.ts(16,42): error TS2379: Argument of type '{ configPath: string | undefined; }' is not assignable to parameter of type '{ configPath?: string; }' with 'exactOptionalPropertyTypes: true'. Consider adding 'undefined' to the types of the target's properties.
  Types of property 'configPath' are incompatible.
    Type 'string | undefined' is not assignable to type 'string'.
      Type 'undefined' is not assignable to type 'string'.
```

## Failed or skipped
Typecheck failed in scripts owned by another builder; no fix attempted. The first checks also failed after an accidental encoding change in the test file; restored the text and reran, with results above. The first import run also reported two importer pin-error expectation failures, which passed on rerun amid concurrent work. An attempt to print fixture data using `node -r tsx/cjs` failed with `MODULE_NOT_FOUND`; the successful listing used Node's native TypeScript support. Import run, database, model, network, build, git and task checkbox updates were excluded by the handoff. The template's project-log append was not performed because the handoff restricts edits to the parser, test and done note.

## Questions for the owner
None.

## Review
**Reviewer:** Pending independent different-author review.

## Next
Manager to assign review and address out-of-scope typecheck errors; later job wires configured parser into the importer.
