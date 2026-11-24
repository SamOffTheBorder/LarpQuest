'use client';

import Link from 'next/link';
import { WrenchIcon } from 'lucide-react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLinkItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { STORY_TOOLS, storyToolHref } from '@/lib/story-sections';

/** Story-bar Tools menu: Search, Export, Consistency (ui-redesign D2). Visible to every member, as the old buttons were. */
export function StoryToolsMenu({ storyId }: { storyId: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-sm hover:bg-muted">
        <WrenchIcon className="size-4" aria-hidden="true" />
        Tools
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {STORY_TOOLS.map((tool) => (
          <DropdownMenuLinkItem
            key={tool.path}
            render={<Link href={storyToolHref(storyId, tool)} />}
          >
            {tool.label}
          </DropdownMenuLinkItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
