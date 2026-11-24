'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { cn } from '@/lib/utils';
import {
  isStorySectionActive,
  storySectionHref,
  type StorySection,
} from '@/lib/story-sections';

/**
 * Section navigation: a sidebar from md up, a horizontally scrolling row of
 * links under the story bar on narrow screens. One element, two layouts.
 */
export function StoryNav({
  storyId,
  sections,
}: {
  storyId: string;
  sections: readonly StorySection[];
}) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Story sections"
      className="flex gap-1 overflow-x-auto border-b border-border/80 px-4 py-2 md:w-44 md:shrink-0 md:flex-col md:overflow-visible md:border-b-0 md:px-0 md:py-0"
    >
      {sections.map((section) => {
        const active = isStorySectionActive(pathname, storyId, section);
        return (
          <Link
            key={section.path}
            href={storySectionHref(storyId, section)}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'shrink-0 rounded-lg px-3 py-2 text-sm hover:bg-muted hover:text-foreground',
              active ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground',
            )}
          >
            {section.label}
          </Link>
        );
      })}
    </nav>
  );
}
