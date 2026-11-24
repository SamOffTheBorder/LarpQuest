import { expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EXPERIMENTAL_MODELS } from '@/lib/ai/roles';
vi.mock('@/app/stories/[storyId]/entities/actions', () => ({ draftCharacterWithAiAction: vi.fn(), saveCharacterDraftAction: vi.fn() }));
import { CharacterAiAssistant } from './character-ai-assistant';
it('does not offer experimental models in the character assistant', () => {
  const id = EXPERIMENTAL_MODELS[0].id;
  const html = renderToStaticMarkup(createElement(CharacterAiAssistant, { storyId: 's', entityId: 'e', effectiveModel: 'ordinary/model', savedDraft: null, freeModels: [{id: `${id}:free`, name: 'EXPERIMENTAL-OPTION'}], localModels: [] }));
  expect(html).not.toContain('EXPERIMENTAL-OPTION'); expect(html).not.toContain(id);
});
