import { describe, expect, it } from 'vitest';
import { parseChapterTranscript } from './chapter-parser';

describe('configured chapter boundaries', () => {
  it('accepts empty sessions and ignores fenced and inline examples', () => {
    const input = ['Introduction with `# Chapter 1 — Example`.', '```md', '# Chapter 2 — Example', '```', '~~~', '## Chapter wrong', '~~~'].join('\n');
    expect(parseChapterTranscript(input, { allowEmptyTranscript: true })).toEqual({ chapters: [], issues: [] });
    expect(parseChapterTranscript(input, { allowEmptyTranscript: false }).issues).toContainEqual(expect.objectContaining({ kind: 'unparseable-boundary' }));
  });
  it.each(['# Chapter 1 - Wrong dash', '## Chapter 1 — Wrong level', '# Chapter 1 — ', '# Chapter 0 — Zero', '# Chapter x — Invalid'])('rejects malformed heading %s', (heading) => {
    expect(parseChapterTranscript(heading, { allowEmptyTranscript: true }).issues).toContainEqual(expect.objectContaining({ kind: 'unparseable-boundary' }));
  });
  it('retains original body and ignores fenced fake chapter boundaries', () => {
    const input = '# Chapter 1 — One\nbody\n```\n# Chapter 2 — Example\n```\n# Chapter 3 — Three\nend';
    const result = parseChapterTranscript(input, { allowEmptyTranscript: true });
    expect(result.chapters.map((c) => c.number)).toEqual([1, 3]);
    expect(result.chapters[0]?.body).toContain('# Chapter 2 — Example');
  });
});
