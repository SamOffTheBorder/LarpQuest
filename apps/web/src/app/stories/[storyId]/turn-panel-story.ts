import type { Story } from '@/lib/engine/stories';

/**
 * The only story fields the client `TurnPanel` uses. The full `Story` carries
 * the raw `worldLedger` (GM-private cast triggers and hook gates), which must
 * never be serialized into a client component's props.
 */
export type TurnPanelStory = Pick<Story, 'status' | 'currentTurn'> & {
  worldLedger?: never;
  turnConfig?: never;
};

export function turnPanelStory(story: Story): TurnPanelStory {
  return { status: story.status, currentTurn: story.currentTurn };
}
