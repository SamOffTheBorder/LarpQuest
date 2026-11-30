import { describe, expect, it } from 'vitest';
import { clampOpenIndex, isBackdropClick, lightboxKeyAction } from './lightbox';
import * as frameCopy from '../../../../experiments/voice-lab/web/src/lightbox';

describe.each([
  ['StoryForge', { clampOpenIndex, isBackdropClick, lightboxKeyAction }],
  ['Voice Lab frame', frameCopy],
])('lightbox logic (%s)', (_name, m) => {
  it('Escape closes', () => {
    expect(m.lightboxKeyAction('Escape', 0, 3)).toEqual({ type: 'close' });
    expect(m.lightboxKeyAction('Escape', 0, 1)).toEqual({ type: 'close' });
  });
  it('arrow keys move between images and wrap', () => {
    expect(m.lightboxKeyAction('ArrowRight', 0, 3)).toEqual({ type: 'go', index: 1 });
    expect(m.lightboxKeyAction('ArrowRight', 2, 3)).toEqual({ type: 'go', index: 0 });
    expect(m.lightboxKeyAction('ArrowLeft', 0, 3)).toEqual({ type: 'go', index: 2 });
  });
  it('arrows do nothing with one image; other keys do nothing', () => {
    expect(m.lightboxKeyAction('ArrowRight', 0, 1)).toBeNull();
    expect(m.lightboxKeyAction('a', 0, 3)).toBeNull();
  });
  it('Tab and Shift+Tab keep focus inside the dialog, with one image or many', () => {
    expect(m.lightboxKeyAction('Tab', 0, 3)).toEqual({ type: 'keepFocus' });
    expect(m.lightboxKeyAction('Tab', 0, 1)).toEqual({ type: 'keepFocus' });
  });
  it('only a click on the backdrop itself closes', () => {
    const backdrop = {};
    expect(m.isBackdropClick(backdrop, backdrop)).toBe(true);
    expect(m.isBackdropClick({}, backdrop)).toBe(false);
    expect(m.isBackdropClick(null, null)).toBe(false);
  });
  it('clamps or closes an open index when the list changes', () => {
    expect(m.clampOpenIndex(null, 3)).toBeNull();
    expect(m.clampOpenIndex(5, 3)).toBe(2);
    expect(m.clampOpenIndex(1, 0)).toBeNull();
  });
});
