import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { LOOKS } from '@/lib/looks';
import { LookPicker } from './look-picker';

describe('LookPicker (server render)', () => {
  const html = renderToString(createElement(LookPicker));

  it('renders a radiogroup with one radio per look', () => {
    expect(html).toContain('role="radiogroup"');
    expect(html.match(/role="radio"/g)).toHaveLength(LOOKS.length);
  });

  it('has exactly one tab stop and it is the default look', () => {
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html.match(/tabindex="-1"/g)).toHaveLength(LOOKS.length - 1);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
  });

  it('labels every animated look as a sample and offers reduce motion', () => {
    const animated = LOOKS.filter((l) => l.animated).length;
    expect(html.match(/Sample of a paid look/g)).toHaveLength(animated);
    expect(html).toContain('Reduce motion');
  });
});
