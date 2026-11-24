import 'server-only';

import { cache } from 'react';

import { requireUser } from '@/lib/auth';
import type { StoryRole } from '@/lib/engine/membership';
import { getStory } from '@/lib/engine/stories';
import { createServiceRoleClient } from '@/lib/supabase/server';

/**
 * Per-request memoised reads shared by the story layout and the page under it.
 *
 * `React.cache` scopes its memo to one server render (one request), so nothing
 * here is shared across users or requests. The user id is also part of every
 * key. Memoising only removes the duplicate read; it is not an authorization
 * decision. Each page still gates itself, and `getStory` still runs its own
 * membership check on the first call.
 */
export const getRequestUser = cache(requireUser);

export const getRequestStory = cache((storyId: string, userId: string) =>
  getStory(storyId, userId),
);

/** The caller's own role in the story (one row), or null for a non-member. */
export const getRequestRole = cache(
  async (storyId: string, userId: string): Promise<StoryRole | null> => {
    const supabase = createServiceRoleClient();
    const { data, error } = await supabase
      .from('story_members')
      .select('role')
      .eq('story_id', storyId)
      .eq('user_id', userId)
      .maybeSingle();

    if (error !== null) {
      throw new Error(`Failed to read story role: ${error.message}`);
    }
    return (data?.role as StoryRole | undefined) ?? null;
  },
);
