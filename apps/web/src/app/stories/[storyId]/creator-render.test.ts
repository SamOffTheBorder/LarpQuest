import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock('./creator-actions', () => ({ rotateLinkAction: vi.fn(), revokeLinkAction: vi.fn() }));
import { LinkControl } from './creator-links';
import { PollControls } from './creator-polls';
import { pollView } from './creator-poll-view';
it('retains switch off while creation is unavailable', () => {
  const html = renderToStaticMarkup(createElement(LinkControl, { storyId: 's', kind: 'viewer', label: 'Viewer', usable: false, reasons: [] }));
  expect(html).toContain('Switch off'); expect(html).not.toContain('Create or replace link');
});
it('offers retry instead of poll creation after a read failure', () => {
  const html = renderToStaticMarkup(createElement(PollControls, { storyId: 's', panel: { turnId: 't', turnStatus: 'open', characterId: 'c', characterName: 'C', poll: null, loadFailed: true, view: pollView(null, 'open'), defaultDurationSeconds: 60 } }));
  expect(html).toContain('Could not load'); expect(html).toContain('Retry'); expect(html).not.toContain('Start poll');
});

