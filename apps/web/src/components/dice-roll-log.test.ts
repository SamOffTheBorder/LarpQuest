import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { DiceReceipt } from '@/lib/engine/dice';
import { rollText, rollView } from './dice-roll-view';
import { DiceRollLog } from './dice-roll-log';
const hidden = { kind: 'hidden', id: 'h', createdAt: '', events: [{ id: 'e', rollId: 'h', overrideId: null, kind: 'overridden', actorId: null, publicReason: 'Public reason', createdAt: '' }], faces: ['PROTECTED'] } as unknown as DiceReceipt;
const full = { kind: 'receipt', id: 'r', createdAt: '2026-11-22T12:00:00Z', events: [], notation: '1d6', faces: [4], modifiers: [{ entityType: 'hero', fieldKey: 'power', contribution: 2 }], total: 6, successCount: null, target: 5, difficulty: 'easy', outcome: 'success', effectiveOutcome: 'failure', overrideHead: 'o', hidden: true, overrides: [{ outcome: 'failure', publicReason: 'A reason', createdBy: 'a', createdAt: '2026-11-22T12:01:00Z' }] } as unknown as DiceReceipt;
it.each(['owner', 'gm', 'player', 'spectator'])('projects and renders the supplied %s receipt without hidden fields', () => {
  const h = rollView(hidden); const f = rollView(full); const html = renderToStaticMarkup(createElement(DiceRollLog, { rolls: [h, f], revealId: 'r' }));
  expect(html).toContain('Hidden roll'); expect(html).toContain('Public reason'); expect(html).not.toContain('PROTECTED');
  expect(html).toContain('Faces: 4'); expect(html).toContain('Modifier hero.power: 2'); expect(html).toContain('Original grade: success'); expect(html).toContain('Effective grade: failure'); expect(html).toContain('A reason');
  expect(html).toContain('aria-live="polite"'); expect(html).toContain('prefers-reduced-motion: reduce'); expect(html).toContain('dice-reveal'); expect(rollText(h)).not.toContain('PROTECTED');
});
it('does not animate rolls already present', () => { const html = renderToStaticMarkup(createElement(DiceRollLog, { rolls: [rollView(full)] })); expect(html).not.toContain('class="dice-reveal"'); });
it('shows an ungraded receipt without an override grade', () => {
  const plain = { ...full, outcome: null, effectiveOutcome: null, overrideHead: null, overrides: [] } as DiceReceipt;
  const text = rollText(rollView(plain)); expect(text).toContain('Faces: 4'); expect(text).not.toContain('grade:');
});
it('renders distinct audit actors and timestamps while keeping hidden mechanics secret', () => {
  const a = { ...(full as Extract<DiceReceipt, {kind: 'receipt'}>), overrides: [
    { id: 'a', priorOverrideId: null, createdBy: 'alice', createdAt: '2026-11-22T12:01:00Z', outcome: 'failure', publicReason: 'First' },
    { id: 'b', priorOverrideId: 'a', createdBy: 'bob', createdAt: '2026-11-22T12:02:00Z', outcome: 'success', publicReason: 'Second' },
  ] };
  const h = { ...(hidden as Extract<DiceReceipt, {kind: 'hidden'}>), events: [{ id: 'e', rollId: 'h', overrideId: 'x', kind: 'overridden', actorId: 'bob', publicReason: 'Public reason', createdAt: '2026-11-22T12:03:00Z', faces: 'SECRET' }] } as unknown as DiceReceipt;
  const html = renderToStaticMarkup(createElement(DiceRollLog, { rolls: [rollView(a, {alice:'Alice',bob:'Bob'}), rollView(h, {bob:'Bob'})] }));
  expect(html.indexOf('Alice')).toBeLessThan(html.indexOf('Bob')); expect(html).toContain('dateTime="2026-11-22T12:01:00Z"'); expect(html).toContain('dateTime="2026-11-22T12:02:00Z"'); expect(html).toContain('dateTime="2026-11-22T12:03:00Z"'); expect(html).toContain('Public reason'); expect(html).not.toContain('SECRET');
});
