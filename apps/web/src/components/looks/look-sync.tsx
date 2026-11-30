'use client';

import { useLayoutEffect } from 'react';
import { usePathname } from 'next/navigation';

import {
  applyLookToDom,
  isLookExcludedPath,
  readStoredLook,
  readStoredReduceMotion,
} from '@/lib/looks';

/**
 * Re-applies the stored look before paint. In dev, React Strict Mode remounts
 * and resets <html> to JSX-managed attributes, clearing what the inline script
 * set; this puts them back (a no-op in production). Excluded routes (overlay,
 * viewers, share) have the look removed.
 */
export function LookSync() {
  const pathname = usePathname();
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (isLookExcludedPath(pathname)) {
      root.removeAttribute('data-look');
      root.removeAttribute('data-reduce-motion');
      return;
    }
    applyLookToDom(readStoredLook(), readStoredReduceMotion());
  }, [pathname]);
  return null;
}
