'use client';

import { useActionState } from 'react';

import {
  updateStoryPlayRulesAction,
  type SettingsActionState,
} from '@/app/stories/[storyId]/settings-actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { registeredCombatPauseValues } from '@/lib/engine/turn-modes';

/**
 * How this story handles fights and resource recovery.
 *
 * Both map to `turn_config` values the narrator prompt reads through fixed
 * lookups. Every option is written as what happens at the table, not as the
 * value it stores — the GM picks the behavior they want and never sees
 * `before_first_blow`.
 */

const initialState: SettingsActionState = { status: 'idle' };

const combatPauseChoices: { value: string; label: string; help: string }[] = [
  {
    value: 'never',
    label: 'Play the whole fight out',
    help: 'Fights start and finish inside one chapter.',
  },
  {
    value: 'turning_point',
    label: 'Stop at the big moment',
    help: 'A fight can stop at a dramatic turning point, up to five player stops. Trivial fights finish in one chapter.',
  },
  {
    value: 'before_first_blow',
    label: 'Stop before the first blow, then trade blow by blow',
    help: 'Serious fights take 2 to 5 player stops, starting before the first blow. Trivial fights finish in one chapter.',
  },
  { value: 'opening_call', label: 'Stop at the opening and major turning points', help: 'Serious fights take 1 to 5 player stops, starting before the first blow, so a duel can end after the opening. Trivial fights finish in one chapter.' },
];
const COMBAT_PAUSE_CHOICES = registeredCombatPauseValues().map(value => {
  const choice = combatPauseChoices.find(item => item.value === value);
  if (!choice) throw new Error(`Missing combat pause choice: ${value}`);
  return choice;
});

const RESOURCE_REGEN_CHOICES: { value: string; label: string; help: string }[] = [
  {
    value: 'none',
    label: 'Only when the story says so',
    help: 'Pools change when something in the fiction changes them. Nothing refills on its own.',
  },
  { value: 'slow', label: 'Recover slowly', help: 'About 5% of the maximum on a quiet chapter.' },
  { value: 'standard', label: 'Recover steadily', help: 'About 10% of the maximum on a quiet chapter.' },
  { value: 'fast', label: 'Recover quickly', help: 'About 25% of the maximum on a quiet chapter.' },
];

function ChoiceGroup({
  name,
  legend,
  intro,
  choices,
  current,
}: {
  name: string;
  legend: string;
  intro: string;
  choices: readonly { value: string; label: string; help: string }[];
  current: string;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium">{legend}</legend>
      <p className="text-xs text-muted-foreground">{intro}</p>
      {choices.map((choice) => (
        <label key={choice.value} className="flex items-start gap-2 rounded-md border p-2 text-sm">
          <input
            type="radio"
            name={name}
            value={choice.value}
            defaultChecked={current === choice.value}
            className="mt-1"
          />
          <span>
            <span className="font-medium">{choice.label}</span>
            <span className="block text-xs text-muted-foreground">{choice.help}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function PlayRules({
  storyId,
  combatPause,
  resourceRegen,
}: {
  storyId: string;
  combatPause: string;
  resourceRegen: string;
}) {
  const [state, formAction, pending] = useActionState(
    updateStoryPlayRulesAction.bind(null, storyId),
    initialState,
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Fights and recovery</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="flex flex-col gap-5">
          <ChoiceGroup
            name="combatPause"
            legend="When a fight breaks out"
            intro="How much of a fight the storyteller resolves before handing it back to you."
            choices={COMBAT_PAUSE_CHOICES}
            current={combatPause}
          />
          <ChoiceGroup
            name="resourceRegen"
            legend="Between fights"
            intro="Whether pools like stamina or chakra creep back up during quiet chapters."
            choices={RESOURCE_REGEN_CHOICES}
            current={resourceRegen}
          />
          {state.status === 'error' && (
            <p className="rounded-md border border-destructive/40 bg-destructive/5 p-2 text-sm">
              {state.message}
            </p>
          )}
          {state.status === 'success' && (
            <p className="rounded-md border border-emerald-500/40 bg-emerald-500/5 p-2 text-sm">
              {state.message}
            </p>
          )}
          <div>
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
