'use client';

import { useEffect } from 'react';

/**
 * Decodes a URL hash (with or without the leading `#`) to an element id.
 * Returns '' for an empty or malformed hash (for example `#%`) instead of
 * throwing, so a bad hash is simply ignored.
 */
export function safeHashId(hash: string): string {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  try {
    return decodeURIComponent(raw);
  } catch {
    return '';
  }
}

/**
 * Opens the collapsed `<details>` a URL hash points at (on load and on every
 * hash change), so a table-of-contents link never lands on a closed section.
 */
export function OpenDetailsOnHash() {
  useEffect(() => {
    const openTarget = () => {
      const id = safeHashId(window.location.hash);
      if (id.length === 0) return;
      const target = document.getElementById(id);
      if (target instanceof HTMLDetailsElement && !target.open) {
        target.open = true;
        target.scrollIntoView();
      }
    };
    openTarget();
    window.addEventListener('hashchange', openTarget);
    return () => window.removeEventListener('hashchange', openTarget);
  }, []);
  return null;
}
