import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AdvancedRoleDetails, NewPassSelects, SHIPPED_PASS_KEYS } from './model-settings-advanced';

describe('model settings advanced section (model-call-reduction 5.1)', () => {
  it('ships no new pass keys yet, so no new select renders', () => {
    expect(SHIPPED_PASS_KEYS).toEqual([]);
    const html = renderToStaticMarkup(createElement(NewPassSelects, { config: {} }));
    expect(html).toBe('');
    expect(html).not.toContain('postPublishPass');
  });

  it('renders only the keys declared shipped', () => {
    const html = renderToStaticMarkup(createElement(NewPassSelects, { config: { passes: { retrieval: 'fts' } }, shipped: ['retrieval'] }));
    expect(html).toContain('name="retrievalPass"');
    expect(html).not.toContain('moderationPass');
    expect(html).not.toContain('postPublishPass');
    expect(html).toMatch(/<option value="fts" selected/);
  });

  it('collapses per-role pickers unless a role in the tier is overridden', () => {
    const closed = renderToStaticMarkup(createElement(AdvancedRoleDetails, { tier: 'writer', explicit: {}, saved: {}, children: 'x' }));
    expect(closed).toContain('<details');
    expect(closed).not.toMatch(/<details[^>]* open/);
    expect(closed).toContain('Advanced: per-role models (0 overridden)');
    const opened = renderToStaticMarkup(createElement(AdvancedRoleDetails, { tier: 'writer', explicit: { narrator: 'custom/m' }, saved: { narrator: 'custom/m' }, children: 'x' }));
    expect(opened).toMatch(/<details[^>]* open/);
    expect(opened).toContain('(1 overridden)');
  });

  it('follows the saved config: clearing the last unsaved override keeps the section open', () => {
    const html = renderToStaticMarkup(createElement(AdvancedRoleDetails, { tier: 'writer', explicit: {}, saved: { narrator: 'custom/m' }, children: 'x' }));
    expect(html).toMatch(/<details[^>]* open/);
    expect(html).toContain('(0 overridden)');
    const unsavedOnly = renderToStaticMarkup(createElement(AdvancedRoleDetails, { tier: 'writer', explicit: { narrator: 'custom/m' }, saved: {}, children: 'x' }));
    expect(unsavedOnly).not.toMatch(/<details[^>]* open/);
  });
});
