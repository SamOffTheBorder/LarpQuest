import 'server-only';
import { listDiceRollsByTurn } from '@/lib/engine/dice';
import { rollView, type RollView } from '@/components/dice-roll-view';
import { diceMemberNames } from './dice-member-names';

export async function loadChapterDiceData(args: { storyId: string; userId: string; chapters: { id: string; turnId: string | null }[]; members: { userId: string; username: string | null; role: string }[] }): Promise<Map<string, RollView[]>> {
  const turns = args.chapters.flatMap(chapter => chapter.turnId === null ? [] : [chapter.turnId]);
  const grouped = await listDiceRollsByTurn(args.storyId, args.userId, turns);
  const names = diceMemberNames(args.members);
  const result = new Map<string, RollView[]>();
  for (const chapter of args.chapters) {
    const rolls = chapter.turnId === null ? undefined : grouped.get(chapter.turnId);
    if (rolls?.length) result.set(chapter.id, rolls.map(roll => rollView(roll, names)));
  }
  return result;
}
