import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { EXPERIMENTAL_MODELS } from '@/lib/ai/roles';
import { FreeModelRoleGuide } from './free-model-role-guide';
it('excludes experimental models from the task guide', () => {
  const html = renderToStaticMarkup(createElement(FreeModelRoleGuide, { freeModels: [{ id: EXPERIMENTAL_MODELS[0].id, name: 'Forbidden choice' }, { id: 'other/model', name: 'Ordinary choice' }] }));
  expect(html).toContain('Ordinary choice'); expect(html).not.toContain('Forbidden choice');
});
