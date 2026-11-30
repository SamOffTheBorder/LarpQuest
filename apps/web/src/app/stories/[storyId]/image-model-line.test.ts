import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { expect, it } from 'vitest';

import { illustratorNote } from '@/lib/ai/illustrator-note';
import { ImageModelLine } from './image-model-line';

const render = (note: ReturnType<typeof illustratorNote> | undefined) => renderToStaticMarkup(createElement(ImageModelLine, { storyId: 's1', note }));

it('names the paid default and links to the Models setting', () => {
  const note = illustratorNote(null);
  expect(note.paid).toBe(true);
  const html = render(note);
  expect(html).toContain(note.model);
  expect(html).toContain('paid (OpenRouter)');
  expect(html).toContain('href="/stories/s1/settings#models"');
});

it('shows an Antigravity choice as subscription with no Models link', () => {
  const note = illustratorNote({ illustrator: 'agy/gemini-3.8-flash-medium' });
  expect(note.paid).toBe(false);
  const html = render(note);
  expect(html).toContain('agy/gemini-3.8-flash-medium');
  expect(html).toContain('subscription (Antigravity)');
  expect(html).not.toContain('href=');
});

it('renders nothing without a note (non owner/GM views)', () => {
  expect(render(undefined)).toBe('');
});
