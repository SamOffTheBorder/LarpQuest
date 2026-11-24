import 'server-only';
import { listDiceRolls } from '@/lib/engine/dice';
import { getStoryDiceSettings } from '@/lib/engine/stories';
import { DIFFICULTIES, OUTCOMES, resolveResolutionModel } from '@/lib/engine/resolution-models';
import { rollView, type RollView } from '@/components/dice-roll-view';
import { diceMemberNames } from './dice-member-names';

export interface DicePanelData {
  storyId: string; userId: string; turnId: string; canFree: boolean; canCheck: boolean; canOverride: boolean;
  entities: { id: string; name: string }[]; submissions: { id: string; entityId: string | null }[];
  checks: { value: string; label: string }[]; difficulties: string[]; outcomes: string[]; rolls: RollView[];
}
export async function loadDicePanelData(args: { storyId: string; userId: string; role: string | null; turn: { id: string; status: string }; entities: { id: string; name: string; controlledBy: string | null }[]; submissions: { id: string; entityId: string | null }[]; members?: { userId: string; username: string | null; role: string }[] }): Promise<DicePanelData> {
  const [settings, rolls] = await Promise.all([getStoryDiceSettings(args.storyId, args.userId), listDiceRolls(args.storyId, args.userId, args.turn.id)]);
  const model = resolveResolutionModel(settings.model, settings.config);
  const gm = args.role === 'owner' || args.role === 'gm';
  const open = args.turn.status === 'open';
  const checks = Object.keys(model.checks).map(value => ({ value, label: value.replaceAll('_', ' ') }));
  const canFree = open && (gm || args.role === 'player');
  const canCheck = open && gm && checks.length > 0;
  const canOverride = gm && (open || args.turn.status === 'failed');
  const names = diceMemberNames(args.members ?? []);
  return { storyId: args.storyId, userId: args.userId, turnId: args.turn.id, canFree, canCheck, canOverride, entities: canFree ? args.entities.filter(e => gm || e.controlledBy === args.userId).map(({ id, name }) => ({ id, name })) : [], submissions: canCheck ? args.submissions.map(({ id, entityId }) => ({ id, entityId })) : [], checks: canCheck ? checks : [], difficulties: canCheck ? [...DIFFICULTIES] : [], outcomes: canOverride ? [...OUTCOMES] : [], rolls: rolls.map(roll => rollView(roll, names)) };
}
