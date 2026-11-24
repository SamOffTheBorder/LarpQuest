import type { StoryRole } from '@/lib/engine/membership';

/**
 * The story shell's section list (ui-redesign D1). Visibility depends on the
 * member's role only, never on genre, universe or media type.
 */
export interface StorySection {
  /** Path under /stories/<id>; '' is the Play home. */
  readonly path: string;
  readonly label: string;
  /** Owner and GM only. */
  readonly gmOnly: boolean;
}

export const STORY_SECTIONS: readonly StorySection[] = [
  { path: '', label: 'Play', gmOnly: false },
  { path: '/chapters', label: 'Chapters', gmOnly: false },
  { path: '/entities', label: 'Cast', gmOnly: false },
  { path: '/world', label: 'World', gmOnly: false },
  { path: '/rules', label: 'Rules', gmOnly: false },
  // The Members page lets every member in (invite and report tools inside it
  // check the role themselves), so the entry is not GM-only.
  { path: '/members', label: 'Members', gmOnly: false },
  { path: '/voice-lab', label: 'Voice', gmOnly: true },
  { path: '/settings', label: 'Settings', gmOnly: true },
];

/** The Tools menu (ui-redesign D2). Same visibility the old home buttons had: every member. */
export const STORY_TOOLS: readonly { readonly path: string; readonly label: string }[] = [
  { path: '/search', label: 'Search' },
  { path: '/export', label: 'Export' },
  { path: '/consistency', label: 'Consistency' },
];

export function storyToolHref(storyId: string, tool: { readonly path: string }): string {
  return `/stories/${storyId}${tool.path}`;
}

export function isGmRole(role: StoryRole | null): boolean {
  return role === 'owner' || role === 'gm';
}

/** Sections a member with this role sees. A non-member (null) sees none. */
export function visibleStorySections(role: StoryRole | null): StorySection[] {
  if (role === null) return [];
  return STORY_SECTIONS.filter((section) => !section.gmOnly || isGmRole(role));
}

export function storySectionHref(storyId: string, section: StorySection): string {
  return `/stories/${storyId}${section.path}`;
}

/** Play is active only on the exact story home; the rest match by prefix. */
export function isStorySectionActive(
  pathname: string,
  storyId: string,
  section: StorySection,
): boolean {
  const href = storySectionHref(storyId, section);
  if (section.path === '') return pathname === href || pathname === `${href}/`;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The story id when the pathname is inside a story, otherwise null. */
export function storyIdFromPathname(pathname: string): string | null {
  const match = /^\/stories\/([^/]+)/.exec(pathname);
  const id = match?.[1];
  if (id === undefined || id === 'new') return null;
  return id;
}
