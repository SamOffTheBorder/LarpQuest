// Pure full-screen image viewer logic. Kept free of React and the DOM so it can be unit tested in node.
// The Voice Lab frame has an identical copy (experiments/voice-lab/web/src/lightbox.ts); keep them in step.

export type LightboxAction = { type: 'close' } | { type: 'go'; index: number } | { type: 'keepFocus' } | null;

/** What a key press does while the viewer is open. Arrow keys wrap around the chapter's images. */
export function lightboxKeyAction(key: string, index: number, count: number): LightboxAction {
  if (key === 'Escape') return { type: 'close' };
  // Close is the only focusable control in the dialog, so Tab and Shift+Tab keep focus on it.
  if (key === 'Tab') return { type: 'keepFocus' };
  if (count <= 1) return null;
  if (key === 'ArrowRight') return { type: 'go', index: (index + 1) % count };
  if (key === 'ArrowLeft') return { type: 'go', index: (index - 1 + count) % count };
  return null;
}

/** A click closes the viewer only when it lands on the backdrop itself, not on the image or a button. */
export function isBackdropClick(target: unknown, currentTarget: unknown): boolean {
  return target != null && target === currentTarget;
}

/** Keeps an open index valid when the image list shrinks; null means the viewer should close. */
export function clampOpenIndex(index: number | null, count: number): number | null {
  if (index === null || count <= 0) return null;
  return Math.min(Math.max(index, 0), count - 1);
}
