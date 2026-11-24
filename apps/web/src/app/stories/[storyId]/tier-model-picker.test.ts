import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { EXPERIMENTAL_MODELS } from '@/lib/ai/roles';
import { TierModelPicker } from './tier-model-picker';
it('renders the refusal for a forbidden writer value without throwing', () => {
  const html = renderToStaticMarkup(createElement(TierModelPicker, { tier: 'writer', name: 'tier.writer', config: { tiers: { writer: EXPERIMENTAL_MODELS[0].id } }, explicit: {}, freeModels: [], localModels: [] }));
  expect(html).toContain('Experimental model is not allowed for role narrator.');
});
