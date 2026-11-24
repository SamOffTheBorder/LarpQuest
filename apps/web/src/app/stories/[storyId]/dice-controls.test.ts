import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('./dice-actions', () => ({ configuredCheckAction: vi.fn(), freeRollAction: vi.fn(), overrideRollAction: vi.fn(), reconcileRollAction: vi.fn() }));
import { OverrideForm, PendingIntentView } from './dice-controls';
import type { DicePanelData } from './dice-panel-data';
import type { RollView } from '@/components/dice-roll-view';
it('renders a frozen pending intent without editable inputs', () => {
  const html = renderToStaticMarkup(createElement(PendingIntentView, { intent: { form:'free', requestId:'r', values:{notation:'1d6'} }, pending:false, missing:true, retry:vi.fn(), check:vi.fn(), discard:vi.fn() }));
  expect(html).toContain('1d6'); expect(html).not.toContain('<input'); expect(html).not.toContain('<select'); expect(html).toContain('Discard this request and start over');
});
it('renders the refreshed override head', () => {
  const data = { storyId:'s', outcomes:['success'] } as DicePanelData;
  const roll = { id:'r', kind:'receipt', head:'new-head', hidden:false } as Extract<RollView, {kind:'receipt'}>;
  const html = renderToStaticMarkup(createElement(OverrideForm, {data,roll})); expect(html).toContain('name="expectedHead" value="new-head"');
});
