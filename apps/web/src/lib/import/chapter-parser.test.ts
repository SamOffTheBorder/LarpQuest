import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { parseChapterTranscript } from './chapter-parser';

const REPO_ROOT = join(__dirname, '..', '..', '..', '..', '..');
const OGFILE_PATH = join(REPO_ROOT, 'NarutoLarp', 'OGFile.md');

describe('parseChapterTranscript — synthetic fixtures', () => {
  it('reads combatant names from fight standings', () => {
    const prose = '# Chapter 1 — Duel\n*Harbor | Duel | Dawn*\n**Before the fight:** Terrain\n## 1. Opening\nBlows.\n## STATUS\n| Character | Side | Condition | Standing |\n|---|---|---|---|\n| Ada | A | Fresh | Fighting |\n| Korr | B | Hurt | Fighting |\n**Fight:** Duel — stop 1 of at most 5\n**What moved:** None\n**Open threads:** Duel\n## Options\n### Ada\n1. Advance';
    expect(parseChapterTranscript(prose).chapters[0]?.statusRows.map(row => row.character)).toEqual(['Ada', 'Korr']);
  });
  it('splits multiple chapters on the header pattern', () => {
    const transcript = [
      '# Chapter 1 — First',
      'Some prose.',
      '## STATUS',
      '| Character | Chakra | Condition |',
      '|---|---|---|',
      '| **Sammy** | 55/55 | Healthy |',
      '',
      '# Chapter 2 — Second',
      'More prose.',
      '## STATUS',
      '| Character | Chakra | Condition |',
      '|---|---|---|',
      '| **Sammy** | 50/55 | Healthy |',
    ].join('\n');

    const result = parseChapterTranscript(transcript);

    expect(result.chapters).toHaveLength(2);
    expect(result.chapters[0]?.number).toBe(1);
    expect(result.chapters[0]?.title).toBe('First');
    expect(result.chapters[1]?.number).toBe(2);
    expect(result.chapters[1]?.title).toBe('Second');
  });

  it('parses a STATUS table keyed by recognized column names, in any column order', () => {
    const transcript = [
      '# Chapter 1 — Title',
      '## STATUS',
      '| PC | Location | Chakra | Condition |',
      '|---|---|---|---|',
      '| **Sammy Uchiha** | Konoha | 55/55 (Fresh) | Healthy |',
      '| **Gino** | Konoha | 88/90 (Fresh) | Healthy |',
    ].join('\n');

    const result = parseChapterTranscript(transcript);
    const chapter = result.chapters[0]!;

    expect(chapter.statusRows).toHaveLength(2);
    expect(chapter.statusRows[0]?.character).toBe('Sammy Uchiha');
    expect(chapter.statusRows[0]?.fields.chakra).toBe('55/55 (Fresh)');
    expect(chapter.statusRows[0]?.fields.location).toBe('Konoha');
    expect(chapter.statusRows[0]?.fields.condition).toBe('Healthy');
  });

  it('strips markdown emphasis from the character name cell', () => {
    const transcript = [
      '# Chapter 1 — Title',
      '## STATUS',
      '| Character | Chakra |',
      '|---|---|',
      '| **Sammy Uchiha** | 55/55 |',
    ].join('\n');

    const result = parseChapterTranscript(transcript);
    expect(result.chapters[0]?.statusRows[0]?.character).toBe('Sammy Uchiha');
  });

  it('flags a chapter with no STATUS section rather than throwing', () => {
    const transcript = ['# Chapter 1 — Title', 'Just prose, no status table.'].join('\n');

    const result = parseChapterTranscript(transcript);

    expect(result.chapters).toHaveLength(1);
    expect(result.chapters[0]?.statusRows).toEqual([]);
    expect(result.issues).toContainEqual(
      expect.objectContaining({ chapterNumber: 1, kind: 'missing-status' }),
    );
  });

  it('flags a STATUS section whose table could not be parsed rather than guessing', () => {
    const transcript = [
      '# Chapter 1 — Title',
      '## STATUS',
      'No table here, just a sentence describing status.',
    ].join('\n');

    const result = parseChapterTranscript(transcript);

    expect(result.chapters[0]?.statusParseFailed).toBe(true);
    expect(result.issues).toContainEqual(
      expect.objectContaining({ chapterNumber: 1, kind: 'unparseable-status' }),
    );
  });

  it('detects a mid-chapter combat-pause marker without treating it as an error', () => {
    const transcript = [
      '# Chapter 1 — Title',
      'Lead-in prose.',
      '⏸ COMBAT PROMPT — decide now.',
      '## STATUS',
      '| Character | Chakra |',
      '|---|---|',
      '| **Sammy** | 55/55 |',
    ].join('\n');

    const result = parseChapterTranscript(transcript);

    expect(result.chapters[0]?.hasCombatPause).toBe(true);
    expect(result.issues.some((issue) => issue.kind !== 'unparseable-status' && issue.chapterNumber === 1)).toBe(
      false,
    );
  });

  it('flags a struck-through retcon span', () => {
    const transcript = [
      '# Chapter 1 — Title',
      '**Noah:** ~~"old submission"~~ → **"new submission"**',
      '## STATUS',
      '| Character | Chakra |',
      '|---|---|',
      '| **Sammy** | 55/55 |',
    ].join('\n');

    const result = parseChapterTranscript(transcript);

    expect(result.chapters[0]?.hasRetconOrProvisionalMarker).toBe(true);
    expect(result.issues).toContainEqual(
      expect.objectContaining({ chapterNumber: 1, kind: 'retcon-or-provisional-marker' }),
    );
  });

  it('flags a "provisional draft" reference distinct from a struck-through span', () => {
    const transcript = [
      '# Chapter 1 — Title',
      'Sections II and III below are regenerated from the real submissions and supersede the provisional drafts.',
      '## STATUS',
      '| Character | Chakra |',
      '|---|---|',
      '| **Sammy** | 55/55 |',
    ].join('\n');

    const result = parseChapterTranscript(transcript);
    expect(result.chapters[0]?.hasRetconOrProvisionalMarker).toBe(true);
  });

  it('does not flag an unrelated ⚠ emphasis marker as a retcon/provisional case', () => {
    const transcript = [
      '# Chapter 1 — Title',
      '⚠ **Ganta Kurogane is dead.** He had been dead for several minutes already.',
      '## STATUS',
      '| Character | Chakra |',
      '|---|---|',
      '| **Sammy** | 55/55 |',
    ].join('\n');

    const result = parseChapterTranscript(transcript);
    expect(result.chapters[0]?.hasRetconOrProvisionalMarker).toBe(false);
  });

  it('flags a data row with fewer cells than the header rather than silently shifting columns', () => {
    const transcript = [
      '# Chapter 1 — Title',
      '## STATUS',
      '| PC | Chakra | Condition | This chapter | Position |',
      '|---|---|---|---|---|',
      '| **Sammy** | 55/55 | Healthy | Nothing notable. | Konoha. |',
      '| **Gino** | 88/90 | Hurt but stable. | Somewhere. |',
    ].join('\n');

    const result = parseChapterTranscript(transcript);
    const chapter = result.chapters[0]!;

    // Sammy's row is complete: 5 cells for 5 columns.
    expect(chapter.statusRows[0]?.fields.location).toBe('Konoha.');
    // Gino's row has only 4 cells — flagged, not silently misaligned.
    expect(result.issues).toContainEqual(
      expect.objectContaining({ chapterNumber: 1, kind: 'ragged-status-row', detail: expect.stringContaining('Gino') }),
    );
  });

  it('parses a chapter with multiple STATUS-headed sections, combining every section\'s rows', () => {
    const transcript = [
      '# Chapter 1 — Title',
      '## STATUS — Gino, End of the Skip',
      '| | |',
      '|---|---|',
      '| **Chakra** | 130 CP |',
      '## STATUS — All Five, End of the Timeskip',
      '| PC | Chakra |',
      '|---|---|',
      '| **Gino** | 130 |',
      '| **Sammy** | 90 |',
    ].join('\n');

    const result = parseChapterTranscript(transcript);
    const chapter = result.chapters[0]!;

    // Both the per-character vertical table and the horizontal summary
    // table contribute rows — three total (Gino appears in both).
    expect(chapter.statusRows).toHaveLength(3);
    expect(chapter.statusRows.map((r) => r.character)).toEqual(['Gino', 'Gino', 'Sammy']);
  });

  it('parses a vertical key-value STATUS table using the character name from its own header', () => {
    const transcript = [
      '# Chapter 1 — Title',
      '## STATUS — Sammy, End of the Skip',
      '| | |',
      '|---|---|',
      '| **Chakra** | 90 CP |',
      '| **Location** | Konoha |',
    ].join('\n');

    const result = parseChapterTranscript(transcript);
    const chapter = result.chapters[0]!;

    expect(chapter.statusRows).toHaveLength(1);
    expect(chapter.statusRows[0]?.character).toBe('Sammy');
    expect(chapter.statusRows[0]?.fields.chakra).toBe('90 CP');
    expect(chapter.statusRows[0]?.fields.location).toBe('Konoha');
  });

  it('does not let a vertical table\'s "Cell" row (team/squad roster) overwrite an earlier "Location" row', () => {
    // Real bug, caught only by running the real write path end-to-end
    // (task 6.1) against the real database: chapter 31's Gino vertical
    // table has both a "Location" row ("A border town in Fire Country...")
    // and a "Cell" row ("None. Team 11... is intact... does not know why
    // he left."). Mapping "Cell" to the same `location` key as a synonym
    // let the later row silently clobber the real location.
    const transcript = [
      '# Chapter 1 — Title',
      '## STATUS — Gino, End of the Skip',
      '| | |',
      '|---|---|',
      '| **Location** | A border town in Fire Country |',
      '| **Cell** | **None.** Team 11 is intact and does not know why he left. |',
    ].join('\n');

    const result = parseChapterTranscript(transcript);
    const chapter = result.chapters[0]!;

    expect(chapter.statusRows[0]?.fields.location).toBe('A border town in Fire Country');
    expect(chapter.statusRows[0]?.fields.location).not.toContain('Team 11');
  });

  it('reports no chapters found for a transcript with no chapter headers', () => {
    const result = parseChapterTranscript('Just some text, no chapter markers.');

    expect(result.chapters).toEqual([]);
    expect(result.issues).toContainEqual(
      expect.objectContaining({ chapterNumber: null, kind: 'unparseable-boundary' }),
    );
  });
});

describe('parseChapterTranscript — real NarutoLarp/OGFile.md', () => {
  const transcript = readFileSync(OGFILE_PATH, 'utf8');
  const result = parseChapterTranscript(transcript);

  it('parses all 46 real chapters in order with no gaps', () => {
    expect(result.chapters).toHaveLength(46);

    for (let i = 0; i < result.chapters.length; i++) {
      expect(result.chapters[i]?.number).toBe(i + 1);
    }
  });

  it('finds a STATUS table for every chapter except a known, reviewed exception list', () => {
    const missing = result.issues.filter((issue) => issue.kind === 'missing-status');
    const unparseable = result.issues.filter((issue) => issue.kind === 'unparseable-status');

    // Confirmed by direct inspection (2026-09-05): these 13 chapters
    // genuinely have no STATUS section at all in the source, not a parser
    // gap — 11 of them stop mid-combat-prompt (⏸) with the scene
    // unresolved, so no end-of-chapter recap exists yet; chapter 18 uses an
    // unanticipated "## OPTIONS — Chapter 18 (The Month)" header shape with
    // no STATUS section either. Documented as an explicit, reviewed
    // exception list rather than an unbounded "some chapters fail"
    // allowance — see design's Risks section on parser brittleness against
    // non-uniform hand-written markdown. If this list needs to grow, that
    // is new information about the real file to investigate, not something
    // to silently widen.
    const knownMissingStatus = [8, 10, 11, 13, 14, 15, 16, 18, 20, 21, 22, 23, 25];
    expect(missing.map((i) => i.chapterNumber).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(knownMissingStatus);
    expect(unparseable.map((i) => i.chapterNumber)).toEqual([]);
  });

  it('extracts at least one STATUS row for every chapter that has a STATUS section at all', () => {
    for (const chapter of result.chapters) {
      const hadStatusHeader = !result.issues.some(
        (issue) => issue.chapterNumber === chapter.number && issue.kind === 'missing-status',
      );

      if (hadStatusHeader && !chapter.statusParseFailed) {
        expect(chapter.statusRows.length, `chapter ${chapter.number}`).toBeGreaterThan(0);
      }
    }
  });

  it('flags exactly the chapters known to contain a retcon/provisional marker', () => {
    const flagged = result.issues
      .filter((issue) => issue.kind === 'retcon-or-provisional-marker')
      .map((issue) => issue.chapterNumber)
      .sort((a, b) => (a ?? 0) - (b ?? 0));

    // Confirmed by direct inspection of OGFile.md (2026-09-05): chapter 43's
    // struck-through submission corrections and "provisional drafts"
    // reference are the only real case in the file. (Its own GM note
    // describes chapter 42 as "corrected in place" too, but that correction
    // left no strikethrough/provisional-draft text behind in chapter 42
    // itself — only chapter 43 carries the literal markers this parser
    // looks for.)
    expect(flagged).toEqual([43]);
  });

  it('detects at least one combat-pause marker across the real transcript', () => {
    expect(result.chapters.some((chapter) => chapter.hasCombatPause)).toBe(true);
  });

  it('flags the one known ragged STATUS row in the real transcript (chapter 46, Tamarii)', () => {
    const ragged = result.issues.filter((issue) => issue.kind === 'ragged-status-row');

    // Confirmed by direct inspection (2026-09-05): chapter 46's STATUS
    // table has 5 columns, but Tamarii's row has only 4 cells — a genuine
    // hand-authoring gap in the source, not a parser bug.
    expect(ragged).toHaveLength(1);
    expect(ragged[0]?.chapterNumber).toBe(46);
    expect(ragged[0]?.detail).toContain('Tamarii');
  });

  it('combines rows from both of chapter 31\'s STATUS sections (per-character Skip table + all-five summary)', () => {
    const chapter31 = result.chapters.find((c) => c.number === 31)!;

    // Confirmed by direct inspection: chapter 31 has "STATUS — Gino, End of
    // the Skip" (vertical, one row) immediately followed by "STATUS — All
    // Five, End of the Timeskip" (horizontal, five rows) — six rows total.
    expect(chapter31.statusRows.length).toBe(6);
    expect(chapter31.statusRows.filter((r) => r.character === 'Gino')).toHaveLength(2);
  });
});
