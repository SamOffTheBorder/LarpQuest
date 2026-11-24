import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { renderNarrativeMarkdown } from '@/lib/markdown/render-narrative';

const parseHtml = createRequire(import.meta.url)('next/dist/compiled/node-html-parser').parse as (html: string, options?: object) => { textContent: string };
import { chapterSearchHref, contextSnippets, groupResults, headlineParts, matchRanges, queryTerms, resultFilter, searchQuery, splitMatches } from './text';
import { splitTextNodeRanges } from './highlight';
import { narrativeSearchText } from './narrative';

describe('reading search text', () => {
  it('normalizes repeated, blank and overlong parameters without crashing', () => {
    expect(searchQuery([' harbor ', 'ignored'])).toBe('harbor');
    expect(searchQuery(undefined)).toBe('');
    expect(searchQuery([])).toBe('');
    expect(searchQuery('a'.repeat(500))).toHaveLength(300);
    expect(resultFilter('chapter')).toBe('chapter');
    expect(resultFilter(['entity', 'chapter'])).toBe('entity');
    expect(resultFilter('<script>')).toBe('all');
  });

  it('encodes special characters in the query and preserves the exact turn anchor', () => {
    const href = chapterSearchHref('story-1', 12, 'harbor & "tide" # <img>');
    const url = new URL(href, 'http://localhost');
    expect(url.hash).toBe('#chapter-12');
    expect(url.searchParams.get('q')).toBe('harbor & "tide" # <img>');
    expect(chapterSearchHref('s', 0, '')).toBe('/stories/s/chapters#chapter-0');
  });

  it('handles positive words, phrases, unicode, OR and negation', () => {
    expect(queryTerms('harbor OR "blue tide" -storm -"red sky" HARBoR')).toEqual(['blue tide', 'harbor']);
    expect(matchRanges('Élan élan HARBOR harbor', 'élan harbor')).toHaveLength(4);
    expect(matchRanges('anything', 'OR -anything')).toEqual([]);
    expect(matchRanges('harbor', '???')).toEqual([]);
  });

  it('splits inert markup-like text into text tokens and safely parses headline markers', () => {
    const text = '<img onerror="harbor"> harbor';
    const parts = splitMatches(text, matchRanges(text, 'harbor'));
    expect(parts.map((part) => part.text).join('')).toBe(text);
    expect(parts.filter((part) => part.highlighted)).toHaveLength(2);
    expect(headlineParts('<script>x</script><b>harbor</b><img src=x>')).toEqual([
      { text: '<script>x</script>', highlighted: false },
      { text: 'harbor', highlighted: true },
      { text: '<img src=x>', highlighted: false },
    ]);
  });

  it('projects a phrase across emphasis text nodes as one logical match', () => {
    const chunks = ['The blue ', 'tide', ' rose. Blue tide fell.'];
    const ranges = matchRanges(chunks.join(''), '"blue tide"');
    expect(ranges).toHaveLength(2);
    expect(splitTextNodeRanges(chunks, ranges)).toEqual([
      [{ start: 4, end: 9, matchIndex: 0 }],
      [{ start: 0, end: 4, matchIndex: 0 }],
      [{ start: 7, end: 16, matchIndex: 1 }],
    ]);
    expect(splitTextNodeRanges(['', 'safe'], [])).toEqual([[], []]);
  });

  it('retains surrogate-pair offsets while splitting nodes', () => {
    const text = '🌊 Harbor 🌊 harbor';
    const ranges = matchRanges(text, 'harbor');
    const splits = splitTextNodeRanges(['🌊 Har', 'bor 🌊 harbor'], ranges);
    expect(splits[0]).toEqual([{ start: 3, end: 6, matchIndex: 0 }]);
    expect(splits[1]?.map((part) => part.matchIndex)).toEqual([0, 1]);
  });

  it('builds several distinct bounded snippets and groups duplicate chapter rows', () => {
    const text = `harbor ${'x '.repeat(200)}harbor ${'y '.repeat(200)}harbor`;
    const snippets = contextSnippets(text, 'harbor');
    expect(snippets).toHaveLength(3);
    expect(snippets.every((snippet) => snippet.some((part) => part.highlighted))).toBe(true);
    const results = groupResults([
      { kind: 'chapter', id: 'a', snippets: [snippets[0]!] },
      { kind: 'entity', id: 'a', snippets: [snippets[0]!] },
      { kind: 'chapter', id: 'a', snippets },
    ]);
    expect(results).toHaveLength(2);
    expect(results[0]?.snippets).toHaveLength(3);
    expect(contextSnippets('none', 'harbor')).toEqual([]);
  });

  it('extracts reading text and first heading without URLs, markdown or GM notes', () => {
    const prose = '**GM note on structure:** secret harbor\n\n## The **Harbor**\n\nA [blue **tide**](https://hidden.example) &amp; a boat.\n\n- sail\n- dock\n\n<img onerror="x">';
    const result = narrativeSearchText(prose);
    expect(result.heading).toBe('The Harbor');
    expect(result.text).toContain('blue tide & a boat.');
    expect(result.text).not.toContain('hidden.example');
    expect(result.text).not.toContain('secret');
    expect(result.text).toContain('<img onerror="x">');
    expect(matchRanges(result.text, 'harbor')).toHaveLength(1);
  });

  it('does not count a phrase across separate paragraphs or list items', () => {
    const result = narrativeSearchText('> blue\n>\n> tide\n\n- blue\n- tide');
    expect(matchRanges(result.text, '"blue tide"')).toEqual([]);
  });
  it('matches rendered text and literal counts for entities', () => {
    const fixtures = [
      'Prose &amp; &lt; &gt; &quot; &apos; &#65; &#x42; &nbsp; literal & value',
      'Invalid &#0; &#xD800; &#1114112; and Windows numeric &#128; &#x82;',
      'Code `&amp;` and prose &amp;',
      '```text\n&amp; &#65;\n```',
      '[label &amp; &#65;](https://example.com)',
      '| Cell |\n| --- |\n| &amp; &#65; |',
      '![alt &amp; &#65; &#x4A;](https://example.com/image)',
      'Case &Amp; &Nbsp; &APOS; &NBSP; &AMP; &LT; &GT; &QUOT; &#X4a;',
    ];
    const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
    for (const fixture of fixtures) {
      const extracted = normalize(narrativeSearchText(fixture).text);
      const rendered = normalize(parseHtml(renderNarrativeMarkdown(fixture).replace(/<\/?pre>/g, (tag) => tag.replace('pre', 'div'))).textContent);
      expect(extracted).toBe(rendered);
      for (const query of ['amp', 'nbsp', 'A', '&', '65']) {
        expect(matchRanges(extracted, query).length).toBe(matchRanges(rendered, query).length);
      }
    }
  });

  it('keeps unsupported named entities literal even when HTML decodes them', () => {
    const source = 'Other named entities: &copy;';
    const extracted = narrativeSearchText(source).text.trim();
    const rendered = parseHtml(renderNarrativeMarkdown(source)).textContent.trim();
    expect(extracted).toBe('Other named entities: &copy;');
    expect(rendered).toBe('Other named entities: ©');
    expect(matchRanges(extracted, 'copy')).toHaveLength(1);
    expect(matchRanges(rendered, 'copy')).toHaveLength(0);
  });

});
