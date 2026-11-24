import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RuleMarkdown } from './rule-markdown';

describe('RuleMarkdown', () => {
  it('renders tables and lists with readable table styling and escapes source HTML', () => {
    const markup = renderToStaticMarkup(createElement(RuleMarkdown, {
      children: '## Costs\n\n| Action | Cost |\n|---|---|\n| **Move** | 2 |\n\n- Choose\n- Resolve\n\n<script>bad()</script>',
    }));
    expect(markup).toContain('<h2>Costs</h2>');
    expect(markup).toContain('<table>');
    expect(markup).toContain('<strong>Move</strong>');
    expect(markup).toContain('<ul>');
    expect(markup).toContain('[&amp;_td]:border');
    expect(markup).not.toContain('<script>');
  });
});
