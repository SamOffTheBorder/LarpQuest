import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
vi.mock('react', async (importOriginal) => ({ ...(await importOriginal<typeof import('react')>()), useActionState: () => [{ status: 'idle', publishedUniverseId: 'universe' }, () => {}, false] }));
vi.mock('@/app/universes/[draftId]/review/actions', () => ({ publishDraftAction: vi.fn() }));
import { PublishButton } from './publish-button';
it('links publication to story creation with the research draft id', () => {
  const html = renderToStaticMarkup(React.createElement(PublishButton, { draftId: '123e4567-e89b-42d3-a456-426614174000' }));
  expect(html).toContain('/stories/new?researchDraftId=123e4567-e89b-42d3-a456-426614174000');
});
