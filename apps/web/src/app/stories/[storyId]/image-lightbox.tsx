'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { clampOpenIndex, isBackdropClick, lightboxKeyAction } from '@/lib/lightbox';

export type LightboxImage = { id: string; url: string };

/**
 * A chapter's complete images. Click one to view it full screen on a dark backdrop. Esc, the close button or a
 * backdrop click closes; the arrow keys move between images. Focus goes into the viewer and returns to the image.
 */
export function ImageLightbox({ images }: { images: readonly LightboxImage[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const thumbs = useRef<Array<HTMLButtonElement | null>>([]);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const returnTo = useRef<number | null>(null);
  const index = clampOpenIndex(open, images.length);

  const close = useCallback(() => {
    const back = returnTo.current;
    setOpen(null);
    if (back !== null) window.setTimeout(() => thumbs.current[back]?.focus(), 0);
  }, []);

  useEffect(() => {
    if (index === null) return;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      const action = lightboxKeyAction(event.key, index, images.length);
      if (!action) return;
      event.preventDefault();
      if (action.type === 'close') close();
      else if (action.type === 'keepFocus') closeRef.current?.focus();
      else setOpen(action.index);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [index, images.length, close]);

  const shown = index !== null ? images[index] : undefined;
  return (
    <>
      {images.map((image, i) => (
        <button
          key={image.id}
          type="button"
          ref={(el) => { thumbs.current[i] = el; }}
          aria-label={`View image ${i + 1} of ${images.length} full screen`}
          className="block w-full cursor-zoom-in rounded-md"
          onClick={() => { returnTo.current = i; setOpen(i); }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image.url} alt="Chapter illustration" loading="lazy" className="w-full rounded-md" />
        </button>
      ))}
      {shown && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Image ${index! + 1} of ${images.length}`}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90"
          onClick={(event) => { if (isBackdropClick(event.target, event.currentTarget)) close(); }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shown.url} alt={`Chapter illustration ${index! + 1} of ${images.length}`} className="max-h-full max-w-full object-contain" />
          <button
            ref={closeRef}
            type="button"
            aria-label="Close full screen image"
            className="absolute right-4 top-4 rounded-md bg-white px-3 py-2 text-sm font-semibold text-slate-900 shadow-lg hover:bg-slate-100"
            onClick={close}
          >
            Close
          </button>
        </div>
      )}
    </>
  );
}
