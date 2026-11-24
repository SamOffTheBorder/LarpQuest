import { describe, expect, it } from 'vitest';
import { renderNarrativeMarkdown } from './render-narrative';

describe('renderNarrativeMarkdown', () => {
  it('renders rule GFM tables and ordered lists', () => {
    const html = renderNarrativeMarkdown('## Costs\n\n| Action | Cost |\n|---|---|\n| **Move** | 2 |\n\n1. Choose\n2. Resolve');
    expect(html).toContain('<table>');
    expect(html).toContain('<th>Action</th>');
    expect(html).toContain('<strong>Move</strong>');
    expect(html).toContain('<ol>');
    expect(html).toContain('<li>Resolve</li>');
  });
  it('renders headings, bold, lists, blockquotes and scene breaks', () => {
    const html = renderNarrativeMarkdown(
      [
        'Chapter 46',
        '',
        '**GM note:** Five threads.',
        '',
        '- **Sammy:** "Continue."',
        '',
        '* * *',
        '## Reality Check',
        '',
        '> **Noah** ruled.',
      ].join('\n'),
    );
    expect(html).toContain('<h2>Reality Check</h2>');
    expect(html).toContain('<strong>GM note:</strong>');
    expect(html).toContain('<blockquote>');
    expect(html).toContain('<li><strong>Sammy:</strong>');
    expect(html).toContain('<hr>');
  });

  it('escapes raw HTML the model may emit', () => {
    const html = renderNarrativeMarkdown('A <img src=x onerror=alert(1)> and <script>alert(2)</script>.');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;img');
  });

  it('neutralises non-http link protocols but keeps the text', () => {
    const html = renderNarrativeMarkdown('[click](javascript:alert(1)) and [ok](https://example.com)');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('click');
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('rel="noopener nofollow"');
  });

  it('drops images to their alt text', () => {
    const html = renderNarrativeMarkdown('![a battle scene](https://evil.example/track.png)');
    expect(html).not.toContain('<img');
    expect(html).toContain('a battle scene');
  });
});
